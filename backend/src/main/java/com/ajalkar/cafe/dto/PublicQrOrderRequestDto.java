package com.ajalkar.cafe.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PublicQrOrderRequestDto {
    private Long businessId;
    private Long branchId;
    private Long tableId;
    private String tableNumber;
    private String customerName;
    private String customerPhone;
    private String notes;

    @NotEmpty(message = "Please add at least one item before confirming your order")
    @Valid
    private List<ItemRequest> items;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ItemRequest {
        private Long menuItemId;
        private Integer quantity;
        private BigDecimal unitPrice;
        private String variant;
        private String notes;
    }
}
