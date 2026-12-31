package com.ajalkar.cafe.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "cafe_qr_orders")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CafeQrOrder {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "qr_order_ref", nullable = false, unique = true, length = 40)
    private String qrOrderRef;

    @Column(name = "business_id", nullable = false)
    private Long businessId;

    @Column(name = "branch_id")
    private Long branchId;

    @Column(name = "table_id")
    private Long tableId;

    @Column(name = "table_number", length = 50)
    private String tableNumber;

    @Column(name = "customer_name", length = 150)
    private String customerName;

    @Column(name = "customer_phone", length = 30)
    private String customerPhone;

    @Column(name = "notes", length = 500)
    private String notes;

    @Column(name = "items_json", nullable = false, columnDefinition = "NVARCHAR(MAX)")
    private String itemsJson;

    @Column(nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Column(name = "tax_amount", nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal taxAmount = BigDecimal.ZERO;

    @Column(name = "total_amount", nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal totalAmount = BigDecimal.ZERO;

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String status = "PENDING"; // PENDING, SENT_TO_KOT, CANCELLED

    @Column(name = "linked_order_id")
    private Long linkedOrderId;

    @Column(name = "linked_kot_id", length = 80)
    private String linkedKotId;

    @Column(name = "linked_kot_number", length = 80)
    private String linkedKotNumber;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "processed_at")
    private LocalDateTime processedAt;
}
