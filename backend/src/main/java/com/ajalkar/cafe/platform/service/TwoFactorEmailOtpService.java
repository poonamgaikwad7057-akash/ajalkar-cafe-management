package com.ajalkar.cafe.platform.service;

import com.ajalkar.cafe.entity.CafeUser;
import com.ajalkar.cafe.platform.entity.PlatformSetting;
import com.ajalkar.cafe.platform.repository.PlatformSettingRepository;
import jakarta.mail.internet.MimeMessage;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class TwoFactorEmailOtpService {

    private static final long OTP_TTL_MS = 5 * 60 * 1000L; // 5 minutes
    private static final int MAX_ATTEMPTS = 5;
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final Set<String> PLACEHOLDER_EMAILS = Set.of(
            "superadmin@ajalkar.com",
            "support@ajalkar.com",
            "admin@ajalkar.com",
            "cafe@ajalkar.com"
    );

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final SecureRandom random = new SecureRandom();

    @Autowired(required = false)
    private PlatformSettingRepository platformSettingRepository;

    @Value("${spring.mail.username:noreply@ajalkarcafe.com}")
    private String fromEmail;

    @Data
    @Builder
    private static class ChallengeEntry {
        private Long userId;
        private String targetEmail;
        private String otp;
        private long expiresAt;
        private int failedAttempts;
    }

    private final Map<String, ChallengeEntry> challenges = new ConcurrentHashMap<>();

    public boolean isValidEmail(String email) {
        return email != null && EMAIL_PATTERN.matcher(email.trim()).matches();
    }

    public boolean isPlaceholderEmail(String email) {
        return !isValidEmail(email) || PLACEHOLDER_EMAILS.contains(email.trim().toLowerCase());
    }

    public boolean isPlatformUser(CafeUser user) {
        if (user == null) return false;
        return "PLATFORM".equalsIgnoreCase(user.getUserScope())
                || (user.getRole() != null && user.getRole().toUpperCase().startsWith("PLATFORM"))
                || "SUPER_ADMIN".equalsIgnoreCase(user.getRole());
    }

    /**
     * Resolves the effective email for 2FA OTP delivery.
     * When a Platform / Super Admin account uses a placeholder email (e.g. superadmin@ajalkar.com),
     * prefers the non-placeholder `platform.email` configured in Super Admin Settings.
     */
    public String resolveEffectiveEmail(CafeUser user) {
        if (user == null) return null;
        String userEmail = isValidEmail(user.getEmail()) ? user.getEmail().trim().toLowerCase() : null;
        if (userEmail != null && !isPlaceholderEmail(userEmail)) {
            return userEmail;
        }
        if (isPlatformUser(user) && platformSettingRepository != null) {
            String platformEmail = platformSettingRepository.findBySettingKey("platform.email")
                    .map(PlatformSetting::getSettingValue)
                    .filter(this::isValidEmail)
                    .map(v -> v.trim().toLowerCase())
                    .orElse(null);
            if (platformEmail != null && !isPlaceholderEmail(platformEmail)) {
                return platformEmail;
            }
        }
        return userEmail;
    }

    public String maskEmail(String email) {
        if (email == null || !email.contains("@")) return "registered email";
        String[] parts = email.trim().split("@");
        String local = parts[0];
        String domain = parts[1];
        if (local.length() <= 2) {
            return local.charAt(0) + "***@" + domain;
        }
        return local.substring(0, 2) + "****" + local.charAt(local.length() - 1) + "@" + domain;
    }

    public String sendLoginOtp(CafeUser user, String portalLabel) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User account is required for 2-Step Verification.");
        }
        String targetEmail = resolveEffectiveEmail(user);
        if (!isValidEmail(targetEmail)) {
            throw new IllegalStateException("A valid registered email address is required for Email 2-Step Verification. Please contact administrator.");
        }
        return issueAndSend("LOGIN:" + user.getId(), user.getId(), targetEmail,
                displayName(user), portalLabel + " Login Verification");
    }

    public boolean verifyLoginOtp(Long userId, String code) {
        return verify("LOGIN:" + userId, code);
    }

    public String sendSetupOtp(CafeUser user, String targetEmail) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("Authentication required.");
        }
        if (!isValidEmail(targetEmail)) {
            throw new IllegalArgumentException("Please provide a valid email address to enable Email 2-Step Verification.");
        }
        String cleanEmail = targetEmail.trim().toLowerCase();
        return issueAndSend("SETUP:" + user.getId(), user.getId(), cleanEmail,
                displayName(user), "Enable 2-Step Verification");
    }

    public String verifySetupOtpAndGetEmail(Long userId, String code) {
        String key = "SETUP:" + userId;
        ChallengeEntry entry = challenges.get(key);
        if (!verify(key, code)) {
            return null;
        }
        return entry != null ? entry.getTargetEmail() : null;
    }

    private String issueAndSend(String key, Long userId, String toEmail, String userName, String purpose) {
        String otp = String.valueOf(100000 + random.nextInt(900000));
        challenges.put(key, ChallengeEntry.builder()
                .userId(userId)
                .targetEmail(toEmail)
                .otp(otp)
                .expiresAt(System.currentTimeMillis() + OTP_TTL_MS)
                .failedAttempts(0)
                .build());

        dispatchEmail(toEmail, otp, userName, purpose);
        return maskEmail(toEmail);
    }

    private boolean verify(String key, String rawCode) {
        if (rawCode == null || !rawCode.trim().matches("^\\d{6}$")) {
            return false;
        }
        ChallengeEntry entry = challenges.get(key);
        if (entry == null) {
            return false;
        }
        if (System.currentTimeMillis() > entry.getExpiresAt()) {
            challenges.remove(key);
            return false;
        }
        if (entry.getOtp().equals(rawCode.trim())) {
            challenges.remove(key);
            return true;
        }
        int nextFailed = entry.getFailedAttempts() + 1;
        if (nextFailed >= MAX_ATTEMPTS) {
            challenges.remove(key);
        } else {
            entry.setFailedAttempts(nextFailed);
        }
        return false;
    }

    private void dispatchEmail(String recipient, String otp, String displayName, String purpose) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            log.error("[2FA EMAIL] JavaMailSender is not configured. Cannot send 2FA verification code to {}", recipient);
            throw new IllegalStateException("SMTP email service is not configured on the server to send 2-Step Verification codes.");
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(fromEmail != null && !fromEmail.isBlank() ? fromEmail : "noreply@ajalkarcafe.com", "AJALKAR Cafe Security");
            helper.setTo(recipient);
            helper.setSubject("AJALKAR 2-Step Verification Code: " + otp);

            String htmlBody = "<!DOCTYPE html>"
                    + "<html><head><meta charset='UTF-8'></head>"
                    + "<body style='font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;background-color:#FFF8F0;margin:0;padding:24px;'>"
                    + "<div style='max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #EEDFCF;border-radius:14px;padding:30px;'>"
                    + "  <div style='text-align:center;margin-bottom:20px;'>"
                    + "    <h2 style='color:#332218;margin:0;font-size:21px;font-weight:800;'>AJALKAR Cafe &amp; SaaS Security</h2>"
                    + "    <p style='color:#8C5B3D;font-size:13px;font-weight:600;margin-top:4px;'>" + purpose + "</p>"
                    + "  </div>"
                    + "  <p style='color:#332218;font-size:14px;line-height:1.5;'>Hello <strong>" + displayName + "</strong>,</p>"
                    + "  <p style='color:#5E4234;font-size:14px;line-height:1.5;'>Use the 6-digit verification code below to complete your 2-Step Verification:</p>"
                    + "  <div style='background:#FAF0E4;border:1.5px dashed #C18553;border-radius:10px;text-align:center;padding:18px;margin:22px 0;'>"
                    + "    <span style='font-size:32px;font-weight:800;letter-spacing:6px;color:#8F431A;font-family:monospace;'>" + otp + "</span>"
                    + "  </div>"
                    + "  <p style='color:#7B6252;font-size:12.5px;line-height:1.5;'>This code expires in <strong>5 minutes</strong> and can only be used once. Do not share this code with anyone.</p>"
                    + "</div></body></html>";

            helper.setText(htmlBody, true);
            mailSender.send(message);
            log.info("[2FA EMAIL] Dispatched 2-Step Verification OTP ({}) to {}", purpose, maskEmail(recipient));
        } catch (Exception ex) {
            log.error("[2FA EMAIL] Failed to send OTP email to {}: {}", recipient, ex.getMessage(), ex);
            throw new IllegalStateException("Could not send 2-Step Verification code to " + maskEmail(recipient) + ". Please check email/SMTP configuration.");
        }
    }

    private String displayName(CafeUser user) {
        if (user.getFullName() != null && !user.getFullName().isBlank()) return user.getFullName().trim();
        return user.getUsername() != null ? user.getUsername() : "User";
    }
}
