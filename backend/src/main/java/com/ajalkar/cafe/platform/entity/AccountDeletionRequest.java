package com.ajalkar.cafe.platform.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "account_deletion_requests")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AccountDeletionRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reference_code", nullable = false, unique = true, length = 50)
    private String referenceCode;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "business_id")
    private Long businessId;

    @Column(name = "branch_id")
    private Long branchId;

    @Column(name = "requester_identifier", length = 200)
    private String requesterIdentifier;

    @Column(name = "deletion_scope", nullable = false, length = 40)
    private String deletionScope;

    @Column(name = "source", nullable = false, length = 30)
    private String source;

    @Column(name = "status", nullable = false, length = 40)
    private String status;

    @Column(name = "reason", length = 500)
    private String reason;

    @Column(name = "anonymized_summary", length = 1000)
    private String anonymizedSummary;

    @Builder.Default
    @Column(name = "financial_records_preserved", nullable = false)
    private Boolean financialRecordsPreserved = true;

    @Column(name = "requested_at_utc", nullable = false, updatable = false)
    private LocalDateTime requestedAtUtc;

    @Column(name = "processed_at_utc")
    private LocalDateTime processedAtUtc;

    @PrePersist
    protected void onCreate() {
        if (requestedAtUtc == null) {
            requestedAtUtc = LocalDateTime.now(ZoneOffset.UTC);
        }
    }
}
