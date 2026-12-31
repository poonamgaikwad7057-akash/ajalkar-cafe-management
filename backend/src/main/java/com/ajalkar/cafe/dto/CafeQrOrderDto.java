package com.ajalkar.cafe.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CafeQrOrderDto {
    private Long id;
    private String qrOrderRef;
    private Long businessId;
    private Long branchId;
    private String branchName;
    private Long tableId;
    private String tableNumber;
    private String customerName;
    private String customerPhone;
    private String notes;
    private List<QrOrderLineDto> items;
    private BigDecimal subtotal;
    private BigDecimal taxAmount;
    private BigDecimal totalAmount;
    private String status;
    private Long linkedOrderId;
    private String linkedKotId;
    private String linkedKotNumber;
    private LocalDateTime createdAt;
    private LocalDateTime processedAt;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class QrOrderLineDto {
        private Long menuItemId;
        private String itemName;
        private Integer quantity;
        private BigDecimal unitPrice;
        private BigDecimal totalPrice;
        private String variant;
        private String notes;
    }
}
