package com.ajalkar.cafe.platform.service;

import com.ajalkar.cafe.entity.CafeBranch;
import com.ajalkar.cafe.entity.CafeBusiness;
import com.ajalkar.cafe.exception.ResourceNotFoundException;
import com.ajalkar.cafe.platform.dto.PlatformPaymentDto;
import com.ajalkar.cafe.platform.dto.PlatformSubscriptionDto;
import com.ajalkar.cafe.platform.entity.*;
import com.ajalkar.cafe.platform.repository.*;
import com.ajalkar.cafe.repository.CafeBranchRepository;
import com.ajalkar.cafe.repository.CafeBusinessRepository;
import com.ajalkar.cafe.security.CafeUserPrincipal;
import com.ajalkar.cafe.security.SecurityUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PlatformPaymentService {

    private final PlatformPaymentRepository paymentRepository;
    private final PaymentWebhookEventRepository webhookEventRepository;
    private final PlatformInvoiceRepository invoiceRepository;
    private final RefundRepository refundRepository;
    private final SubscriptionPlanRepository planRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionHistoryRepository historyRepository;
    private final ProductRepository productRepository;
    private final CafeBusinessRepository businessRepository;
    private final CafeBranchRepository branchRepository;
    private final com.ajalkar.cafe.repository.CafeUserRepository userRepository;
    private final PlatformSettingRepository settingRepository;
    private final RazorpayClientService razorpayClientService;
    private final PlatformInvoiceService invoiceService;
    private final PlatformSubscriptionService subscriptionService;
    private final PlatformNotificationService notificationService;
    private final AuditLogService auditLogService;
    private final com.ajalkar.cafe.service.CafeRealTimeSyncService realTimeSyncService;
    private final ObjectMapper objectMapper;

    @Transactional
    public PlatformPaymentDto.CreateOrderResponse createPaymentOrder(PlatformPaymentDto.CreateOrderRequest req) {
        Long effBizId = SecurityUtils.isPlatformUser() && req.getBusinessId() != null
                ? req.getBusinessId()
                : SecurityUtils.validateAndGetBusinessId(req.getBusinessId());

        CafeBusiness biz = businessRepository.findById(effBizId)
                .orElseThrow(() -> new ResourceNotFoundException("Business not found"));
        // Anchor subscription payment to the business's primary HQ branch (1 customer = 1 subscription)
        CafeBranch branch = branchRepository.findFirstByBusinessIdOrderByIdAsc(effBizId)
                .orElseGet(() -> req.getBranchId() != null
                        ? branchRepository.findByIdAndBusinessId(req.getBranchId(), effBizId)
                                .orElseThrow(() -> new IllegalArgumentException("Branch does not belong to specified business"))
                        : null);
        if (branch == null) {
            throw new ResourceNotFoundException("Primary branch not found for business");
        }
        SubscriptionPlan plan = planRepository.findById(req.getPlanId())
                .orElseThrow(() -> new ResourceNotFoundException("Subscription plan not found"));

        if ("TRIAL".equalsIgnoreCase(plan.getPlanType())) {
            throw new IllegalArgumentException("Free trial plans do not require gateway checkout.");
        }
        if (Boolean.FALSE.equals(plan.getActive()) || "INACTIVE".equalsIgnoreCase(plan.getStatus())) {
            throw new IllegalArgumentException("Selected subscription plan is currently inactive.");
        }
        List<Subscription> existingSubs = PlatformSubscriptionService.selectCustomerSubscriptions(
                subscriptionRepository.findByBusinessIdOrderByCreatedAtDesc(effBizId));
        if (!existingSubs.isEmpty()) {
            Subscription cur = existingSubs.get(0);
            if ("ACTIVE".equalsIgnoreCase(cur.getStatus()) && "LIFETIME".equalsIgnoreCase(cur.getPlanType())) {
                throw new IllegalStateException("Business already holds an active Lifetime subscription.");
            }
        }
        boolean isRenewal = Boolean.TRUE.equals(req.getIsRenewal())
                || (!existingSubs.isEmpty() && !"TRIAL".equalsIgnoreCase(existingSubs.get(0).getPlanType()));

        // Compute authoritative BigDecimal GST breakdown
        BigDecimal base = plan.getBasePrice() != null ? plan.getBasePrice() : BigDecimal.ZERO;
        BigDecimal discount = plan.getDiscountAmount() != null ? plan.getDiscountAmount() : BigDecimal.ZERO;
        BigDecimal gstRate = plan.getGstRate() != null ? plan.getGstRate() : getDefaultGstRate();
        boolean taxInclusive = Boolean.TRUE.equals(plan.getTaxInclusive());

        BigDecimal netAfterDiscount = base.subtract(discount).max(BigDecimal.ZERO);
        BigDecimal taxableAmount;
        BigDecimal gstAmount;
        BigDecimal totalAmount;

        if (taxInclusive && gstRate.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal divisor = BigDecimal.ONE.add(gstRate.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP));
            taxableAmount = netAfterDiscount.divide(divisor, 2, RoundingMode.HALF_UP);
            gstAmount = netAfterDiscount.subtract(taxableAmount).setScale(2, RoundingMode.HALF_UP);
            totalAmount = netAfterDiscount.setScale(2, RoundingMode.HALF_UP);
        } else {
            taxableAmount = netAfterDiscount.setScale(2, RoundingMode.HALF_UP);
            gstAmount = taxableAmount.multiply(gstRate).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
            totalAmount = taxableAmount.add(gstAmount).setScale(2, RoundingMode.HALF_UP);
        }

        String platformStateCode = getSetting("gst.platform_state_code", "27");
        String bizGstin = biz.getGstin();
        boolean isInterState = bizGstin != null && bizGstin.length() >= 2 && !bizGstin.substring(0, 2).equals(platformStateCode);

        BigDecimal cgst = isInterState ? BigDecimal.ZERO : gstAmount.divide(new BigDecimal("2"), 2, RoundingMode.HALF_UP);
        BigDecimal sgst = isInterState ? BigDecimal.ZERO : gstAmount.subtract(cgst);
        BigDecimal igst = isInterState ? gstAmount : BigDecimal.ZERO;

        String paymentRef = "PAY-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        long paise = totalAmount.multiply(new BigDecimal("100")).longValue();

        String gatewayOrderId = razorpayClientService.createOrder(
                paise, "INR", paymentRef,
                Map.of("businessId", effBizId, "branchId", branch.getId(), "planId", plan.getId())
        );

        CafeUserPrincipal actor = SecurityUtils.getCurrentUser();
        PlatformPayment payment = paymentRepository.save(PlatformPayment.builder()
                .paymentRef(paymentRef)
                .businessId(effBizId)
                .branchId(branch.getId())
                .productId(plan.getProductId())
                .planId(plan.getId())
                .gateway("RAZORPAY")
                .gatewayOrderId(gatewayOrderId)
                .baseAmount(base)
                .discountAmount(discount)
                .taxableAmount(taxableAmount)
                .gstRate(gstRate)
                .cgstAmount(cgst)
                .sgstAmount(sgst)
                .igstAmount(igst)
                .totalAmount(totalAmount)
                .currency("INR")
                .status("PENDING")
                .isRenewal(isRenewal)
                .createdBy(actor != null ? actor.getId() : null)
                .build());

        auditLogService.record("PAYMENT", "PAYMENT_ORDER_CREATED", "PLATFORM_PAYMENT", String.valueOf(payment.getId()),
                effBizId, branch.getId(), "CAFE", null, paymentRef + ":" + totalAmount, "SUCCESS");

        return PlatformPaymentDto.CreateOrderResponse.builder()
                .paymentId(payment.getId())
                .paymentRef(paymentRef)
                .gateway("RAZORPAY")
                .gatewayOrderId(gatewayOrderId)
                .keyId(razorpayClientService.getKeyId())
                .mode(razorpayClientService.getMode())
                .amountInPaise(paise)
                .currency("INR")
                .baseAmount(base)
                .discountAmount(discount)
                .taxableAmount(taxableAmount)
                .gstRate(gstRate)
                .cgstAmount(cgst)
                .sgstAmount(sgst)
                .igstAmount(igst)
                .totalAmount(totalAmount)
                .planName(plan.getName())
                .branchName(branch.getBranchName())
                .businessName(biz.getBusinessName())
                .customerName(biz.getOwnerName() != null ? biz.getOwnerName() : biz.getBusinessName())
                .customerEmail(biz.getEmail())
                .customerPhone(biz.getMobile())
                .build();
    }

    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public PlatformPaymentDto.PaymentDetail verifyAndActivate(PlatformPaymentDto.VerifyPaymentRequest req) {
        PlatformPayment payment = paymentRepository.findByGatewayOrderId(req.getRazorpayOrderId().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Payment order not found"));

        if (!SecurityUtils.isPlatformUser()) {
            Long effBiz = SecurityUtils.validateAndGetBusinessId(payment.getBusinessId());
            if (!effBiz.equals(payment.getBusinessId())) {
                throw new org.springframework.security.access.AccessDeniedException("Payment belongs to another business");
            }
        }

        if ("SUCCESS".equalsIgnoreCase(payment.getStatus())) {
            return getPaymentDetail(payment.getId());
        }

        String orderId = req.getRazorpayOrderId().trim();
        String rzpPaymentId = req.getRazorpayPaymentId().trim();
        String signature = req.getRazorpaySignature().trim();

        boolean validSig = razorpayClientService.verifyPaymentSignature(orderId, rzpPaymentId, signature);
        if (!validSig) {
            payment.setStatus("FAILED");
            payment.setRazorpayStatus("signature_failed");
            payment.setFailureReason("HMAC signature verification failed");
            paymentRepository.save(payment);
            auditLogService.record("PAYMENT", "PAYMENT_VERIFICATION_FAILED", "PLATFORM_PAYMENT", String.valueOf(payment.getId()),
                    payment.getBusinessId(), payment.getBranchId(), "CAFE", "PENDING", "FAILED", "FAILURE");
            throw new IllegalArgumentException("Payment signature verification failed.");
        }

        long expectedPaise = payment.getTotalAmount().multiply(new BigDecimal("100")).longValue();
        PlatformPaymentDto.RazorpayPaymentVerificationResult apiVerification =
                razorpayClientService.fetchAndVerifyPayment(rzpPaymentId, orderId, expectedPaise);
        if (apiVerification == null || !apiVerification.isVerified()) {
            String err = apiVerification != null && apiVerification.getError() != null
                    ? apiVerification.getError()
                    : "Razorpay API payment verification failed";
            payment.setStatus("FAILED");
            payment.setGatewayPaymentId(rzpPaymentId);
            payment.setRazorpayStatus(apiVerification != null ? apiVerification.getStatus() : "failed");
            payment.setFailureReason(err);
            paymentRepository.save(payment);
            auditLogService.record("PAYMENT", "PAYMENT_API_VERIFICATION_FAILED", "PLATFORM_PAYMENT", String.valueOf(payment.getId()),
                    payment.getBusinessId(), payment.getBranchId(), "CAFE", "PENDING", "FAILED:" + err, "FAILURE");
            throw new IllegalArgumentException(err);
        }

        payment.setPaymentMethod(apiVerification.getMethod());
        payment.setRazorpayStatus(apiVerification.getStatus());
        // Require explicit Super Admin approval before activating/extending subscription
        markPaymentPendingApproval(payment, rzpPaymentId, signature);
        return getPaymentDetail(payment.getId());
    }

    @Transactional
    public PlatformPaymentDto.PaymentDetail markPaymentFailed(PlatformPaymentDto.FailPaymentRequest req) {
        PlatformPayment payment = paymentRepository.findByGatewayOrderId(req.getRazorpayOrderId().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Payment order not found"));
        if (!SecurityUtils.isPlatformUser()) {
            Long effBiz = SecurityUtils.validateAndGetBusinessId(payment.getBusinessId());
            if (!effBiz.equals(payment.getBusinessId())) {
                throw new org.springframework.security.access.AccessDeniedException("Payment belongs to another business");
            }
        }
        if ("PENDING".equalsIgnoreCase(payment.getStatus())) {
            payment.setStatus("FAILED");
            if (req.getRazorpayPaymentId() != null && !req.getRazorpayPaymentId().isBlank()) {
                payment.setGatewayPaymentId(req.getRazorpayPaymentId().trim());
            }
            payment.setRazorpayStatus("failed");
            payment.setFailureReason(req.getReason() != null && !req.getReason().isBlank()
                    ? req.getReason().trim() : "Payment cancelled or failed at Razorpay checkout");
            paymentRepository.save(payment);
            auditLogService.record("PAYMENT", "PAYMENT_FAILED", "PLATFORM_PAYMENT", String.valueOf(payment.getId()),
                    payment.getBusinessId(), payment.getBranchId(), "CAFE", "PENDING", "FAILED", "FAILURE");
            publishPaymentAndSubSync(payment.getBusinessId(), payment.getBranchId(), "UPDATE",
                    "Payment " + payment.getPaymentRef() + " failed");
        }
        return getPaymentDetail(payment.getId());
    }

    @Transactional
    public PlatformPaymentDto.PaymentDetail approvePayment(Long paymentId) {
        PlatformPayment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));
        if ("SUCCESS".equalsIgnoreCase(payment.getStatus())) {
            return getPaymentDetail(payment.getId());
        }
        if ("FAILED".equalsIgnoreCase(payment.getStatus()) || "REFUNDED".equalsIgnoreCase(payment.getStatus())) {
            throw new IllegalArgumentException("Cannot approve a payment with status " + payment.getStatus());
        }
        String gwPayId = payment.getGatewayPaymentId() != null ? payment.getGatewayPaymentId() : "MANUAL_APPROVED";
        String gwSig = payment.getGatewaySignature() != null ? payment.getGatewaySignature() : "SUPERADMIN_APPROVED";
        settleVerifiedPayment(payment, gwPayId, gwSig);
        return getPaymentDetail(payment.getId());
    }

    @Transactional
    public void processWebhook(String rawPayload, String signatureHeader, String eventIdHeader) {
        boolean sigValid = razorpayClientService.verifyWebhookSignature(rawPayload, signatureHeader);
        if (!sigValid) {
            throw new SecurityException("Invalid Razorpay webhook signature");
        }

        try {
            JsonNode root = objectMapper.readTree(rawPayload);
            String eventType = root.has("event") ? root.get("event").asText() : "unknown";
            String eventId = (eventIdHeader != null && !eventIdHeader.isBlank())
                    ? eventIdHeader.trim()
                    : razorpayClientService.hmacSha256Hex(rawPayload, "dedup");

            if (webhookEventRepository.existsByEventId(eventId)) {
                log.info("Ignoring duplicate Razorpay webhook event {}", eventId);
                return;
            }

            PaymentWebhookEvent evt = webhookEventRepository.save(PaymentWebhookEvent.builder()
                    .gateway("RAZORPAY")
                    .eventId(eventId)
                    .eventType(eventType)
                    .payloadJson(rawPayload)
                    .signatureVerified(true)
                    .processed(false)
                    .build());

            JsonNode payEntity = root.path("payload").path("payment").path("entity");
            String orderId = payEntity.path("order_id").asText(null);
            String paymentId = payEntity.path("id").asText(null);

            if (orderId != null) {
                paymentRepository.findByGatewayOrderId(orderId).ifPresent(payment -> {
                    if (("payment.captured".equalsIgnoreCase(eventType) || "order.paid".equalsIgnoreCase(eventType))
                            && !"SUCCESS".equalsIgnoreCase(payment.getStatus())
                            && !"REFUNDED".equalsIgnoreCase(payment.getStatus())) {
                        long paidPaise = payEntity.path("amount").asLong(-1);
                        long expectedPaise = payment.getTotalAmount().multiply(new BigDecimal("100")).longValue();
                        if (paidPaise <= 0 || paidPaise == expectedPaise) {
                            String method = payEntity.path("method").asText(null);
                            if (method != null && !method.isBlank()) {
                                payment.setPaymentMethod(method);
                            }
                            payment.setRazorpayStatus("captured");
                            // Never auto-approve via webhook: queue for Super Admin Approve/Reject if not already queued
                            if (payment.getGatewayPaymentId() == null || payment.getGatewayPaymentId().isBlank()) {
                                markPaymentPendingApproval(payment, paymentId, "WEBHOOK_VERIFIED");
                                evt.setProcessingNotes("Verified captured payment & queued for Super Admin approval: " + orderId);
                            } else {
                                paymentRepository.save(payment);
                                evt.setProcessingNotes("Payment already verified & awaiting Super Admin approval: " + orderId);
                            }
                        } else {
                            evt.setProcessingNotes("Ignored webhook amount mismatch for order " + orderId);
                        }
                    } else if ("payment.failed".equalsIgnoreCase(eventType) && "PENDING".equalsIgnoreCase(payment.getStatus())) {
                        payment.setStatus("FAILED");
                        payment.setGatewayPaymentId(paymentId);
                        payment.setRazorpayStatus("failed");
                        payment.setFailureReason(payEntity.path("error_description").asText("Payment failed at gateway"));
                        paymentRepository.save(payment);
                        evt.setProcessingNotes("Marked payment FAILED for order " + orderId);
                    }
                });
            }

            evt.setProcessed(true);
            evt.setProcessedAtUtc(LocalDateTime.now(ZoneOffset.UTC));
            webhookEventRepository.save(evt);
        } catch (SecurityException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Webhook processing failed: " + ex.getMessage(), ex);
        }
    }

    private void markPaymentPendingApproval(PlatformPayment payment, String gatewayPaymentId, String signature) {
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        payment.setGatewayPaymentId(gatewayPaymentId);
        payment.setGatewaySignature(signature);
        payment.setStatus("PENDING");
        payment.setPaidAtUtc(nowUtc);
        payment = paymentRepository.save(payment);
        final Long payProductId = payment.getProductId();
        final Long payBranchId = payment.getBranchId();

        SubscriptionPlan plan = planRepository.findById(payment.getPlanId())
                .orElseThrow(() -> new ResourceNotFoundException("Plan not found"));

        List<Subscription> bizSubs = subscriptionRepository.findByBusinessIdOrderByCreatedAtDesc(payment.getBusinessId()).stream()
                .filter(s -> Objects.equals(s.getProductId(), payProductId))
                .filter(s -> Set.of("TRIAL", "ACTIVE", "PENDING", "EXPIRED").contains(s.getStatus() != null ? s.getStatus().toUpperCase() : ""))
                .toList();
        Subscription existingSub = bizSubs.stream()
                .filter(s -> Objects.equals(s.getBranchId(), payBranchId))
                .findFirst()
                .orElse(bizSubs.isEmpty() ? null : bizSubs.get(0));
        // Retire any duplicate sub-branch active/trial/pending rows so 1 business holds only 1 subscription
        for (Subscription extra : bizSubs) {
            if (existingSub == null || !Objects.equals(extra.getId(), existingSub.getId())) {
                String extraOldStatus = extra.getStatus();
                extra.setStatus("CANCELLED");
                extra.setActive(false);
                subscriptionRepository.save(extra);
                historyRepository.save(SubscriptionHistory.builder()
                        .subscriptionId(extra.getId())
                        .businessId(extra.getBusinessId())
                        .branchId(extra.getBranchId())
                        .action("REPLACED")
                        .oldPlanId(extra.getPlanId())
                        .newPlanId(plan.getId())
                        .oldStatus(extraOldStatus)
                        .newStatus("CANCELLED")
                        .notes("Consolidated into business subscription on payment " + payment.getPaymentRef())
                        .build());
            }
        }
        Subscription sub;
        if (existingSub != null) {
            sub = existingSub;
            String oldStatus = sub.getStatus();
            Long oldPlanId = sub.getPlanId();
            boolean hasValidAccess = Set.of("ACTIVE", "TRIAL").contains(oldStatus != null ? oldStatus.toUpperCase() : "")
                    && (sub.getExpiresAtUtc() == null || !sub.getExpiresAtUtc().isBefore(nowUtc));
            if (!hasValidAccess) {
                sub.setPlanId(plan.getId());
                sub.setPlanType(plan.getPlanType());
                sub.setStatus("PENDING");
                sub.setActive(false);
            }
            sub.setLastPaymentId(payment.getId());
            sub.setNotes("Upgrade payment submitted (" + payment.getPaymentRef() + "). Waiting for Super Admin approval.");
            sub = subscriptionRepository.save(sub);

            historyRepository.save(SubscriptionHistory.builder()
                    .subscriptionId(sub.getId())
                    .businessId(sub.getBusinessId())
                    .branchId(sub.getBranchId())
                    .action("PAYMENT_PENDING_APPROVAL")
                    .oldPlanId(oldPlanId)
                    .newPlanId(plan.getId())
                    .oldStatus(oldStatus)
                    .newStatus(sub.getStatus())
                    .notes("Payment " + payment.getPaymentRef() + " waiting for Super Admin approval")
                    .build());
        } else {
            sub = subscriptionRepository.save(Subscription.builder()
                    .businessId(payment.getBusinessId())
                    .branchId(payment.getBranchId())
                    .productId(payment.getProductId())
                    .planId(plan.getId())
                    .planType(plan.getPlanType())
                    .status("PENDING")
                    .startsAtUtc(nowUtc)
                    .expiresAtUtc(nowUtc)
                    .trialUsed(false)
                    .lastPaymentId(payment.getId())
                    .active(false)
                    .notes("Payment submitted (" + payment.getPaymentRef() + "). Waiting for Super Admin approval.")
                    .build());

            historyRepository.save(SubscriptionHistory.builder()
                    .subscriptionId(sub.getId())
                    .businessId(sub.getBusinessId())
                    .branchId(sub.getBranchId())
                    .action("PAYMENT_PENDING_APPROVAL")
                    .newPlanId(plan.getId())
                    .newStatus("PENDING")
                    .notes("Payment " + payment.getPaymentRef() + " waiting for Super Admin approval")
                    .build());
        }

        payment.setSubscriptionId(sub.getId());
        paymentRepository.save(payment);

        String email = businessRepository.findById(payment.getBusinessId()).map(CafeBusiness::getEmail).orElse(null);
        notificationService.dispatch("PAYMENT_PENDING_APPROVAL", "IN_APP", null, payment.getBusinessId(), payment.getBranchId(),
                email, "Payment Pending Super Admin Approval - " + payment.getPaymentRef(),
                "Payment " + payment.getPaymentRef() + " of INR " + payment.getTotalAmount() + " received and awaiting Super Admin approval.",
                Map.of("paymentRef", payment.getPaymentRef(), "amount", payment.getTotalAmount().toPlainString()));

        auditLogService.record("PAYMENT", "PAYMENT_PENDING_APPROVAL", "PLATFORM_PAYMENT", String.valueOf(payment.getId()),
                payment.getBusinessId(), payment.getBranchId(), "CAFE", "PENDING", "PENDING", "SUCCESS");
        publishPaymentAndSubSync(payment.getBusinessId(), payment.getBranchId(), "CREATE",
                "Payment " + payment.getPaymentRef() + " submitted for Super Admin approval");
    }

    private void settleVerifiedPayment(PlatformPayment payment, String gatewayPaymentId, String signature) {
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        payment.setGatewayPaymentId(gatewayPaymentId);
        payment.setGatewaySignature(signature);
        payment.setStatus("SUCCESS");
        payment.setPaidAtUtc(nowUtc);
        payment = paymentRepository.save(payment);
        final Long payProductId = payment.getProductId();
        final Long payBranchId = payment.getBranchId();

        SubscriptionPlan plan = planRepository.findById(payment.getPlanId())
                .orElseThrow(() -> new ResourceNotFoundException("Plan not found"));

        // Activate or renew single business subscription (and consolidate any legacy branch rows)
        List<Subscription> bizSubs = subscriptionRepository.findByBusinessIdOrderByCreatedAtDesc(payment.getBusinessId()).stream()
                .filter(s -> Objects.equals(s.getProductId(), payProductId))
                .filter(s -> Set.of("TRIAL", "ACTIVE", "PENDING", "EXPIRED").contains(s.getStatus() != null ? s.getStatus().toUpperCase() : ""))
                .toList();
        Subscription existingSub = bizSubs.stream()
                .filter(s -> Objects.equals(s.getBranchId(), payBranchId))
                .findFirst()
                .orElse(bizSubs.isEmpty() ? null : bizSubs.get(0));
        for (Subscription extra : bizSubs) {
            if (existingSub == null || !Objects.equals(extra.getId(), existingSub.getId())) {
                String extraOldStatus = extra.getStatus();
                extra.setStatus("CANCELLED");
                extra.setActive(false);
                subscriptionRepository.save(extra);
                historyRepository.save(SubscriptionHistory.builder()
                        .subscriptionId(extra.getId())
                        .businessId(extra.getBusinessId())
                        .branchId(extra.getBranchId())
                        .action("REPLACED")
                        .oldPlanId(extra.getPlanId())
                        .newPlanId(plan.getId())
                        .oldStatus(extraOldStatus)
                        .newStatus("CANCELLED")
                        .notes("Consolidated into business subscription on verified payment " + payment.getPaymentRef())
                        .build());
            }
        }
        Subscription sub;
        if (existingSub != null) {
            sub = existingSub;
            String oldStatus = sub.getStatus();
            Long oldPlanId = sub.getPlanId();
            LocalDateTime prevExpiry = sub.getExpiresAtUtc();
            boolean hasActiveRemainingDays = Set.of("ACTIVE", "TRIAL").contains(oldStatus != null ? oldStatus.toUpperCase() : "")
                    && prevExpiry != null
                    && prevExpiry.isAfter(nowUtc)
                    && !"LIFETIME".equalsIgnoreCase(sub.getPlanType());
            LocalDateTime base = hasActiveRemainingDays ? prevExpiry : nowUtc;
            sub.setPlanId(plan.getId());
            sub.setPlanType(plan.getPlanType());
            sub.setStatus("ACTIVE");
            sub.setActive(true);
            if (!hasActiveRemainingDays) {
                sub.setStartsAtUtc(nowUtc);
            }
            sub.setLastPaymentId(payment.getId());
            sub.setExpiresAtUtc(subscriptionService.computeExpiry(plan, base));
            sub.setNotes(hasActiveRemainingDays
                    ? "Upgraded to " + plan.getName() + ". Current plan validity through " + prevExpiry.toLocalDate()
                      + " is preserved, and your upgraded plan will continue automatically once the previous plan expires."
                    : "Activated " + plan.getName() + " via verified payment " + payment.getPaymentRef());
            sub = subscriptionRepository.save(sub);

            historyRepository.save(SubscriptionHistory.builder()
                    .subscriptionId(sub.getId())
                    .businessId(sub.getBusinessId())
                    .branchId(sub.getBranchId())
                    .action("ACTIVATED")
                    .oldPlanId(oldPlanId)
                    .newPlanId(plan.getId())
                    .oldStatus(oldStatus)
                    .newStatus("ACTIVE")
                    .notes(hasActiveRemainingDays
                            ? "Activated " + payment.getPaymentRef() + " (continues after " + prevExpiry.toLocalDate() + ")"
                            : "Activated via verified payment " + payment.getPaymentRef())
                    .build());
        } else {
            sub = subscriptionRepository.save(Subscription.builder()
                    .businessId(payment.getBusinessId())
                    .branchId(payment.getBranchId())
                    .productId(payment.getProductId())
                    .planId(plan.getId())
                    .planType(plan.getPlanType())
                    .status("ACTIVE")
                    .startsAtUtc(nowUtc)
                    .expiresAtUtc(subscriptionService.computeExpiry(plan, nowUtc))
                    .trialUsed(false)
                    .lastPaymentId(payment.getId())
                    .active(true)
                    .build());

            historyRepository.save(SubscriptionHistory.builder()
                    .subscriptionId(sub.getId())
                    .businessId(sub.getBusinessId())
                    .branchId(sub.getBranchId())
                    .action("ACTIVATED")
                    .newPlanId(plan.getId())
                    .newStatus("ACTIVE")
                    .notes("Activated via verified payment " + payment.getPaymentRef())
                    .build());
        }

        payment.setSubscriptionId(sub.getId());
        paymentRepository.save(payment);

        PlatformInvoice inv = invoiceService.ensureInvoiceForPayment(payment);
        String email = businessRepository.findById(payment.getBusinessId()).map(CafeBusiness::getEmail).orElse(null);

        notificationService.dispatch("PAYMENT_SUCCESS", "EMAIL", null, payment.getBusinessId(), payment.getBranchId(),
                email, "Payment Successful - Invoice " + inv.getInvoiceNumber(),
                "Your payment " + payment.getPaymentRef() + " of INR " + payment.getTotalAmount() + " succeeded. Invoice: " + inv.getInvoiceNumber(),
                Map.of("paymentRef", payment.getPaymentRef(), "amount", payment.getTotalAmount().toPlainString(), "invoiceNumber", inv.getInvoiceNumber()));

        auditLogService.record("PAYMENT", "PAYMENT_VERIFIED", "PLATFORM_PAYMENT", String.valueOf(payment.getId()),
                payment.getBusinessId(), payment.getBranchId(), "CAFE", "PENDING", "SUCCESS:" + inv.getInvoiceNumber(), "SUCCESS");
        publishPaymentAndSubSync(payment.getBusinessId(), payment.getBranchId(), "UPDATE",
                "Payment " + payment.getPaymentRef() + " approved and subscription activated");
    }

    @Transactional
    public PlatformPaymentDto.PaymentDetail processRefund(Long paymentId, PlatformPaymentDto.RefundRequest req) {
        PlatformPayment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));
        if (!Set.of("SUCCESS", "PARTIALLY_REFUNDED").contains(payment.getStatus())) {
            throw new IllegalStateException("Only succeeded payments can be refunded.");
        }
        BigDecimal remainingRefundable = payment.getTotalAmount().subtract(payment.getRefundedAmount());
        if (req.getAmount().compareTo(BigDecimal.ZERO) <= 0 || req.getAmount().compareTo(remainingRefundable) > 0) {
            throw new IllegalArgumentException("Refund amount must be between 0.01 and " + remainingRefundable);
        }

        String gatewayRefundId = null;
        if ("RAZORPAY".equalsIgnoreCase(payment.getGateway()) && payment.getGatewayPaymentId() != null) {
            gatewayRefundId = razorpayClientService.createRefund(payment.getGatewayPaymentId(), req.getAmount(), req.getReason());
        }

        CafeUserPrincipal actor = SecurityUtils.getCurrentUser();
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        String refundRef = "REF-" + System.currentTimeMillis();
        refundRepository.save(Refund.builder()
                .refundRef(refundRef)
                .paymentId(payment.getId())
                .businessId(payment.getBusinessId())
                .branchId(payment.getBranchId())
                .gatewayRefundId(gatewayRefundId)
                .amount(req.getAmount().setScale(2, RoundingMode.HALF_UP))
                .reason(req.getReason())
                .status("SUCCESS")
                .processedBy(actor != null ? actor.getId() : null)
                .processedAtUtc(nowUtc)
                .build());

        BigDecimal newRefunded = payment.getRefundedAmount().add(req.getAmount()).setScale(2, RoundingMode.HALF_UP);
        payment.setRefundedAmount(newRefunded);
        payment.setStatus(newRefunded.compareTo(payment.getTotalAmount()) >= 0 ? "REFUNDED" : "PARTIALLY_REFUNDED");
        paymentRepository.save(payment);

        auditLogService.record("PAYMENT", "REFUND_PROCESSED", "PLATFORM_PAYMENT", String.valueOf(paymentId),
                payment.getBusinessId(), payment.getBranchId(), "CAFE", null, refundRef + ":" + req.getAmount(), "SUCCESS");
        publishPaymentAndSubSync(payment.getBusinessId(), payment.getBranchId(), "UPDATE",
                "Refund " + refundRef + " processed for payment " + payment.getPaymentRef());

        return getPaymentDetail(paymentId);
    }

    @Transactional
    public PlatformPaymentDto.PaymentDetail rejectPayment(Long paymentId, String reason) {
        PlatformPayment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));
        if (!"PENDING".equalsIgnoreCase(payment.getStatus())) {
            throw new IllegalStateException("Only PENDING payments can be rejected (current status: " + payment.getStatus() + ").");
        }
        String effectiveReason = (reason != null && !reason.isBlank()) ? reason.trim() : "Rejected by Super Admin";
        boolean refunded = refundCapturedPaymentInternal(payment, effectiveReason);
        if (!refunded) {
            payment.setStatus("FAILED");
            payment.setFailureReason(effectiveReason);
            payment = paymentRepository.save(payment);
        }

        Subscription sub = null;
        if (payment.getSubscriptionId() != null) {
            sub = subscriptionRepository.findById(payment.getSubscriptionId()).orElse(null);
        }
        if (sub == null) {
            List<Subscription> bizSubs = PlatformSubscriptionService.selectCustomerSubscriptions(
                    subscriptionRepository.findByBusinessIdOrderByCreatedAtDesc(payment.getBusinessId()));
            sub = bizSubs.isEmpty() ? null : bizSubs.get(0);
        }
        if (sub != null) {
            String oldStatus = sub.getStatus();
            if ("PENDING".equalsIgnoreCase(oldStatus)) {
                sub.setStatus("CANCELLED");
                sub.setActive(false);
            }
            sub.setNotes("Payment " + payment.getPaymentRef() + " rejected" + (refunded ? " & refunded" : "") + ": " + effectiveReason);
            sub = subscriptionRepository.save(sub);
            historyRepository.save(SubscriptionHistory.builder()
                    .subscriptionId(sub.getId())
                    .businessId(sub.getBusinessId())
                    .branchId(sub.getBranchId())
                    .action(refunded ? "PAYMENT_REJECTED_REFUNDED" : "PAYMENT_REJECTED")
                    .oldPlanId(sub.getPlanId())
                    .newPlanId(sub.getPlanId())
                    .oldStatus(oldStatus)
                    .newStatus(sub.getStatus())
                    .notes(effectiveReason)
                    .build());
        }

        String email = businessRepository.findById(payment.getBusinessId()).map(CafeBusiness::getEmail).orElse(null);
        notificationService.dispatch("PAYMENT_REJECTED", "IN_APP", null, payment.getBusinessId(), payment.getBranchId(),
                email, "Subscription Payment Rejected" + (refunded ? " & Refunded" : ""),
                "Payment " + payment.getPaymentRef() + " was rejected"
                        + (refunded ? " and INR " + payment.getTotalAmount() + " has been refunded." : ": " + effectiveReason),
                Map.of("paymentRef", payment.getPaymentRef(), "refunded", String.valueOf(refunded)));

        auditLogService.record("PAYMENT", refunded ? "PAYMENT_REJECTED_REFUNDED" : "PAYMENT_REJECTED",
                "PLATFORM_PAYMENT", String.valueOf(payment.getId()),
                payment.getBusinessId(), payment.getBranchId(), "CAFE", "PENDING", payment.getStatus(), "SUCCESS");
        publishPaymentAndSubSync(payment.getBusinessId(), payment.getBranchId(), "UPDATE",
                "Payment " + payment.getPaymentRef() + (refunded ? " rejected and refunded" : " rejected"));

        return getPaymentDetail(payment.getId());
    }

    @Transactional
    public PlatformSubscriptionDto.SubscriptionSummary cancelSubscriptionWithRefund(Long subscriptionId, String reason) {
        Subscription sub = subscriptionRepository.findById(subscriptionId)
                .orElseThrow(() -> new ResourceNotFoundException("Subscription not found"));
        String effectiveReason = (reason != null && !reason.isBlank()) ? reason.trim() : "Cancelled & refunded by Super Admin";

        subscriptionService.transitionStatus(subscriptionId, "CANCELLED", effectiveReason);

        List<PlatformPayment> candidates = new ArrayList<>();
        if (sub.getLastPaymentId() != null) {
            paymentRepository.findById(sub.getLastPaymentId()).ifPresent(candidates::add);
        }
        paymentRepository.findBySubscriptionIdOrderByIdDesc(subscriptionId).forEach(p -> {
            if (candidates.stream().noneMatch(c -> Objects.equals(c.getId(), p.getId()))) {
                candidates.add(p);
            }
        });

        for (PlatformPayment p : candidates) {
            String st = p.getStatus() != null ? p.getStatus().toUpperCase() : "";
            boolean eligiblePaid = Set.of("SUCCESS", "PARTIALLY_REFUNDED").contains(st)
                    || ("PENDING".equals(st) && "RAZORPAY".equalsIgnoreCase(p.getGateway())
                        && p.getGatewayPaymentId() != null && !p.getGatewayPaymentId().isBlank());
            if (!eligiblePaid) continue;
            refundCapturedPaymentInternal(p, effectiveReason);
        }

        return subscriptionService.getSubscriptionDetail(subscriptionId).getSubscription();
    }

    private boolean refundCapturedPaymentInternal(PlatformPayment payment, String reason) {
        BigDecimal total = payment.getTotalAmount() != null ? payment.getTotalAmount() : BigDecimal.ZERO;
        BigDecimal alreadyRefunded = payment.getRefundedAmount() != null ? payment.getRefundedAmount() : BigDecimal.ZERO;
        BigDecimal refundable = total.subtract(alreadyRefunded).setScale(2, RoundingMode.HALF_UP);
        if (refundable.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        boolean isRazorpayCaptured = "RAZORPAY".equalsIgnoreCase(payment.getGateway())
                && payment.getGatewayPaymentId() != null && !payment.getGatewayPaymentId().isBlank();
        boolean isSettledManual = "SUCCESS".equalsIgnoreCase(payment.getStatus())
                || "PARTIALLY_REFUNDED".equalsIgnoreCase(payment.getStatus());
        if (!isRazorpayCaptured && !isSettledManual) {
            return false;
        }

        String gatewayRefundId = null;
        if (isRazorpayCaptured) {
            gatewayRefundId = razorpayClientService.createRefund(payment.getGatewayPaymentId(), refundable, reason);
        }

        CafeUserPrincipal actor = SecurityUtils.getCurrentUser();
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        String refundRef = "REF-" + System.currentTimeMillis();
        refundRepository.save(Refund.builder()
                .refundRef(refundRef)
                .paymentId(payment.getId())
                .businessId(payment.getBusinessId())
                .branchId(payment.getBranchId())
                .gatewayRefundId(gatewayRefundId)
                .amount(refundable)
                .reason(reason)
                .status("SUCCESS")
                .processedBy(actor != null ? actor.getId() : null)
                .processedAtUtc(nowUtc)
                .build());

        payment.setRefundedAmount(alreadyRefunded.add(refundable).setScale(2, RoundingMode.HALF_UP));
        payment.setStatus("REFUNDED");
        if (isRazorpayCaptured) {
            payment.setRazorpayStatus("refunded");
        }
        payment.setFailureReason(reason);
        paymentRepository.save(payment);

        String email = businessRepository.findById(payment.getBusinessId()).map(CafeBusiness::getEmail).orElse(null);
        notificationService.dispatch("PAYMENT_REFUNDED", "IN_APP", null, payment.getBusinessId(), payment.getBranchId(),
                email, "Subscription Refund Processed - " + refundRef,
                "INR " + refundable + " has been refunded for payment " + payment.getPaymentRef() + " (" + reason + ").",
                Map.of("refundRef", refundRef, "paymentRef", payment.getPaymentRef(), "amount", refundable.toPlainString()));

        auditLogService.record("PAYMENT", "REFUND_PROCESSED", "PLATFORM_PAYMENT", String.valueOf(payment.getId()),
                payment.getBusinessId(), payment.getBranchId(), "CAFE", null, refundRef + ":" + refundable, "SUCCESS");
        publishPaymentAndSubSync(payment.getBusinessId(), payment.getBranchId(), "UPDATE",
                "Refund " + refundRef + " processed for payment " + payment.getPaymentRef());
        return true;
    }

    @Transactional(readOnly = true)
    public Page<PlatformPaymentDto.PaymentSummary> listPayments(Long businessId, Long branchId, String status, String search, int page, int size) {
        List<CafeBusiness> allBusinesses = businessRepository.findAll();
        Map<Long, String> bizNames = allBusinesses.stream()
                .collect(Collectors.toMap(CafeBusiness::getId, CafeBusiness::getBusinessName, (a, b) -> a));
        Map<Long, String> customerNames = PlatformSubscriptionService.resolveCustomerNames(allBusinesses, userRepository.findAll());
        Map<Long, String> branchNames = branchRepository.findAll().stream()
                .collect(Collectors.toMap(CafeBranch::getId, CafeBranch::getBranchName, (a, b) -> a));
        Map<Long, String> prodNames = productRepository.findAll().stream()
                .collect(Collectors.toMap(Product::getId, Product::getName, (a, b) -> a));
        Map<Long, String> planNames = planRepository.findAll().stream()
                .collect(Collectors.toMap(SubscriptionPlan::getId, SubscriptionPlan::getName, (a, b) -> a));
        Map<Long, Long> invoiceByPayId = invoiceRepository.findAll().stream()
                .filter(inv -> inv.getPaymentId() != null)
                .collect(Collectors.toMap(PlatformInvoice::getPaymentId, PlatformInvoice::getId, (a, b) -> a));

        String q = search != null ? search.trim().toLowerCase() : "";
        List<PlatformPayment> filtered = paymentRepository.findAll().stream()
                .filter(p -> businessId == null || businessId.equals(p.getBusinessId()))
                .filter(p -> branchId == null || branchId.equals(p.getBranchId()))
                .filter(p -> status == null || status.isBlank() || "ALL".equalsIgnoreCase(status) || status.equalsIgnoreCase(p.getStatus()))
                .filter(p -> q.isEmpty()
                        || p.getPaymentRef().toLowerCase().contains(q)
                        || (p.getGatewayPaymentId() != null && p.getGatewayPaymentId().toLowerCase().contains(q))
                        || customerNames.getOrDefault(p.getBusinessId(), "").toLowerCase().contains(q)
                        || bizNames.getOrDefault(p.getBusinessId(), "").toLowerCase().contains(q)
                        || branchNames.getOrDefault(p.getBranchId(), "").toLowerCase().contains(q))
                .sorted(Comparator.comparing(PlatformPayment::getId).reversed())
                .toList();

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        int from = Math.min(safePage * safeSize, filtered.size());
        int to = Math.min(from + safeSize, filtered.size());
        return new PageImpl<>(filtered.subList(from, to).stream()
                .map(p -> toSummary(p, bizNames, customerNames, branchNames, prodNames, planNames, invoiceByPayId)).toList(),
                PageRequest.of(safePage, safeSize), filtered.size());
    }

    @Transactional(readOnly = true)
    public PlatformPaymentDto.PaymentDetail getPaymentDetail(Long id) {
        PlatformPayment p = paymentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));
        List<CafeBusiness> allBusinesses = businessRepository.findAll();
        Map<Long, String> bizNames = allBusinesses.stream()
                .collect(Collectors.toMap(CafeBusiness::getId, CafeBusiness::getBusinessName, (a, b) -> a));
        Map<Long, String> customerNames = PlatformSubscriptionService.resolveCustomerNames(allBusinesses, userRepository.findAll());
        Map<Long, String> branchNames = branchRepository.findAll().stream()
                .collect(Collectors.toMap(CafeBranch::getId, CafeBranch::getBranchName, (a, b) -> a));
        Map<Long, String> prodNames = productRepository.findAll().stream()
                .collect(Collectors.toMap(Product::getId, Product::getName, (a, b) -> a));
        Map<Long, String> planNames = planRepository.findAll().stream()
                .collect(Collectors.toMap(SubscriptionPlan::getId, SubscriptionPlan::getName, (a, b) -> a));

        PlatformInvoice inv = invoiceRepository.findByPaymentId(id).orElse(null);
        Map<Long, Long> invoiceByPayId = inv != null ? Map.of(id, inv.getId()) : Collections.emptyMap();
        List<PlatformPaymentDto.RefundItem> refunds = refundRepository.findByPaymentIdOrderByCreatedAtDesc(id).stream()
                .map(r -> PlatformPaymentDto.RefundItem.builder()
                        .id(r.getId())
                        .refundRef(r.getRefundRef())
                        .gatewayRefundId(r.getGatewayRefundId())
                        .amount(r.getAmount())
                        .reason(r.getReason())
                        .status(r.getStatus())
                        .processedAtUtc(r.getProcessedAtUtc())
                        .createdAt(r.getCreatedAt())
                        .build())
                .toList();

        return PlatformPaymentDto.PaymentDetail.builder()
                .payment(toSummary(p, bizNames, customerNames, branchNames, prodNames, planNames, invoiceByPayId))
                .invoice(inv != null ? invoiceService.toDto(inv) : null)
                .refunds(refunds)
                .build();
    }

    private PlatformPaymentDto.PaymentSummary toSummary(
            PlatformPayment p,
            Map<Long, String> bizNames,
            Map<Long, String> customerNames,
            Map<Long, String> branchNames,
            Map<Long, String> prodNames,
            Map<Long, String> planNames,
            Map<Long, Long> invoiceByPayId
    ) {
        String rawSig = p.getGatewaySignature();
        String proofName = rawSig != null && rawSig.startsWith("SCREENSHOT:")
                ? rawSig.substring("SCREENSHOT:".length()).trim()
                : null;
        return PlatformPaymentDto.PaymentSummary.builder()
                .id(p.getId())
                .paymentRef(p.getPaymentRef())
                .businessId(p.getBusinessId())
                .businessName(bizNames.getOrDefault(p.getBusinessId(), "Business #" + p.getBusinessId()))
                .customerName(customerNames.getOrDefault(p.getBusinessId(), bizNames.getOrDefault(p.getBusinessId(), "Customer #" + p.getBusinessId())))
                .branchId(p.getBranchId())
                .branchName(branchNames.getOrDefault(p.getBranchId(), "Branch #" + p.getBranchId()))
                .productId(p.getProductId())
                .productName(prodNames.getOrDefault(p.getProductId(), "Cafe Management"))
                .planId(p.getPlanId())
                .planName(planNames.getOrDefault(p.getPlanId(), "Plan #" + p.getPlanId()))
                .gateway(p.getGateway())
                .gatewayOrderId(p.getGatewayOrderId())
                .gatewayPaymentId(p.getGatewayPaymentId())
                .baseAmount(p.getBaseAmount())
                .discountAmount(p.getDiscountAmount())
                .taxableAmount(p.getTaxableAmount())
                .gstRate(p.getGstRate())
                .cgstAmount(p.getCgstAmount())
                .sgstAmount(p.getSgstAmount())
                .igstAmount(p.getIgstAmount())
                .totalAmount(p.getTotalAmount())
                .refundedAmount(p.getRefundedAmount())
                .currency(p.getCurrency())
                .status(p.getStatus())
                .failureReason(p.getFailureReason())
                .paymentMethod(p.getPaymentMethod())
                .razorpayStatus(p.getRazorpayStatus())
                .isRenewal(p.getIsRenewal())
                .invoiceId(invoiceByPayId.get(p.getId()))
                .screenshotName(proofName)
                .screenshotData(p.getScreenshotData())
                .paidAtUtc(p.getPaidAtUtc())
                .createdAt(p.getCreatedAt())
                .build();
    }

    @Transactional
    public PlatformPaymentDto.PaymentDetail submitManualPayment(PlatformPaymentDto.ManualSubmitRequest req) {
        Long effBizId = SecurityUtils.isPlatformUser() && req.getBusinessId() != null
                ? req.getBusinessId()
                : SecurityUtils.validateAndGetBusinessId(req.getBusinessId());

        CafeBusiness biz = businessRepository.findById(effBizId)
                .orElseThrow(() -> new ResourceNotFoundException("Business not found"));

        // Anchor manual payment to the primary HQ branch of the business (1 customer = 1 subscription)
        CafeBranch branch = branchRepository.findFirstByBusinessIdOrderByIdAsc(effBizId)
                .orElseGet(() -> req.getBranchId() != null
                        ? branchRepository.findByIdAndBusinessId(req.getBranchId(), effBizId)
                                .orElseThrow(() -> new IllegalArgumentException("Branch does not belong to specified business"))
                        : null);
        if (branch == null) {
            throw new ResourceNotFoundException("No branch found for business");
        }

        SubscriptionPlan plan = null;
        if (req.getPlanId() != null) {
            plan = planRepository.findById(req.getPlanId()).orElse(null);
        }
        if (plan == null) {
            int reqMonths = req.getDurationMonths() != null ? req.getDurationMonths() : 12;
            int targetDays = reqMonths * 30;
            List<SubscriptionPlan> activePlans = planRepository.findAll().stream()
                    .filter(p -> Boolean.TRUE.equals(p.getActive()) && !"TRIAL".equalsIgnoreCase(p.getPlanType()))
                    .toList();
            plan = activePlans.stream()
                    .min(Comparator.comparingInt(p -> Math.abs((p.getDurationDays() != null ? p.getDurationDays() : 365) - targetDays)))
                    .orElseGet(() -> planRepository.findAll().stream().findFirst()
                            .orElseThrow(() -> new ResourceNotFoundException("No subscription plan configured")));
        }

        BigDecimal totalAmount = (req.getAmount() != null && req.getAmount().compareTo(BigDecimal.ZERO) > 0)
                ? req.getAmount().setScale(2, RoundingMode.HALF_UP)
                : (plan.getBasePrice() != null ? plan.getBasePrice().setScale(2, RoundingMode.HALF_UP) : new BigDecimal("7999.00"));

        BigDecimal gstRate = plan.getGstRate() != null ? plan.getGstRate() : getDefaultGstRate();
        BigDecimal divisor = BigDecimal.ONE.add(gstRate.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP));
        BigDecimal taxableAmount = totalAmount.divide(divisor, 2, RoundingMode.HALF_UP);
        BigDecimal gstAmount = totalAmount.subtract(taxableAmount).setScale(2, RoundingMode.HALF_UP);

        String platformStateCode = getSetting("gst.platform_state_code", "27");
        String bizGstin = biz.getGstin();
        boolean isInterState = bizGstin != null && bizGstin.length() >= 2 && !bizGstin.substring(0, 2).equals(platformStateCode);

        BigDecimal cgst = isInterState ? BigDecimal.ZERO : gstAmount.divide(new BigDecimal("2"), 2, RoundingMode.HALF_UP);
        BigDecimal sgst = isInterState ? BigDecimal.ZERO : gstAmount.subtract(cgst);
        BigDecimal igst = isInterState ? gstAmount : BigDecimal.ZERO;

        String paymentRef = "UPI-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String utr = req.getUtrNumber().trim();

        PlatformPayment payment = paymentRepository.save(PlatformPayment.builder()
                .paymentRef(paymentRef)
                .businessId(effBizId)
                .branchId(branch.getId())
                .productId(plan.getProductId())
                .planId(plan.getId())
                .gateway("MANUAL_UPI")
                .gatewayOrderId("MANUAL-" + paymentRef)
                .gatewayPaymentId(utr)
                .baseAmount(taxableAmount)
                .discountAmount(BigDecimal.ZERO)
                .taxableAmount(taxableAmount)
                .gstRate(gstRate)
                .cgstAmount(cgst)
                .sgstAmount(sgst)
                .igstAmount(igst)
                .totalAmount(totalAmount)
                .refundedAmount(BigDecimal.ZERO)
                .currency("INR")
                .status("PENDING")
                .screenshotData(req.getScreenshotData())
                .build());

        markPaymentPendingApproval(payment, utr, req.getScreenshotName() != null ? "SCREENSHOT:" + req.getScreenshotName().trim() : "MANUAL_UPI_SUBMITTED");
        return getPaymentDetail(payment.getId());
    }

    @Transactional(readOnly = true)
    public PlatformPaymentDto.MySubscriptionResponse getMySubscription(Long businessId, Long branchId) {
        Long effBizId = SecurityUtils.validateAndGetBusinessId(businessId);
        Long effBranchId = branchId;
        if (effBranchId == null) {
            effBranchId = branchRepository.findByBusinessId(effBizId).stream()
                    .map(CafeBranch::getId)
                    .findFirst()
                    .orElse(null);
        }
        List<Subscription> subs = PlatformSubscriptionService.selectCustomerSubscriptions(
                subscriptionRepository.findByBusinessIdOrderByCreatedAtDesc(effBizId));
        Subscription sub = subs.isEmpty() ? null : subs.get(0);
        if (sub == null) {
            return PlatformPaymentDto.MySubscriptionResponse.builder()
                    .businessId(effBizId)
                    .branchId(effBranchId)
                    .status("NONE")
                    .daysRemaining(0)
                    .active(false)
                    .razorpayEnabled(razorpayClientService.isEnabled())
                    .razorpayMode(razorpayClientService.getMode())
                    .build();
        }
        SubscriptionPlan plan = sub.getPlanId() != null ? planRepository.findById(sub.getPlanId()).orElse(null) : null;
        PlatformPayment latestPayment = sub.getLastPaymentId() != null ? paymentRepository.findById(sub.getLastPaymentId()).orElse(null) : null;
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        long daysLeft = 0;
        if ("LIFETIME".equalsIgnoreCase(sub.getPlanType())) {
            daysLeft = 36500;
        } else if (sub.getExpiresAtUtc() != null && sub.getExpiresAtUtc().isAfter(nowUtc)) {
            daysLeft = java.time.temporal.ChronoUnit.DAYS.between(nowUtc, sub.getExpiresAtUtc());
        }

        return PlatformPaymentDto.MySubscriptionResponse.builder()
                .subscriptionId(sub.getId())
                .businessId(sub.getBusinessId())
                .branchId(sub.getBranchId())
                .planId(sub.getPlanId())
                .planCode(plan != null ? plan.getCode() : null)
                .planName(plan != null ? plan.getName() : sub.getPlanType())
                .planType(sub.getPlanType())
                .status(sub.getStatus())
                .startsAtUtc(sub.getStartsAtUtc())
                .expiresAtUtc(sub.getExpiresAtUtc())
                .daysRemaining(daysLeft)
                .active(Boolean.TRUE.equals(sub.getActive()))
                .notes(sub.getNotes())
                .latestPaymentRef(latestPayment != null ? latestPayment.getPaymentRef() : null)
                .latestPaymentStatus(latestPayment != null ? latestPayment.getStatus() : null)
                .razorpayEnabled(razorpayClientService.isEnabled())
                .razorpayMode(razorpayClientService.getMode())
                .build();
    }

    private void publishPaymentAndSubSync(Long businessId, Long branchId, String action, String message) {
        if (realTimeSyncService == null) {
            return;
        }
        long now = System.currentTimeMillis();
        realTimeSyncService.publishAfterCommit(com.ajalkar.cafe.dto.RealTimeEventDto.builder()
                .eventType("PAYMENT_RECORDED")
                .businessId(businessId)
                .branchId(branchId)
                .entityId(String.valueOf(businessId))
                .action(action)
                .timestamp(now)
                .message(message)
                .build());
        realTimeSyncService.publishAfterCommit(com.ajalkar.cafe.dto.RealTimeEventDto.builder()
                .eventType("SUBSCRIPTION_UPDATED")
                .businessId(businessId)
                .branchId(branchId)
                .entityId(String.valueOf(businessId))
                .action(action)
                .timestamp(now)
                .message(message)
                .build());
    }

    private String getSetting(String key, String fallback) {
        return settingRepository.findBySettingKey(key)
                .map(PlatformSetting::getSettingValue)
                .filter(v -> v != null && !v.isBlank())
                .orElse(fallback);
    }

    private BigDecimal getDefaultGstRate() {
        try {
            return new BigDecimal(getSetting("gst.default_rate", "18.00"));
        } catch (Exception ex) {
            return new BigDecimal("18.00");
        }
    }
}
