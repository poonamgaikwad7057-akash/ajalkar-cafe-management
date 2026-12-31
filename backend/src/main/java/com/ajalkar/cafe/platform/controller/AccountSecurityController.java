package com.ajalkar.cafe.platform.controller;

import com.ajalkar.cafe.dto.ApiResponse;
import com.ajalkar.cafe.entity.CafeUser;
import com.ajalkar.cafe.exception.ResourceNotFoundException;
import com.ajalkar.cafe.platform.security.RateLimitService;
import com.ajalkar.cafe.platform.service.AuditLogService;
import com.ajalkar.cafe.platform.service.TwoFactorEmailOtpService;
import com.ajalkar.cafe.repository.CafeUserRepository;
import com.ajalkar.cafe.security.CafeUserPrincipal;
import com.ajalkar.cafe.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/account/2fa")
@RequiredArgsConstructor
@Tag(name = "2-Step Verification (Email OTP)", description = "Manage Email OTP 2-Step Verification for Cafe Billing and Platform accounts")
public class AccountSecurityController {

    private static final Pattern BCRYPT_PATTERN = Pattern.compile("^\\$2[aby]?\\$\\d{2}\\$[./0-9A-Za-z]{53}$");

    private final CafeUserRepository userRepository;
    private final TwoFactorEmailOtpService emailOtpService;
    private final AuditLogService auditLogService;
    private final PasswordEncoder passwordEncoder;

    @Autowired(required = false)
    private RateLimitService rateLimitService;

    @Value("${app.security.superadmin-mandatory-email-2fa:true}")
    private boolean superAdminMandatoryEmail2fa;

    @Data
    public static class SetupOtpRequest {
        private String email;
    }

    @Data
    public static class Enable2faRequest {
        private String otp;
    }

    @Data
    public static class Disable2faRequest {
        private String password;
    }

    @GetMapping("/status")
    @Operation(summary = "Get current user's 2-Step Verification status")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getStatus() {
        CafeUser user = resolveAuthenticatedUser();
        boolean isPlatform = "PLATFORM".equalsIgnoreCase(user.getUserScope())
                || "SUPER_ADMIN".equalsIgnoreCase(user.getRole());
        boolean mandatory = isPlatform && superAdminMandatoryEmail2fa;
        boolean enabled = mandatory || Boolean.TRUE.equals(user.getTwoFactorEnabled());
        String effectiveEmail = emailOtpService.resolveEffectiveEmail(user);
        boolean hasValidEmail = emailOtpService.isValidEmail(effectiveEmail);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("twoFactorEnabled", enabled);
        data.put("mandatory", mandatory);
        data.put("method", "EMAIL_OTP");
        data.put("hasValidEmail", hasValidEmail);
        data.put("email", effectiveEmail);
        data.put("maskedEmail", hasValidEmail ? emailOtpService.maskEmail(effectiveEmail) : null);
        return ResponseEntity.ok(ApiResponse.ok("2-Step Verification status fetched", data));
    }

    @PostMapping("/send-setup-otp")
    @Operation(summary = "Send a 6-digit verification code to confirm email before enabling 2-Step Verification")
    public ResponseEntity<ApiResponse<Map<String, Object>>> sendSetupOtp(@RequestBody(required = false) SetupOtpRequest req) {
        CafeUser user = resolveAuthenticatedUser();
        if (rateLimitService != null && !rateLimitService.allow("2fa_setup_otp:" + user.getId(), 6, 60_000L)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Please wait a minute before requesting another code.");
        }

        String requestedEmail = req != null && req.getEmail() != null ? req.getEmail().trim().toLowerCase() : "";
        String effectiveEmail = emailOtpService.resolveEffectiveEmail(user);
        String targetEmail;
        if (emailOtpService.isValidEmail(effectiveEmail) && requestedEmail.isEmpty()) {
            targetEmail = effectiveEmail;
        } else if (emailOtpService.isValidEmail(effectiveEmail) && requestedEmail.equals(effectiveEmail)) {
            targetEmail = effectiveEmail;
        } else if (emailOtpService.isValidEmail(effectiveEmail) && !emailOtpService.isPlaceholderEmail(effectiveEmail)) {
            targetEmail = effectiveEmail;
        } else {
            if (!emailOtpService.isValidEmail(requestedEmail)) {
                throw new IllegalArgumentException("Your account does not have a valid email. Please enter a valid email address.");
            }
            userRepository.findByEmailIgnoreCase(requestedEmail).ifPresent(existing -> {
                if (!existing.getId().equals(user.getId())) {
                    throw new IllegalArgumentException("This email address is already registered to another account.");
                }
            });
            targetEmail = requestedEmail;
        }

        String masked = emailOtpService.sendSetupOtp(user, targetEmail);
        return ResponseEntity.ok(ApiResponse.ok("Verification code sent to " + masked, Map.of(
                "maskedEmail", masked,
                "method", "EMAIL_OTP"
        )));
    }

