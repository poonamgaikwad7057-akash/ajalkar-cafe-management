package com.ajalkar.cafe.platform.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "payment_gateway_config")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentGatewayConfig {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Builder.Default
    @Column(name = "gateway_code", nullable = false, unique = true, length = 40)
    private String gatewayCode = "RAZORPAY";

    @Builder.Default
    @Column(nullable = false)
    private Boolean enabled = true;

    @Builder.Default
    @Column(nullable = false, length = 20)
    private String mode = "TEST"; // TEST or LIVE

    @Column(name = "key_id", length = 150)
    private String keyId;

    @Column(name = "key_secret_enc", length = 500)
    private String keySecretEnc;

    @Column(name = "webhook_secret_enc", length = 500)
    private String webhookSecretEnc;

    @Builder.Default
    @Column(name = "connection_status", nullable = false, length = 40)
    private String connectionStatus = "NOT_CONFIGURED";

    @Column(name = "last_tested_at_utc")
    private LocalDateTime lastTestedAtUtc;

    @Column(name = "last_error", length = 500)
    private String lastError;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Column(name = "created_at_utc", nullable = false, updatable = false)
    private LocalDateTime createdAtUtc;

    @Column(name = "updated_at_utc", nullable = false)
    private LocalDateTime updatedAtUtc;

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        if (createdAtUtc == null) createdAtUtc = now;
        updatedAtUtc = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAtUtc = LocalDateTime.now(ZoneOffset.UTC);
    }
}
