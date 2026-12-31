package com.ajalkar.cafe.platform.controller;

import com.ajalkar.cafe.dto.ApiResponse;
import com.ajalkar.cafe.platform.dto.PlatformPaymentDto;
import com.ajalkar.cafe.platform.entity.PaymentWebhookEvent;
import com.ajalkar.cafe.platform.repository.PaymentWebhookEventRepository;
import com.ajalkar.cafe.platform.service.PlatformInvoiceService;
import com.ajalkar.cafe.platform.service.PlatformPaymentService;
import com.ajalkar.cafe.platform.service.RazorpayClientService;
import com.ajalkar.cafe.security.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequiredArgsConstructor
@Tag(name = "Platform Payments & Invoices", description = "Razorpay orders, signature/webhook verification, refunds, GST calculation, and PDF invoices")
public class PlatformPaymentController {

    private final PlatformPaymentService paymentService;
    private final PlatformInvoiceService invoiceService;
    private final RazorpayClientService razorpayClientService;
    private final PaymentWebhookEventRepository webhookEventRepository;

    @PostMapping("/api/payments/create-order")
    @Operation(summary = "Create Razorpay payment order with authoritative GST breakdown")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.CreateOrderResponse>> createOrder(
            @Valid @RequestBody PlatformPaymentDto.CreateOrderRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Payment order created", paymentService.createPaymentOrder(request)));
    }

    @PostMapping("/api/payments/verify")
    @Operation(summary = "Verify Razorpay payment signature and activate branch subscription")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.PaymentDetail>> verifyPayment(
            @Valid @RequestBody PlatformPaymentDto.VerifyPaymentRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Payment verified and subscription activated", paymentService.verifyAndActivate(request)));
    }

    @PostMapping("/api/payments/fail")
    @Operation(summary = "Record Razorpay checkout failure or cancellation for a pending order")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.PaymentDetail>> markPaymentFailed(
            @Valid @RequestBody PlatformPaymentDto.FailPaymentRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Payment failure recorded", paymentService.markPaymentFailed(request)));
    }

    @PostMapping("/api/payments/manual-submit")
    @Operation(summary = "Submit manual UPI / UTR payment verification for Super Admin approval")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.PaymentDetail>> submitManualPayment(
            @Valid @RequestBody PlatformPaymentDto.ManualSubmitRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Payment verification submitted", paymentService.submitManualPayment(request)));
    }

    @GetMapping("/api/payments/my-subscription")
    @Operation(summary = "Fetch current business/branch subscription status")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.MySubscriptionResponse>> getMySubscription(
            @RequestParam(required = false) Long businessId,
            @RequestParam(required = false) Long branchId
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Subscription status fetched", paymentService.getMySubscription(businessId, branchId)));
    }

    @PostMapping("/api/payments/webhook")
    @Operation(summary = "Idempotent Razorpay webhook endpoint")
    public ResponseEntity<ApiResponse<Void>> webhook(
            @RequestBody String rawPayload,
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
            @RequestHeader(value = "X-Razorpay-Event-Id", required = false) String eventId
    ) {
        paymentService.processWebhook(rawPayload, signature, eventId);
        return ResponseEntity.ok(ApiResponse.ok("Webhook processed", null));
    }

    @GetMapping("/api/superadmin/razorpay/config")
    @Operation(summary = "Get Razorpay configuration summary (secrets masked)")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.RazorpayConfigResponse>> getRazorpayConfig() {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Razorpay configuration fetched", razorpayClientService.getConfigSummary()));
    }

    @PutMapping("/api/superadmin/razorpay/config")
    @Operation(summary = "Update Razorpay configuration (Super Admin only)")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.RazorpayConfigResponse>> updateRazorpayConfig(
            @RequestBody PlatformPaymentDto.RazorpayConfigUpdateRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Razorpay configuration saved", razorpayClientService.saveConfig(request)));
    }

    @PostMapping("/api/superadmin/razorpay/test-connection")
    @Operation(summary = "Test live connection to Razorpay REST API")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.RazorpayConfigResponse>> testRazorpayConnection() {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN");
        return ResponseEntity.ok(ApiResponse.ok("Razorpay connection checked", razorpayClientService.testConnection()));
    }

