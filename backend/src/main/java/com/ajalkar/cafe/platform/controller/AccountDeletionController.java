package com.ajalkar.cafe.platform.controller;

import com.ajalkar.cafe.dto.ApiResponse;
import com.ajalkar.cafe.platform.entity.AccountDeletionRequest;
import com.ajalkar.cafe.platform.service.AccountDeletionService;
import com.ajalkar.cafe.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@Tag(name = "Account Deletion & Privacy Compliance", description = "Authenticated self-deletion and Google Play / Apple App Store public deletion request endpoints")
public class AccountDeletionController {

    private final AccountDeletionService accountDeletionService;

    @Autowired(required = false)
    private com.ajalkar.cafe.platform.security.RateLimitService rateLimitService;

    @Data
    public static class AuthenticatedDeleteRequest {
        private String password;
        private String reason;
        private Boolean deleteBusiness;
        private String source;
    }

    @Data
    public static class PublicDeleteRequest {
        private String identifier;
        private String password;
        private String reason;
        private Boolean deleteBusiness;
        private String source;
    }

    @PostMapping({"/api/account/delete", "/api/auth/account/delete"})
    @Operation(summary = "Permanently anonymize authenticated user account (and business PII if requested by owner)")
    public ResponseEntity<ApiResponse<Map<String, Object>>> deleteOwnAccount(
            @RequestBody AuthenticatedDeleteRequest req
    ) {
        Map<String, Object> result = accountDeletionService.executeAuthenticatedDeletion(
                req != null ? req.getPassword() : null,
                req != null ? req.getReason() : null,
                req != null && Boolean.TRUE.equals(req.getDeleteBusiness()),
                req != null ? req.getSource() : "WEB_SETTINGS"
        );
        return ResponseEntity.ok(ApiResponse.ok("Account deletion processed", result));
    }

    @PostMapping("/api/public/account-deletion-request")
    @Operation(summary = "Public account deletion request endpoint for Google Play / Apple App Store compliance")
    public ResponseEntity<ApiResponse<Map<String, Object>>> publicDeletionRequest(
            @RequestBody PublicDeleteRequest req,
            HttpServletRequest httpRequest
    ) {
        String ip = httpRequest != null && httpRequest.getRemoteAddr() != null ? httpRequest.getRemoteAddr() : "local";
        if (rateLimitService != null && !rateLimitService.allow("pub_del:" + ip, 10, 60_000L)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many requests. Please wait a minute.");
        }
        Map<String, Object> result = accountDeletionService.submitPublicDeletionRequest(
                req != null ? req.getIdentifier() : null,
                req != null ? req.getPassword() : null,
                req != null ? req.getReason() : null,
                req != null && Boolean.TRUE.equals(req.getDeleteBusiness()),
                req != null ? req.getSource() : "PUBLIC_WEB_REQUEST"
        );
        return ResponseEntity.ok(ApiResponse.ok("Account deletion request recorded", result));
    }

    @GetMapping("/api/public/account-deletion-status/{referenceCode}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getPublicStatus(@PathVariable String referenceCode) {
        return ResponseEntity.ok(ApiResponse.ok("Deletion request status fetched",
                accountDeletionService.getPublicRequestStatus(referenceCode)));
    }

    @GetMapping("/api/superadmin/account-deletion-requests")
    public ResponseEntity<ApiResponse<List<AccountDeletionRequest>>> listAllDeletionRequests() {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_SUPPORT");
        return ResponseEntity.ok(ApiResponse.ok("Account deletion requests fetched", accountDeletionService.listAllRequests()));
    }
}
