package com.ajalkar.cafe.platform.service;

import com.ajalkar.cafe.entity.CafeBranch;
import com.ajalkar.cafe.entity.CafeBusiness;
import com.ajalkar.cafe.entity.CafeMenuItem;
import com.ajalkar.cafe.entity.CafeSetting;
import com.ajalkar.cafe.entity.CafeUser;
import com.ajalkar.cafe.exception.ResourceNotFoundException;
import com.ajalkar.cafe.platform.entity.AccountDeletionRequest;
import com.ajalkar.cafe.platform.entity.LoginSession;
import com.ajalkar.cafe.platform.entity.Subscription;
import com.ajalkar.cafe.platform.entity.SubscriptionHistory;
import com.ajalkar.cafe.platform.repository.AccountDeletionRequestRepository;
import com.ajalkar.cafe.platform.repository.BranchUserRepository;
import com.ajalkar.cafe.platform.repository.BusinessUserRepository;
import com.ajalkar.cafe.platform.repository.LoginSessionRepository;
import com.ajalkar.cafe.platform.repository.SubscriptionHistoryRepository;
import com.ajalkar.cafe.platform.repository.SubscriptionRepository;
import com.ajalkar.cafe.platform.repository.UserModulePermissionRepository;
import com.ajalkar.cafe.platform.repository.UserRoleRepository;
import com.ajalkar.cafe.repository.CafeBranchRepository;
import com.ajalkar.cafe.repository.CafeBusinessRepository;
import com.ajalkar.cafe.repository.CafeMenuItemRepository;
import com.ajalkar.cafe.repository.CafeSettingRepository;
import com.ajalkar.cafe.repository.CafeUserRepository;
import com.ajalkar.cafe.security.CafeUserPrincipal;
import com.ajalkar.cafe.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class AccountDeletionService {

    private final CafeUserRepository userRepository;
    private final CafeBusinessRepository businessRepository;
    private final CafeBranchRepository branchRepository;
    private final CafeSettingRepository settingRepository;
    private final CafeMenuItemRepository menuItemRepository;
    private final LoginSessionRepository loginSessionRepository;
    private final UserRoleRepository userRoleRepository;
    private final UserModulePermissionRepository userModulePermissionRepository;
    private final BusinessUserRepository businessUserRepository;
    private final BranchUserRepository branchUserRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionHistoryRepository subscriptionHistoryRepository;
    private final AccountDeletionRequestRepository deletionRequestRepository;
    private final AuditLogService auditLogService;
    private final PasswordEncoder passwordEncoder;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.ajalkar.cafe.service.CafeRealTimeSyncService realTimeSyncService;

    @Transactional
    public Map<String, Object> executeAuthenticatedDeletion(String password, String reason, boolean deleteBusiness, String source) {
        CafeUserPrincipal principal = SecurityUtils.getCurrentUser();
        if (principal == null || principal.getId() == null) {
            throw new IllegalStateException("Authentication is required to delete your account.");
        }
        CafeUser user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User account not found."));

        return executeUserDeletionInternal(
                user,
                password,
                reason,
                deleteBusiness,
                (source != null && !source.isBlank()) ? source.trim().toUpperCase() : "WEB_SETTINGS"
        );
    }

    @Transactional
    public Map<String, Object> submitPublicDeletionRequest(String identifier, String password, String reason, boolean deleteBusiness, String source) {
        String cleanId = identifier != null ? identifier.trim() : "";
        if (cleanId.isBlank()) {
            throw new IllegalArgumentException("Registered email, username, or mobile number is required.");
        }
        String src = (source != null && !source.isBlank()) ? source.trim().toUpperCase() : "PUBLIC_WEB_REQUEST";

        // If user supplied a password on the external deletion portal, attempt verified self-service deletion
        if (password != null && !password.isBlank()) {
            CafeUser user = resolveUserByIdentifier(cleanId);
            if (user == null || !passwordMatches(password, user.getPassword())) {
                throw new IllegalArgumentException("Invalid credentials. Please verify your identifier and password, or submit a verification request without password.");
            }
            return executeUserDeletionInternal(user, password, reason, deleteBusiness, "PUBLIC_WEB_SELF_SERVICE");
        }

        // Otherwise record an external deletion request for grievance/admin verification without disclosing user existence
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        String refCode = generateRefCode();
        CafeUser matched = resolveUserByIdentifier(cleanId);

        AccountDeletionRequest saved = deletionRequestRepository.save(AccountDeletionRequest.builder()
                .referenceCode(refCode)
                .userId(matched != null ? matched.getId() : null)
                .businessId(matched != null ? matched.getBusinessId() : null)
                .branchId(matched != null ? matched.getBranchId() : null)
                .requesterIdentifier(maskIdentifier(cleanId))
                .deletionScope(deleteBusiness ? "BUSINESS_AND_ACCOUNT" : "USER_ACCOUNT")
                .source(src)
                .status("PENDING_VERIFICATION")
                .reason(reason != null && !reason.isBlank() ? reason.trim() : "Requested via public account deletion portal")
                .financialRecordsPreserved(true)
                .requestedAtUtc(nowUtc)
                .build());

        auditLogService.record(
                "PRIVACY",
                "ACCOUNT_DELETION_REQUESTED",
                "ACCOUNT_DELETION_REQUEST",
                saved.getReferenceCode(),
                matched != null ? matched.getBusinessId() : null,
                matched != null ? matched.getBranchId() : null,
                "CAFE",
                null,
                "scope=" + saved.getDeletionScope() + ",source=" + src,
                "SUCCESS"
        );

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("referenceCode", saved.getReferenceCode());
        resp.put("status", saved.getStatus());
        resp.put("financialRecordsPreserved", true);
        resp.put("message", "If an active account matches the submitted identifier, our Privacy & Grievance team will verify ownership and complete deletion/anonymization within 7 business days while retaining statutory tax/GST invoices as required by Indian law.");
        return resp;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getPublicRequestStatus(String referenceCode) {
        AccountDeletionRequest req = deletionRequestRepository.findByReferenceCode(referenceCode.trim().toUpperCase())
                .orElseThrow(() -> new ResourceNotFoundException("Deletion request reference not found: " + referenceCode));
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("referenceCode", req.getReferenceCode());
        res.put("status", req.getStatus());
        res.put("deletionScope", req.getDeletionScope());
        res.put("financialRecordsPreserved", req.getFinancialRecordsPreserved());
        res.put("requestedAtUtc", req.getRequestedAtUtc());
        res.put("processedAtUtc", req.getProcessedAtUtc());
        return res;
    }

    @Transactional(readOnly = true)
    public List<AccountDeletionRequest> listAllRequests() {
        return deletionRequestRepository.findAllByOrderByRequestedAtUtcDesc();
    }

    private Map<String, Object> executeUserDeletionInternal(
            CafeUser user,
            String password,
            String reason,
            boolean deleteBusinessRequested,
            String source
    ) {
        if ("PLATFORM".equalsIgnoreCase(user.getUserScope())
                || "SUPER_ADMIN".equalsIgnoreCase(user.getRole())
                || "PLATFORM_ADMIN".equalsIgnoreCase(user.getRole())) {
            throw new IllegalStateException("Platform Super Admin accounts cannot be self-deleted. Contact the platform administrator.");
        }
        if (password == null || password.isBlank() || !passwordMatches(password, user.getPassword())) {
            throw new IllegalArgumentException("Incorrect password. Password verification is required to delete an account.");
        }

        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        Long bizId = user.getBusinessId();
        String roleUpper = user.getRole() != null ? user.getRole().trim().toUpperCase() : "";
        boolean isOwnerOrSingle = Set.of("ADMIN", "OWNER", "ADMIN_OWNER", "BUSINESS_OWNER", "SINGLE_USER", "CAFE_ADMIN")
                .contains(roleUpper);
        boolean shouldAnonymizeBusiness = deleteBusinessRequested && isOwnerOrSingle && bizId != null && bizId > 1L;
        if (bizId != null && bizId == 1L && deleteBusinessRequested) {
            // Preserve shared seed business #1 if flagged, or allow individual user deletion
            shouldAnonymizeBusiness = false;
        }

        String scope = shouldAnonymizeBusiness ? "BUSINESS_AND_ACCOUNT" : "USER_ACCOUNT";
        String maskedRequester = maskIdentifier(user.getEmail() != null ? user.getEmail() : user.getUsername());
        int anonymizedUsersCount = 0;
        int revokedSessionsCount = 0;

        if (shouldAnonymizeBusiness) {
            List<CafeUser> bizUsers = userRepository.findByBusinessId(bizId);
            for (CafeUser u : bizUsers) {
                revokedSessionsCount += revokeAllUserSessions(u.getId(), nowUtc);
                anonymizeSingleUser(u, nowUtc);
                anonymizedUsersCount++;
            }

            businessRepository.findById(bizId).ifPresent(biz -> {
                biz.setOwnerName("Deleted Account");
                biz.setEmail(null);
                biz.setMobile(null);
                biz.setAddress("Anonymized");
                biz.setGstin(null);
                biz.setStatus("ARCHIVED");
                biz.setArchivedAt(nowUtc);
                businessRepository.save(biz);
            });

            for (CafeBranch br : branchRepository.findByBusinessId(bizId)) {
                br.setManagerName("Deleted");
                br.setEmail(null);
                br.setPhone(null);
                br.setAddress("Anonymized");
                br.setAdminUsername("deleted_br_" + br.getId());
                br.setAdminPassword(null);
                br.setStatus("INACTIVE");
                branchRepository.save(br);
            }

            settingRepository.findByBusinessId(bizId).ifPresent(s -> {
                s.setOwnerName("Deleted Account");
                s.setEmail(null);
                s.setPhone(null);
                s.setAddress(null);
                s.setLogo(null);
                s.setBankName(null);
                s.setAccountHolderName(null);
                s.setAccountNumber(null);
                s.setIfscCode(null);
                s.setUpiId(null);
                s.setBankPhoneNumber(null);
                settingRepository.save(s);
            });

            List<CafeMenuItem> items = menuItemRepository.findByBusinessId(bizId);
            for (CafeMenuItem item : items) {
                if (item.getImage() != null) {
                    item.setImage(null);
                    menuItemRepository.save(item);
                }
            }

            for (Subscription sub : subscriptionRepository.findByBusinessIdOrderByCreatedAtDesc(bizId)) {
                if (!"CANCELLED".equalsIgnoreCase(sub.getStatus())) {
                    String oldStatus = sub.getStatus();
                    sub.setStatus("CANCELLED");
                    sub.setActive(false);
                    sub.setNotes("Cancelled upon verified account & business deletion request.");
                    subscriptionRepository.save(sub);
                    subscriptionHistoryRepository.save(SubscriptionHistory.builder()
                            .subscriptionId(sub.getId())
                            .businessId(sub.getBusinessId())
                            .branchId(sub.getBranchId())
                            .action("ACCOUNT_DELETED_CANCELLED")
                            .oldPlanId(sub.getPlanId())
                            .newPlanId(sub.getPlanId())
                            .oldStatus(oldStatus)
                            .newStatus("CANCELLED")
                            .notes("Subscription cancelled by account deletion workflow")
                            .performedBy(user.getId())
                            .build());
                }
            }
        } else {
            revokedSessionsCount += revokeAllUserSessions(user.getId(), nowUtc);
            anonymizeSingleUser(user, nowUtc);
            anonymizedUsersCount = 1;
        }

        String refCode = generateRefCode();
        String summary = String.format(
                "Anonymized %d user profile(s), revoked %d active session(s)%s. Statutory GST invoices, bills, payments, refunds, and audit logs preserved for legal compliance.",
                anonymizedUsersCount,
                revokedSessionsCount,
                shouldAnonymizeBusiness ? ", scrubbed business contact/bank/UPI/logo/menu images and cancelled active subscriptions" : ""
        );

        AccountDeletionRequest record = deletionRequestRepository.save(AccountDeletionRequest.builder()
                .referenceCode(refCode)
                .userId(user.getId())
                .businessId(bizId)
                .branchId(user.getBranchId())
                .requesterIdentifier(maskedRequester)
                .deletionScope(scope)
                .source(source)
                .status("COMPLETED")
                .reason(reason != null && !reason.isBlank() ? reason.trim() : "User initiated account deletion")
                .anonymizedSummary(summary)
                .financialRecordsPreserved(true)
                .requestedAtUtc(nowUtc)
                .processedAtUtc(nowUtc)
                .build());

        auditLogService.record(
                "PRIVACY",
                "ACCOUNT_DELETED",
                "CAFE_USER",
                String.valueOf(user.getId()),
                bizId,
                user.getBranchId(),
                "CAFE",
                "ACTIVE",
                "COMPLETED:" + refCode + ":" + scope,
                "SUCCESS"
        );

        if (realTimeSyncService != null && bizId != null) {
            realTimeSyncService.publishAfterCommit(com.ajalkar.cafe.dto.RealTimeEventDto.builder()
                    .eventType("ACCOUNT_DELETED")
                    .businessId(bizId)
                    .branchId(user.getBranchId())
                    .entityId(String.valueOf(user.getId()))
                    .action("DELETE")
                    .timestamp(System.currentTimeMillis())
                    .message("Account deletion completed: " + refCode)
                    .build());
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("referenceCode", record.getReferenceCode());
        result.put("status", record.getStatus());
        result.put("deletionScope", scope);
        result.put("anonymizedUsers", anonymizedUsersCount);
        result.put("revokedSessions", revokedSessionsCount);
        result.put("financialRecordsPreserved", true);
        result.put("message", "Your account personal data has been permanently anonymized and active sessions terminated. Statutorily required financial/GST tax records are retained securely as mandated by Indian law.");
        return result;
    }

    private void anonymizeSingleUser(CafeUser u, LocalDateTime nowUtc) {
        u.setActive(false);
        u.setFullName("Deleted User #" + u.getId());
        u.setEmail(null);
        u.setPhone(null);
        u.setUsername("deleted_" + u.getId() + "_" + System.currentTimeMillis());
        u.setPassword(passwordEncoder.encode(UUID.randomUUID().toString() + "!Del#2026"));
        u.setTwoFactorEnabled(false);
        u.setTwoFactorSecretEnc(null);
        u.setLockedUntil(null);
        u.setFailedLoginAttempts(0);
        u.setUpdatedAt(nowUtc);
        userRepository.save(u);

        try { userRoleRepository.deleteAll(userRoleRepository.findByUserId(u.getId())); } catch (Exception ignored) {}
        try { userModulePermissionRepository.deleteAll(userModulePermissionRepository.findByUserId(u.getId())); } catch (Exception ignored) {}
        try { branchUserRepository.deleteAll(branchUserRepository.findByUserId(u.getId())); } catch (Exception ignored) {}
        try { businessUserRepository.deleteAll(businessUserRepository.findByUserId(u.getId())); } catch (Exception ignored) {}
    }

    private int revokeAllUserSessions(Long userId, LocalDateTime nowUtc) {
        int count = 0;
        for (String status : java.util.List.of("SUCCESS", "ACTIVE")) {
            for (LoginSession sess : loginSessionRepository.findByUserIdAndLoginStatus(userId, status)) {
                sess.setLoginStatus("REVOKED");
                sess.setFailureReason("Account deleted");
                sess.setRevokedAtUtc(nowUtc);
                loginSessionRepository.save(sess);
                count++;
            }
        }
        return count;
    }

    private CafeUser resolveUserByIdentifier(String raw) {
        String cleanPhone = raw.replaceAll("[^0-9]", "");
        if (cleanPhone.startsWith("91") && cleanPhone.length() == 12) {
            cleanPhone = cleanPhone.substring(2);
        }
        final String phoneCandidate = cleanPhone.length() == 10 ? cleanPhone : null;
        return userRepository.findByIdentifier(raw)
                .or(() -> phoneCandidate != null ? userRepository.findByPhone(phoneCandidate) : Optional.empty())
                .or(() -> userRepository.findByUsernameIgnoreCase(raw))
                .or(() -> userRepository.findByEmailIgnoreCase(raw))
                .orElse(null);
    }

    private boolean passwordMatches(String raw, String stored) {
        if (raw == null || stored == null) return false;
        if (stored.startsWith("$2")) {
            return passwordEncoder.matches(raw.trim(), stored) || passwordEncoder.matches(raw, stored);
        }
        return raw.trim().equals(stored) || raw.equals(stored);
    }

    private String generateRefCode() {
        String date = LocalDate.now(ZoneOffset.UTC).format(DateTimeFormatter.BASIC_ISO_DATE);
        String rand = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        return "DEL-" + date + "-" + rand;
    }

    private String maskIdentifier(String input) {
        if (input == null || input.isBlank()) return "***";
        String s = input.trim();
        int at = s.indexOf('@');
        if (at > 1) {
            return s.charAt(0) + "***" + s.substring(at);
        }
        if (s.length() <= 3) return "***";
        return s.substring(0, 2) + "***" + s.substring(s.length() - 2);
    }
}