    @PostMapping("/enable")
    @Transactional
    @Operation(summary = "Verify setup Email OTP and enable 2-Step Verification")
    public ResponseEntity<ApiResponse<Map<String, Object>>> enable(@RequestBody Enable2faRequest req) {
        CafeUser user = resolveAuthenticatedUser();
        String code = req != null && req.getOtp() != null ? req.getOtp().trim() : "";
        String verifiedEmail = emailOtpService.verifySetupOtpAndGetEmail(user.getId(), code);
        if (verifiedEmail == null) {
            throw new IllegalArgumentException("Invalid or expired verification code. Please request a fresh code.");
        }

        if (!emailOtpService.isValidEmail(user.getEmail())) {
            boolean emailTaken = userRepository.findByEmailIgnoreCase(verifiedEmail)
                    .map(existing -> !existing.getId().equals(user.getId()))
                    .orElse(false);
            if (!emailTaken) {
                user.setEmail(verifiedEmail);
            }
        }
        user.setTwoFactorEnabled(true);
        user.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        userRepository.save(user);

        auditLogService.record("AUTH", "2FA_EMAIL_ENABLED", "CAFE_USER", String.valueOf(user.getId()),
                user.getBusinessId(), user.getBranchId(), "CAFE", null, "method=EMAIL_OTP", "SUCCESS");

        String effectiveEmail = emailOtpService.resolveEffectiveEmail(user);
        return ResponseEntity.ok(ApiResponse.ok("2-Step Verification (Email OTP) is now enabled.", Map.of(
                "twoFactorEnabled", true,
                "method", "EMAIL_OTP",
                "maskedEmail", emailOtpService.maskEmail(effectiveEmail != null ? effectiveEmail : verifiedEmail)
        )));
    }

    @PostMapping("/disable")
    @Transactional
    @Operation(summary = "Verify current password and disable optional 2-Step Verification")
    public ResponseEntity<ApiResponse<Map<String, Object>>> disable(@RequestBody Disable2faRequest req) {
        CafeUser user = resolveAuthenticatedUser();
        if (superAdminMandatoryEmail2fa
                && ("PLATFORM".equalsIgnoreCase(user.getUserScope())
                        || "SUPER_ADMIN".equalsIgnoreCase(user.getRole()))) {
            throw new IllegalStateException("2-Step Verification is mandatory for Super Admin accounts and cannot be disabled.");
        }
        String rawPwd = req != null && req.getPassword() != null ? req.getPassword() : "";
        if (rawPwd.isBlank() || !passwordMatches(rawPwd, user.getPassword())) {
            throw new IllegalArgumentException("Incorrect password. Current password verification is required to disable 2-Step Verification.");
        }

        user.setTwoFactorEnabled(false);
        user.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        userRepository.save(user);

        auditLogService.record("AUTH", "2FA_EMAIL_DISABLED", "CAFE_USER", String.valueOf(user.getId()),
                user.getBusinessId(), user.getBranchId(), "CAFE", null, "method=EMAIL_OTP", "SUCCESS");

        return ResponseEntity.ok(ApiResponse.ok("2-Step Verification disabled.", Map.of(
                "twoFactorEnabled", false,
                "method", "EMAIL_OTP"
        )));
    }

    private CafeUser resolveAuthenticatedUser() {
        CafeUserPrincipal principal = SecurityUtils.getCurrentUser();
        if (principal == null || principal.getId() == null) {
            throw new IllegalStateException("Authentication is required.");
        }
        return userRepository.findById(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User account not found."));
    }

    private boolean passwordMatches(String raw, String stored) {
        if (stored == null) return false;
        if (stored.length() == 60 && BCRYPT_PATTERN.matcher(stored).matches()) {
            return passwordEncoder.matches(raw.trim(), stored) || passwordEncoder.matches(raw, stored);
        }
        return raw.trim().equals(stored) || raw.equals(stored);
    }
}
