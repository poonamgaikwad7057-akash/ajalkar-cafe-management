package com.ajalkar.cafe.platform.service;

import com.ajalkar.cafe.platform.config.PlatformProperties;
import com.ajalkar.cafe.platform.dto.PlatformPaymentDto;
import com.ajalkar.cafe.platform.entity.PaymentGatewayConfig;
import com.ajalkar.cafe.platform.entity.PlatformSetting;
import com.ajalkar.cafe.platform.repository.PaymentGatewayConfigRepository;
import com.ajalkar.cafe.platform.repository.PlatformSettingRepository;
import com.ajalkar.cafe.platform.security.AesEncryptionService;
import com.ajalkar.cafe.security.CafeUserPrincipal;
import com.ajalkar.cafe.security.SecurityUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class RazorpayClientService {

    private static final String GATEWAY_RAZORPAY = "RAZORPAY";
    private static final String MASK = "********";

    private final PlatformSettingRepository settingRepository;
    private final PaymentGatewayConfigRepository gatewayConfigRepository;
    private final PlatformProperties platformProperties;
    private final AesEncryptionService aesEncryptionService;
    private final AuditLogService auditLogService;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    private boolean hasAppPropertiesCreds() {
        PlatformProperties.RazorpayConfig prop = platformProperties.getRazorpay();
        return prop != null
                && prop.getKeyId() != null && !prop.getKeyId().isBlank()
                && prop.getKeySecret() != null && !prop.getKeySecret().isBlank();
    }

    public boolean isEnabled() {
        if (hasAppPropertiesCreds()) {
            return platformProperties.getRazorpay().isEnabled();
        }
        return gatewayConfigRepository.findByGatewayCode(GATEWAY_RAZORPAY)
                .map(cfg -> Boolean.TRUE.equals(cfg.getEnabled()))
                .orElseGet(() -> !"false".equalsIgnoreCase(getSettingPlain("payment.razorpay_enabled")));
    }

    public String getMode() {
        if (hasAppPropertiesCreds()) {
            PlatformProperties.RazorpayConfig prop = platformProperties.getRazorpay();
            if (prop.getKeyId().startsWith("rzp_live_")) return "LIVE";
            if (prop.getKeyId().startsWith("rzp_test_")) return "TEST";
            if (prop.getMode() != null && !prop.getMode().isBlank()) return prop.getMode().trim().toUpperCase();
        }
        return gatewayConfigRepository.findByGatewayCode(GATEWAY_RAZORPAY)
                .map(PaymentGatewayConfig::getMode)
                .filter(m -> m != null && !m.isBlank())
                .orElseGet(() -> {
                    String settingMode = getSettingPlain("payment.razorpay_mode");
                    if (settingMode != null && !settingMode.isBlank()) return settingMode.trim().toUpperCase();
                    String keyId = getKeyId();
                    return (keyId != null && keyId.startsWith("rzp_live_")) ? "LIVE" : "TEST";
                });
    }

    public String getKeyId() {
        if (hasAppPropertiesCreds()) {
            return platformProperties.getRazorpay().getKeyId().trim();
        }
        String cfgVal = gatewayConfigRepository.findByGatewayCode(GATEWAY_RAZORPAY)
                .map(PaymentGatewayConfig::getKeyId)
                .filter(v -> v != null && !v.isBlank())
                .orElse(null);
        if (cfgVal != null) return cfgVal;
        String dbVal = getSettingPlain("payment.razorpay_key_id");
        return (dbVal != null && !dbVal.isBlank()) ? dbVal : platformProperties.getRazorpay().getKeyId();
    }

    public String getKeySecret() {
        if (hasAppPropertiesCreds()) {
            return platformProperties.getRazorpay().getKeySecret().trim();
        }
        String cfgVal = gatewayConfigRepository.findByGatewayCode(GATEWAY_RAZORPAY)
                .map(PaymentGatewayConfig::getKeySecretEnc)
                .filter(v -> v != null && !v.isBlank())
                .map(this::safeDecrypt)
                .orElse(null);
        if (cfgVal != null && !cfgVal.isBlank()) return cfgVal;
        String dbVal = getSettingDecrypted("payment.razorpay_key_secret");
        return (dbVal != null && !dbVal.isBlank()) ? dbVal : platformProperties.getRazorpay().getKeySecret();
    }

    public String getApiBaseUrl() {
        PlatformProperties.RazorpayConfig prop = platformProperties.getRazorpay();
        String url = (prop != null && prop.getApiBaseUrl() != null && !prop.getApiBaseUrl().isBlank())
                ? prop.getApiBaseUrl().trim()
                : "https://api.razorpay.com/v1";
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    public String getWebhookSecret() {
        String propWh = platformProperties.getRazorpay() != null ? platformProperties.getRazorpay().getWebhookSecret() : null;
        if (hasAppPropertiesCreds() && propWh != null && !propWh.isBlank()) {
            return propWh.trim();
        }
        String cfgVal = gatewayConfigRepository.findByGatewayCode(GATEWAY_RAZORPAY)
                .map(PaymentGatewayConfig::getWebhookSecretEnc)
                .filter(v -> v != null && !v.isBlank())
                .map(this::safeDecrypt)
                .orElse(null);
        if (cfgVal != null && !cfgVal.isBlank()) return cfgVal;
        String dbVal = getSettingDecrypted("payment.razorpay_webhook_secret");
        return (dbVal != null && !dbVal.isBlank()) ? dbVal : propWh;
    }

    @Transactional(readOnly = true)
    public PlatformPaymentDto.RazorpayConfigResponse getConfigSummary() {
        boolean fromBackendProps = hasAppPropertiesCreds();
        PaymentGatewayConfig cfg = gatewayConfigRepository.findByGatewayCode(GATEWAY_RAZORPAY).orElse(null);
        String keyId = getKeyId();
        String secret = getKeySecret();
        String whSecret = getWebhookSecret();
        boolean hasSecret = secret != null && !secret.isBlank();
        boolean hasWh = whSecret != null && !whSecret.isBlank();
        String connStatus = fromBackendProps
                ? "CONFIGURED"
                : (cfg != null && cfg.getConnectionStatus() != null
                        ? cfg.getConnectionStatus()
                        : ((keyId != null && !keyId.isBlank() && hasSecret) ? "CONFIGURED" : "NOT_CONFIGURED"));
        return PlatformPaymentDto.RazorpayConfigResponse.builder()
                .enabled(fromBackendProps ? isEnabled() : (cfg != null ? Boolean.TRUE.equals(cfg.getEnabled()) : isEnabled()))
                .mode(fromBackendProps ? getMode() : (cfg != null && cfg.getMode() != null ? cfg.getMode() : getMode()))
                .keyId(keyId != null ? keyId : "")
                .hasKeySecret(hasSecret)
                .hasWebhookSecret(hasWh)
                .connectionStatus(connStatus)
                .lastTestedAtUtc(cfg != null ? cfg.getLastTestedAtUtc() : null)
                .lastError(cfg != null ? cfg.getLastError() : null)
                .updatedAtUtc(cfg != null ? cfg.getUpdatedAtUtc() : null)
                .build();
    }

    @Transactional
    public PlatformPaymentDto.RazorpayConfigResponse saveConfig(PlatformPaymentDto.RazorpayConfigUpdateRequest req) {
        PaymentGatewayConfig cfg = gatewayConfigRepository.findByGatewayCode(GATEWAY_RAZORPAY)
                .orElseGet(() -> PaymentGatewayConfig.builder().gatewayCode(GATEWAY_RAZORPAY).build());

        boolean nextEnabled = req.getEnabled() != null ? req.getEnabled() : Boolean.TRUE.equals(cfg.getEnabled());
        String nextMode = (req.getMode() != null && !req.getMode().isBlank())
                ? req.getMode().trim().toUpperCase()
                : (cfg.getMode() != null ? cfg.getMode() : "TEST");
        if (!"TEST".equals(nextMode) && !"LIVE".equals(nextMode)) {
            throw new IllegalArgumentException("Razorpay mode must be TEST or LIVE.");
        }

        String nextKeyId = req.getKeyId() != null ? req.getKeyId().trim() : cfg.getKeyId();
        if (nextKeyId != null && !nextKeyId.isBlank()) {
            if ("TEST".equals(nextMode) && nextKeyId.startsWith("rzp_live_")) {
                throw new IllegalArgumentException("Test Mode cannot use a Live Key ID (rzp_live_...). Switch to Live Mode or enter a rzp_test_ Key ID.");
            }
            if ("LIVE".equals(nextMode) && nextKeyId.startsWith("rzp_test_")) {
                throw new IllegalArgumentException("Live Mode cannot use a Test Key ID (rzp_test_...). Switch to Test Mode or enter a rzp_live_ Key ID.");
            }
        }

        cfg.setEnabled(nextEnabled);
        cfg.setMode(nextMode);
        cfg.setKeyId(nextKeyId);

        if (Boolean.TRUE.equals(req.getClearKeySecret())) {
            cfg.setKeySecretEnc(null);
        } else if (req.getKeySecret() != null && !req.getKeySecret().isBlank() && !MASK.equals(req.getKeySecret().trim())) {
            cfg.setKeySecretEnc(aesEncryptionService.encrypt(req.getKeySecret().trim()));
        }

        if (Boolean.TRUE.equals(req.getClearWebhookSecret())) {
            cfg.setWebhookSecretEnc(null);
        } else if (req.getWebhookSecret() != null && !req.getWebhookSecret().isBlank() && !MASK.equals(req.getWebhookSecret().trim())) {
            cfg.setWebhookSecretEnc(aesEncryptionService.encrypt(req.getWebhookSecret().trim()));
        }

        boolean hasCreds = cfg.getKeyId() != null && !cfg.getKeyId().isBlank()
                && cfg.getKeySecretEnc() != null && !cfg.getKeySecretEnc().isBlank();
        cfg.setConnectionStatus(hasCreds ? "CONFIGURED" : "NOT_CONFIGURED");
        cfg.setLastError(null);

        CafeUserPrincipal actor = SecurityUtils.getCurrentUser();
        Long actorId = actor != null ? actor.getId() : null;
        cfg.setUpdatedBy(actorId);
        cfg = gatewayConfigRepository.save(cfg);

        // Keep platform_settings synchronized for backward compatibility
        syncPlatformSetting("payment.razorpay_enabled", String.valueOf(nextEnabled), false, false, actorId);
        syncPlatformSetting("payment.razorpay_mode", nextMode, false, false, actorId);
        syncPlatformSetting("payment.razorpay_key_id", nextKeyId != null ? nextKeyId : "", false, false, actorId);
        if (Boolean.TRUE.equals(req.getClearKeySecret())) {
            syncPlatformSetting("payment.razorpay_key_secret", "", true, true, actorId);
        } else if (req.getKeySecret() != null && !req.getKeySecret().isBlank() && !MASK.equals(req.getKeySecret().trim())) {
            syncPlatformSetting("payment.razorpay_key_secret", cfg.getKeySecretEnc(), true, true, actorId);
        }
        if (Boolean.TRUE.equals(req.getClearWebhookSecret())) {
            syncPlatformSetting("payment.razorpay_webhook_secret", "", true, true, actorId);
        } else if (req.getWebhookSecret() != null && !req.getWebhookSecret().isBlank() && !MASK.equals(req.getWebhookSecret().trim())) {
            syncPlatformSetting("payment.razorpay_webhook_secret", cfg.getWebhookSecretEnc(), true, true, actorId);
        }

        auditLogService.record("PAYMENT_GATEWAY", "RAZORPAY_CONFIG_UPDATED", "PAYMENT_GATEWAY_CONFIG",
                String.valueOf(cfg.getId()), null, null, "CAFE", null,
                "enabled=" + nextEnabled + ",mode=" + nextMode, "SUCCESS");
        return getConfigSummary();
    }

    @Transactional
    public PlatformPaymentDto.RazorpayConfigResponse testConnection() {
        PaymentGatewayConfig cfg = gatewayConfigRepository.findByGatewayCode(GATEWAY_RAZORPAY)
                .orElseGet(() -> gatewayConfigRepository.save(PaymentGatewayConfig.builder().gatewayCode(GATEWAY_RAZORPAY).build()));

        String keyId = getKeyId();
        String keySecret = getKeySecret();
        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);

        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            cfg.setConnectionStatus("NOT_CONFIGURED");
            cfg.setLastTestedAtUtc(nowUtc);
            cfg.setLastError("Razorpay Key ID and Key Secret are required.");
            gatewayConfigRepository.save(cfg);
            return getConfigSummary();
        }

        try {
            String auth = Base64.getEncoder().encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(getApiBaseUrl() + "/orders?count=1"))
                    .timeout(Duration.ofSeconds(12))
                    .header("Authorization", "Basic " + auth)
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                cfg.setConnectionStatus("CONNECTED");
                cfg.setLastTestedAtUtc(nowUtc);
                cfg.setLastError(null);
            } else {
                String errMsg = "Razorpay API returned HTTP " + resp.statusCode();
                try {
                    JsonNode errNode = objectMapper.readTree(resp.body()).path("error").path("description");
                    if (!errNode.isMissingNode() && !errNode.asText().isBlank()) {
                        errMsg = errNode.asText();
                    }
                } catch (Exception ignored) {}
                cfg.setConnectionStatus("FAILED");
                cfg.setLastTestedAtUtc(nowUtc);
                cfg.setLastError(truncate(errMsg, 480));
            }
        } catch (Exception ex) {
            cfg.setConnectionStatus("FAILED");
            cfg.setLastTestedAtUtc(nowUtc);
            cfg.setLastError(truncate("Connection error: " + ex.getMessage(), 480));
        }
        gatewayConfigRepository.save(cfg);
        return getConfigSummary();
    }

    public String createOrder(long amountInPaise, String currency, String receiptRef, Map<String, Object> notes) {
        if (!isEnabled()) {
            throw new IllegalStateException("Razorpay payment gateway is currently disabled by Super Admin.");
        }
        String keyId = getKeyId();
        String keySecret = getKeySecret();
        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            throw new IllegalStateException("Razorpay API credentials are not configured on backend (application.yml: app.razorpay.key-id / key-secret).");
        }
        try {
            String body = objectMapper.writeValueAsString(Map.of(
                    "amount", amountInPaise,
                    "currency", currency,
                    "receipt", receiptRef,
                    "notes", notes
            ));
            String auth = Base64.getEncoder().encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(getApiBaseUrl() + "/orders"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Basic " + auth)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("Razorpay order creation failed (" + resp.statusCode() + "): " + resp.body());
            }
            JsonNode json = objectMapper.readTree(resp.body());
            return json.get("id").asText();
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to create Razorpay order: " + ex.getMessage(), ex);
        }
    }

    public PlatformPaymentDto.RazorpayPaymentVerificationResult fetchAndVerifyPayment(
            String razorpayPaymentId,
            String expectedOrderId,
            long expectedAmountPaise
    ) {
        String keyId = getKeyId();
        String keySecret = getKeySecret();
        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            return PlatformPaymentDto.RazorpayPaymentVerificationResult.builder()
                    .verified(false)
                    .error("Razorpay credentials missing")
                    .build();
        }
        try {
            String auth = Base64.getEncoder().encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(getApiBaseUrl() + "/payments/" + razorpayPaymentId))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Basic " + auth)
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return PlatformPaymentDto.RazorpayPaymentVerificationResult.builder()
                        .verified(false)
                        .error("Razorpay payment lookup failed (" + resp.statusCode() + ")")
                        .build();
            }
            JsonNode json = objectMapper.readTree(resp.body());
            String status = json.path("status").asText("");
            String orderId = json.path("order_id").asText("");
            long amount = json.path("amount").asLong(-1);
            String currency = json.path("currency").asText("");
            String method = json.path("method").asText("");

            if (expectedOrderId != null && !expectedOrderId.equals(orderId)) {
                return PlatformPaymentDto.RazorpayPaymentVerificationResult.builder()
                        .verified(false).status(status).orderId(orderId).amountInPaise(amount).currency(currency).method(method)
                        .error("Razorpay order_id mismatch")
                        .build();
            }
            if (amount != expectedAmountPaise || !"INR".equalsIgnoreCase(currency)) {
                return PlatformPaymentDto.RazorpayPaymentVerificationResult.builder()
                        .verified(false).status(status).orderId(orderId).amountInPaise(amount).currency(currency).method(method)
                        .error("Razorpay payment amount or currency mismatch")
                        .build();
            }
            if ("authorized".equalsIgnoreCase(status)) {
                String captureBody = objectMapper.writeValueAsString(Map.of("amount", expectedAmountPaise, "currency", "INR"));
                HttpRequest capReq = HttpRequest.newBuilder()
                        .uri(URI.create(getApiBaseUrl() + "/payments/" + razorpayPaymentId + "/capture"))
                        .timeout(Duration.ofSeconds(15))
                        .header("Authorization", "Basic " + auth)
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(captureBody))
                        .build();
                HttpResponse<String> capResp = httpClient.send(capReq, HttpResponse.BodyHandlers.ofString());
                if (capResp.statusCode() >= 200 && capResp.statusCode() < 300) {
                    status = objectMapper.readTree(capResp.body()).path("status").asText("captured");
                }
            }

            boolean captured = "captured".equalsIgnoreCase(status);
            return PlatformPaymentDto.RazorpayPaymentVerificationResult.builder()
                    .verified(captured)
                    .status(status)
                    .method(method)
                    .orderId(orderId)
                    .amountInPaise(amount)
                    .currency(currency)
                    .error(captured ? null : "Payment status at Razorpay is '" + status + "'")
                    .build();
        } catch (Exception ex) {
            return PlatformPaymentDto.RazorpayPaymentVerificationResult.builder()
                    .verified(false)
                    .error("Failed to verify payment with Razorpay API: " + ex.getMessage())
                    .build();
        }
    }

    public String createRefund(String gatewayPaymentId, BigDecimal amountInRupees, String reason) {
        String keyId = getKeyId();
        String keySecret = getKeySecret();
        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            throw new IllegalStateException("Razorpay API credentials are not configured on backend (application.yml: app.razorpay.key-id / key-secret).");
        }
        try {
            long paise = amountInRupees.multiply(new BigDecimal("100")).longValue();
            String body = objectMapper.writeValueAsString(Map.of(
                    "amount", paise,
                    "notes", Map.of("reason", reason != null ? reason : "Super Admin Refund")
            ));
            String auth = Base64.getEncoder().encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(getApiBaseUrl() + "/payments/" + gatewayPaymentId + "/refund"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Basic " + auth)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("Razorpay refund failed (" + resp.statusCode() + "): " + resp.body());
            }
            JsonNode json = objectMapper.readTree(resp.body());
            return json.get("id").asText();
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to process Razorpay refund: " + ex.getMessage(), ex);
        }
    }

    public boolean verifyPaymentSignature(String orderId, String paymentId, String signature) {
        String secret = getKeySecret();
        if (secret == null || secret.isBlank()) return false;
        String payload = orderId + "|" + paymentId;
        return constantTimeHexEquals(hmacSha256Hex(payload, secret), signature);
    }

    public boolean verifyWebhookSignature(String rawPayload, String headerSignature) {
        String secret = getWebhookSecret();
        if (secret == null || secret.isBlank() || headerSignature == null || headerSignature.isBlank()) {
            return false;
        }
        return constantTimeHexEquals(hmacSha256Hex(rawPayload, secret), headerSignature);
    }

    public String hmacSha256Hex(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] bytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(bytes.length * 2);
            for (byte b : bytes) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("HMAC calculation failed", ex);
        }
    }

    private boolean constantTimeHexEquals(String expected, String actual) {
        if (expected == null || actual == null) return false;
        return MessageDigest.isEqual(
                expected.toLowerCase().getBytes(StandardCharsets.UTF_8),
                actual.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    private void syncPlatformSetting(String key, String value, boolean encrypted, boolean secret, Long actorId) {
        PlatformSetting ps = settingRepository.findBySettingKey(key)
                .orElseGet(() -> PlatformSetting.builder()
                        .section("PAYMENT")
                        .settingKey(key)
                        .isEncrypted(encrypted)
                        .isSecret(secret)
                        .build());
        ps.setSettingValue(value);
        ps.setUpdatedBy(actorId);
        settingRepository.save(ps);
    }

    private String safeDecrypt(String val) {
        try {
            return aesEncryptionService.decrypt(val);
        } catch (Exception ex) {
            return val;
        }
    }

    private String getSettingPlain(String key) {
        return settingRepository.findBySettingKey(key).map(PlatformSetting::getSettingValue).orElse(null);
    }

    private String getSettingDecrypted(String key) {
        return settingRepository.findBySettingKey(key)
                .map(s -> {
                    if (s.getSettingValue() == null || s.getSettingValue().isBlank()) return null;
                    return Boolean.TRUE.equals(s.getIsEncrypted())
                            ? safeDecrypt(s.getSettingValue())
                            : s.getSettingValue();
                }).orElse(null);
    }

    private String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }
}
