package com.ajalkar.cafe.platform.controller;

import com.ajalkar.cafe.dto.ApiResponse;
import com.ajalkar.cafe.platform.dto.PlatformSubscriptionDto;
import com.ajalkar.cafe.platform.service.PlatformPaymentService;
import com.ajalkar.cafe.platform.service.PlatformSubscriptionService;
import com.ajalkar.cafe.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequiredArgsConstructor
@Tag(name = "Super Admin - Subscriptions & Plans", description = "Per-branch subscription lifecycle, trial management, and configurable pricing plans")
public class PlatformSubscriptionController {

    private final PlatformSubscriptionService subscriptionService;
    private final PlatformPaymentService paymentService;

    @GetMapping("/api/superadmin/plans")
    public ResponseEntity<ApiResponse<List<PlatformSubscriptionDto.PlanDto>>> listPlans(
            @RequestParam(defaultValue = "false") boolean activeOnly
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Plans fetched", subscriptionService.listPlans(activeOnly)));
    }

    @GetMapping("/api/plans/cafe")
    @Operation(summary = "Tenant-accessible active Cafe subscription plans for renewal/upgrade")
    public ResponseEntity<ApiResponse<List<PlatformSubscriptionDto.PlanDto>>> listTenantPlans() {
        return ResponseEntity.ok(ApiResponse.ok("Active Cafe plans fetched", subscriptionService.listPlans(true)));
    }

    @PostMapping("/api/superadmin/plans")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.PlanDto>> createPlan(
            @Valid @RequestBody PlatformSubscriptionDto.PlanRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Plan created", subscriptionService.createPlan(request)));
    }

    @PutMapping("/api/superadmin/plans/{id}")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.PlanDto>> updatePlan(
            @PathVariable Long id,
            @RequestBody PlatformSubscriptionDto.PlanRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Plan updated", subscriptionService.updatePlan(id, request)));
    }

    @PatchMapping("/api/superadmin/plans/{id}/status")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.PlanDto>> togglePlanStatus(
            @PathVariable Long id,
            @RequestParam boolean active
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Plan status updated", subscriptionService.togglePlanStatus(id, active)));
    }

    @DeleteMapping("/api/superadmin/plans/{id}")
    public ResponseEntity<ApiResponse<Void>> deletePlan(@PathVariable Long id) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        subscriptionService.deletePlan(id);
        return ResponseEntity.ok(ApiResponse.ok("Plan deleted", null));
    }

    @GetMapping("/api/superadmin/subscriptions")
    public ResponseEntity<ApiResponse<Page<PlatformSubscriptionDto.SubscriptionSummary>>> listSubscriptions(
            @RequestParam(required = false) Long businessId,
            @RequestParam(required = false) Long branchId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String planType,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Subscriptions fetched",
                subscriptionService.listSubscriptions(businessId, branchId, status, planType, search, page, size)));
    }

    @GetMapping("/api/superadmin/subscriptions/{id}")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionDetail>> getDetail(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok("Subscription detail fetched", subscriptionService.getSubscriptionDetail(id)));
    }

    @PostMapping("/api/superadmin/subscriptions")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionSummary>> createSubscription(
            @Valid @RequestBody PlatformSubscriptionDto.CreateSubscriptionRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Subscription created", subscriptionService.createSubscription(request)));
    }

    @PutMapping("/api/superadmin/subscriptions/{id}")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionSummary>> changePlan(
            @PathVariable Long id,
            @RequestBody PlatformSubscriptionDto.ActionRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Subscription plan updated", subscriptionService.changePlan(id, request)));
    }

    @PostMapping("/api/superadmin/subscriptions/{id}/renew")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionSummary>> renew(
            @PathVariable Long id,
            @RequestBody(required = false) PlatformSubscriptionDto.ActionRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE");
        return ResponseEntity.ok(ApiResponse.ok("Subscription renewed",
                subscriptionService.renewSubscription(id, request != null ? request : new PlatformSubscriptionDto.ActionRequest())));
    }

    @PostMapping("/api/superadmin/subscriptions/{id}/extend")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionSummary>> extend(
            @PathVariable Long id,
            @RequestBody PlatformSubscriptionDto.ActionRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Subscription extended", subscriptionService.extendSubscription(id, request)));
    }

    @PostMapping("/api/superadmin/subscriptions/{id}/suspend")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionSummary>> suspend(
            @PathVariable Long id,
            @RequestBody(required = false) PlatformSubscriptionDto.ActionRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Subscription suspended",
                subscriptionService.transitionStatus(id, "SUSPENDED", request != null ? request.getNotes() : "Suspended by admin")));
    }

    @PostMapping("/api/superadmin/subscriptions/{id}/reactivate")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionSummary>> reactivate(
            @PathVariable Long id,
            @RequestBody(required = false) PlatformSubscriptionDto.ActionRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Subscription reactivated",
                subscriptionService.transitionStatus(id, "ACTIVE", request != null ? request.getNotes() : "Reactivated by admin")));
    }

    @PostMapping("/api/superadmin/subscriptions/{id}/cancel")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionSummary>> cancel(
            @PathVariable Long id,
            @RequestBody(required = false) PlatformSubscriptionDto.ActionRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        String notes = request != null ? request.getNotes() : "Cancelled and refunded by admin";
        return ResponseEntity.ok(ApiResponse.ok("Subscription cancelled and paid amount refunded",
                paymentService.cancelSubscriptionWithRefund(id, notes)));
    }

    @GetMapping("/api/superadmin/trials")
    public ResponseEntity<ApiResponse<Page<PlatformSubscriptionDto.SubscriptionSummary>>> listTrials(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Trials fetched",
                subscriptionService.listSubscriptions(null, null, status, "TRIAL", search, page, size)));
    }

    @PostMapping("/api/superadmin/trials/{id}/convert")
    public ResponseEntity<ApiResponse<PlatformSubscriptionDto.SubscriptionSummary>> convertTrial(
            @PathVariable Long id,
            @RequestBody PlatformSubscriptionDto.ActionRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE");
        return ResponseEntity.ok(ApiResponse.ok("Trial converted to paid plan", subscriptionService.changePlan(id, request)));
    }
}