    @GetMapping("/api/superadmin/webhooks")
    @Operation(summary = "List recent Razorpay webhook events")
    public ResponseEntity<ApiResponse<Page<PaymentWebhookEvent>>> listWebhooks(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE");
        return ResponseEntity.ok(ApiResponse.ok("Webhook events fetched",
                webhookEventRepository.findAll(PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)),
                        Sort.by(Sort.Direction.DESC, "id")))));
    }

    @GetMapping("/api/superadmin/payments")
    public ResponseEntity<ApiResponse<Page<PlatformPaymentDto.PaymentSummary>>> listPayments(
            @RequestParam(required = false) Long businessId,
            @RequestParam(required = false) Long branchId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE", "PLATFORM_ANALYST");
        return ResponseEntity.ok(ApiResponse.ok("Payments fetched",
                paymentService.listPayments(businessId, branchId, status, search, page, size)));
    }

    @GetMapping("/api/superadmin/payments/{id}")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.PaymentDetail>> getPayment(@PathVariable Long id) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE", "PLATFORM_ANALYST");
        return ResponseEntity.ok(ApiResponse.ok("Payment detail fetched", paymentService.getPaymentDetail(id)));
    }

    @PostMapping("/api/superadmin/payments/{id}/approve")
    @Operation(summary = "Approve pending payment and activate branch subscription")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.PaymentDetail>> approve(@PathVariable Long id) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE");
        return ResponseEntity.ok(ApiResponse.ok("Payment approved and subscription activated", paymentService.approvePayment(id)));
    }

    @PostMapping("/api/superadmin/payments/{id}/reject")
    @Operation(summary = "Reject pending payment and issue refund if paid via Razorpay")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.PaymentDetail>> reject(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE");
        String reason = body != null ? body.get("reason") : null;
        return ResponseEntity.ok(ApiResponse.ok("Payment rejected and refunded if captured", paymentService.rejectPayment(id, reason)));
    }

    @PostMapping("/api/superadmin/payments/{id}/refund")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.PaymentDetail>> refund(
            @PathVariable Long id,
            @Valid @RequestBody PlatformPaymentDto.RefundRequest request
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_FINANCE");
        return ResponseEntity.ok(ApiResponse.ok("Refund processed", paymentService.processRefund(id, request)));
    }

    @GetMapping("/api/superadmin/invoices")
    public ResponseEntity<ApiResponse<Page<PlatformPaymentDto.InvoiceSummary>>> listInvoices(
            @RequestParam(required = false) Long businessId,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE", "PLATFORM_ANALYST");
        return ResponseEntity.ok(ApiResponse.ok("Invoices fetched", invoiceService.listInvoices(businessId, search, page, size)));
    }

    @GetMapping("/api/superadmin/invoices/{id}")
    public ResponseEntity<ApiResponse<PlatformPaymentDto.InvoiceSummary>> getInvoice(@PathVariable Long id) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE", "PLATFORM_ANALYST");
        return ResponseEntity.ok(ApiResponse.ok("Invoice fetched", invoiceService.getInvoice(id)));
    }

    @GetMapping("/api/superadmin/invoices/{id}/pdf")
    public ResponseEntity<byte[]> downloadInvoicePdf(@PathVariable Long id) {
        SecurityUtils.requirePlatformRoles("SUPER_ADMIN", "PLATFORM_ADMIN", "PLATFORM_FINANCE", "PLATFORM_ANALYST");
        byte[] pdf = invoiceService.generateInvoicePdf(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=invoice-" + id + ".pdf")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }

    @GetMapping("/api/owner/payments")
    public ResponseEntity<ApiResponse<Page<PlatformPaymentDto.PaymentSummary>>> listOwnerPayments(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Long effBiz = SecurityUtils.validateAndGetBusinessId(null);
        return ResponseEntity.ok(ApiResponse.ok("Business payments fetched", paymentService.listPayments(effBiz, null, null, null, page, size)));
    }

    @GetMapping("/api/owner/invoices")
    public ResponseEntity<ApiResponse<Page<PlatformPaymentDto.InvoiceSummary>>> listOwnerInvoices(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        Long effBiz = SecurityUtils.validateAndGetBusinessId(null);
        return ResponseEntity.ok(ApiResponse.ok("Business invoices fetched", invoiceService.listInvoices(effBiz, null, page, size)));
    }

    @GetMapping("/api/owner/invoices/{id}/pdf")
    public ResponseEntity<byte[]> downloadOwnerInvoicePdf(@PathVariable Long id) {
        Long effBiz = SecurityUtils.validateAndGetBusinessId(null);
        PlatformPaymentDto.InvoiceSummary inv = invoiceService.getInvoice(id);
        if (!effBiz.equals(inv.getBusinessId())) {
            throw new org.springframework.security.access.AccessDeniedException("Invoice belongs to another business");
        }
        byte[] pdf = invoiceService.generateInvoicePdf(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + inv.getInvoiceNumber() + ".pdf")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }
}
