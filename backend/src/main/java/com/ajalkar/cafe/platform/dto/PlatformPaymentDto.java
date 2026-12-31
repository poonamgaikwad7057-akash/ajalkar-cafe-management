package com.ajalkar.cafe.platform.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public class PlatformPaymentDto {

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateOrderRequest {
        private Long businessId;
        private Long branchId;
        @NotNull(message = "Plan ID is required")
        private Long planId;
        private Boolean isRenewal;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateOrderResponse {
        private Long paymentId;
        private String paymentRef;
        private String gateway;
        private String gatewayOrderId;
        private String keyId;
        private String mode;
        private long amountInPaise;
        private String currency;
        private BigDecimal baseAmount;
        private BigDecimal discountAmount;
        private BigDecimal taxableAmount;
        private BigDecimal gstRate;
        private BigDecimal cgstAmount;
        private BigDecimal sgstAmount;
        private BigDecimal igstAmount;
        private BigDecimal totalAmount;
        private String planName;
        private String branchName;
        private String businessName;
        private String customerName;
        private String customerEmail;
        private String customerPhone;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VerifyPaymentRequest {
        @NotBlank(message = "Razorpay order ID is required")
        private String razorpayOrderId;
        @NotBlank(message = "Razorpay payment ID is required")
        private String razorpayPaymentId;
        @NotBlank(message = "Razorpay signature is required")
        private String razorpaySignature;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RefundRequest {
        @NotNull(message = "Refund amount is required")
        private BigDecimal amount;
        private String reason;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ManualSubmitRequest {
        private Long businessId;
        private Long branchId;
        private Long planId;
        private Integer durationMonths;
        private String planType;
        private BigDecimal amount;
        @NotBlank(message = "UTR / Transaction Reference number is required")
        private String utrNumber;
        private String screenshotName;
        private String screenshotData;
        private String notes;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FailPaymentRequest {
        @NotBlank(message = "Razorpay order ID is required")
        private String razorpayOrderId;
        private String razorpayPaymentId;
        private String reason;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RazorpayConfigResponse {
        private boolean enabled;
        private String mode;
        private String keyId;
        private boolean hasKeySecret;
        private boolean hasWebhookSecret;
        private String connectionStatus;
        private LocalDateTime lastTestedAtUtc;
        private String lastError;
        private LocalDateTime updatedAtUtc;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RazorpayConfigUpdateRequest {
        private Boolean enabled;
        private String mode;
        private String keyId;
        private String keySecret;
        private String webhookSecret;
        private Boolean clearKeySecret;
        private Boolean clearWebhookSecret;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RazorpayPaymentVerificationResult {
        private boolean verified;
        private String status;
        private String method;
        private String orderId;
        private long amountInPaise;
        private String currency;
        private String error;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MySubscriptionResponse {
        private Long subscriptionId;
        private Long businessId;
        private Long branchId;
        private Long planId;
        private String planCode;
        private String planName;
        private String planType;
        private String status;
        private LocalDateTime startsAtUtc;
        private LocalDateTime expiresAtUtc;
        private long daysRemaining;
        private boolean active;
        private String notes;
        private String latestPaymentRef;
        private String latestPaymentStatus;
        private boolean razorpayEnabled;
        private String razorpayMode;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PaymentSummary {
        private Long id;
        private String paymentRef;
        private Long businessId;
        private String businessName;
        private String customerName;
        private Long branchId;
        private String branchName;
        private Long productId;
        private String productName;
        private Long planId;
        private String planName;
        private String gateway;
        private String gatewayOrderId;
        private String gatewayPaymentId;
        private BigDecimal baseAmount;
        private BigDecimal discountAmount;
        private BigDecimal taxableAmount;
        private BigDecimal gstRate;
        private BigDecimal cgstAmount;
        private BigDecimal sgstAmount;
        private BigDecimal igstAmount;
        private BigDecimal totalAmount;
        private BigDecimal refundedAmount;
        private String currency;
        private String status;
        private String failureReason;
        private String paymentMethod;
        private String razorpayStatus;
        private Boolean isRenewal;
        private Long invoiceId;
        private String screenshotName;
        private String screenshotData;
        private LocalDateTime paidAtUtc;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PaymentDetail {
        private PaymentSummary payment;
        private InvoiceSummary invoice;
        private List<RefundItem> refunds;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RefundItem {
        private Long id;
        private String refundRef;
        private String gatewayRefundId;
        private BigDecimal amount;
        private String reason;
        private String status;
        private LocalDateTime processedAtUtc;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InvoiceSummary {
        private Long id;
        private String invoiceNumber;
        private Long paymentId;
        private Long businessId;
        private Long branchId;
        private String businessName;
        private String branchName;
        private String productName;
        private String planName;
        private String businessGstin;
        private String platformGstin;
        private String placeOfSupply;
        private Boolean isInterState;
        private BigDecimal baseAmount;
        private BigDecimal discountAmount;
        private BigDecimal taxableAmount;
        private BigDecimal gstRate;
        private BigDecimal cgstAmount;
        private BigDecimal sgstAmount;
        private BigDecimal igstAmount;
        private BigDecimal finalAmount;
        private String paymentStatus;
        private String transactionId;
        private LocalDateTime issuedAtUtc;
    }
}
