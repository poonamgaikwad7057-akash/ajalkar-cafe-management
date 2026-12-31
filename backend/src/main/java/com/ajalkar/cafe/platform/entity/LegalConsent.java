package com.ajalkar.cafe.platform.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "legal_consents")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LegalConsent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "business_id")
    private Long businessId;

    @Column(name = "consent_type", nullable = false, length = 50)
    private String consentType;

    @Column(name = "legal_version", nullable = false, length = 30)
    private String legalVersion;

    @Builder.Default
    @Column(name = "terms_accepted", nullable = false)
    private Boolean termsAccepted = true;

    @Builder.Default
    @Column(name = "privacy_accepted", nullable = false)
    private Boolean privacyAccepted = true;

    @Builder.Default
    @Column(name = "source", nullable = false, length = 30)
    private String source = "WEB";

    @Column(name = "ip_address", length = 80)
    private String ipAddress;

    @Column(name = "user_agent", length = 300)
    private String userAgent;

    @Column(name = "accepted_at_utc", nullable = false, updatable = false)
    private LocalDateTime acceptedAtUtc;

    @PrePersist
    protected void onCreate() {
        if (acceptedAtUtc == null) {
            acceptedAtUtc = LocalDateTime.now(ZoneOffset.UTC);
        }
    }
}
