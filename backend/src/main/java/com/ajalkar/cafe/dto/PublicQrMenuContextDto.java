package com.ajalkar.cafe.dto;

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
public class PublicQrMenuContextDto {
    private Long businessId;
    private Long branchId;
    private String branchName;
    private String cafeName;
    private String logo;
    private String currency;
    private Boolean gstEnabled;
    private BigDecimal gstRate;
    private Boolean taxInclusivePricing;
    private PublicTableDto selectedTable;
    private List<PublicTableDto> tables;
    private List<CafeMenuItemResponseDto> menuItems;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PublicTableDto {
        private Long id;
        private String tableNumber;
        private Integer seatingCapacity;
        private String section;
        private String status;
    }
}
