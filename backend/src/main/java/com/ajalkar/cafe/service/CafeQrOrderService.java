package com.ajalkar.cafe.service;

import com.ajalkar.cafe.dto.*;
import com.ajalkar.cafe.entity.*;
import com.ajalkar.cafe.entity.enums.OrderType;
import com.ajalkar.cafe.exception.ResourceNotFoundException;
import com.ajalkar.cafe.repository.*;
import com.ajalkar.cafe.security.SecurityUtils;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class CafeQrOrderService {

    private final CafeQrOrderRepository qrOrderRepository;
    private final CafeTableRepository tableRepository;
    private final CafeMenuItemRepository menuItemRepository;
    private final CafeSettingRepository settingRepository;
    private final CafeBusinessRepository businessRepository;
    private final CafeBranchRepository branchRepository;
    private final CafeOrderService orderService;
    private final CafeRealTimeSyncService realTimeSyncService;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public PublicQrMenuContextDto getPublicMenuContext(Long businessId, Long branchId, Long tableId, String tableNumber) {
        CafeTable resolvedTable = resolvePublicTable(businessId, branchId, tableId, tableNumber);
        Long effBizId = businessId != null ? businessId : (resolvedTable != null ? resolvedTable.getBusinessId() : null);
        if (effBizId == null) {
            throw new IllegalArgumentException("Invalid QR code: missing business or table reference.");
        }

        CafeBusiness business = businessRepository.findById(effBizId).orElse(null);
        if (business != null && ("SUSPENDED".equalsIgnoreCase(business.getStatus()) || "ARCHIVED".equalsIgnoreCase(business.getStatus()))) {
            throw new IllegalStateException("This cafe is currently not accepting online orders.");
        }

        Long effBranchId = branchId != null ? branchId : (resolvedTable != null ? resolvedTable.getBranchId() : null);
        CafeBranch branch = effBranchId != null ? branchRepository.findById(effBranchId).orElse(null) : null;
        if (branch != null && ("INACTIVE".equalsIgnoreCase(branch.getStatus()) || "SUSPENDED".equalsIgnoreCase(branch.getStatus()))) {
            throw new IllegalStateException("This branch is currently not accepting online orders.");
        }

        CafeSetting setting = settingRepository.findByBusinessId(effBizId).orElse(null);
        String cafeName = (setting != null && setting.getRestaurantName() != null && !setting.getRestaurantName().isBlank())
                ? setting.getRestaurantName().trim()
                : (business != null && business.getBusinessName() != null && !business.getBusinessName().isBlank()
                        ? business.getBusinessName().trim()
                        : "Cafe & Bistro");

        List<CafeTable> allTables = effBranchId != null
                ? tableRepository.findByBusinessIdAndBranchId(effBizId, effBranchId)
                : tableRepository.findByBusinessId(effBizId);
        List<PublicQrMenuContextDto.PublicTableDto> tableDtos = allTables.stream()
                .map(t -> PublicQrMenuContextDto.PublicTableDto.builder()
                        .id(t.getId())
                        .tableNumber(t.getTableNumber())
                        .seatingCapacity(t.getSeatingCapacity())
                        .section(t.getSection())
                        .status(t.getStatus() != null ? t.getStatus().name() : "AVAILABLE")
                        .build())
                .toList();

        PublicQrMenuContextDto.PublicTableDto selectedTableDto = resolvedTable != null
                ? PublicQrMenuContextDto.PublicTableDto.builder()
                        .id(resolvedTable.getId())
                        .tableNumber(resolvedTable.getTableNumber())
                        .seatingCapacity(resolvedTable.getSeatingCapacity())
                        .section(resolvedTable.getSection())
                        .status(resolvedTable.getStatus() != null ? resolvedTable.getStatus().name() : "AVAILABLE")
                        .build()
                : null;

        List<CafeMenuItem> rawMenu = menuItemRepository.findByBusinessId(effBizId);
        List<CafeMenuItemResponseDto> menuDtos = rawMenu.stream()
                .filter(i -> !Boolean.FALSE.equals(i.getAvailable()))
                .filter(i -> effBranchId == null || (i.getBranchId() != null && effBranchId.equals(i.getBranchId())))
                .map(this::toMenuItemDto)
                .toList();

        return PublicQrMenuContextDto.builder()
                .businessId(effBizId)
                .branchId(effBranchId)
                .branchName(branch != null ? branch.getBranchName() : "Main Branch")
                .cafeName(cafeName)
                .logo(setting != null ? setting.getLogo() : null)
                .currency(setting != null && setting.getCurrency() != null ? setting.getCurrency() : "INR (₹)")
                .gstEnabled(setting == null || !Boolean.FALSE.equals(setting.getGstEnabled()))
                .gstRate(setting != null && setting.getGstRate() != null ? setting.getGstRate() : BigDecimal.valueOf(5))
                .taxInclusivePricing(setting != null && Boolean.TRUE.equals(setting.getTaxInclusivePricing()))
                .selectedTable(selectedTableDto)
                .tables(tableDtos)
                .menuItems(menuDtos)
                .build();
    }

    @Transactional
    public CafeQrOrderDto placePublicQrOrder(PublicQrOrderRequestDto request) {
        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Please add at least one menu item before confirming your order.");
        }

        CafeTable table = resolvePublicTable(request.getBusinessId(), request.getBranchId(), request.getTableId(), request.getTableNumber());
        Long effBizId = request.getBusinessId() != null ? request.getBusinessId() : (table != null ? table.getBusinessId() : null);
        if (effBizId == null) {
            throw new IllegalArgumentException("Invalid QR table information.");
        }
        if (table != null && !effBizId.equals(table.getBusinessId())) {
            throw new IllegalArgumentException("Table does not belong to this cafe.");
        }

        Long effBranchId = request.getBranchId() != null
                ? request.getBranchId()
                : (table != null && table.getBranchId() != null ? table.getBranchId() : resolveDefaultBranchId(effBizId));

        String effTableNumber = table != null
                ? table.getTableNumber()
                : (request.getTableNumber() != null && !request.getTableNumber().isBlank() ? request.getTableNumber().trim() : null);
        Long effTableId = table != null ? table.getId() : request.getTableId();

        List<CafeQrOrderDto.QrOrderLineDto> lines = new ArrayList<>();
        BigDecimal subtotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        for (PublicQrOrderRequestDto.ItemRequest itemReq : request.getItems()) {
            if (itemReq.getMenuItemId() == null) {
                throw new IllegalArgumentException("Menu item ID is required.");
            }
            int qty = itemReq.getQuantity() != null && itemReq.getQuantity() > 0 ? itemReq.getQuantity() : 1;
            CafeMenuItem menuItem = menuItemRepository.findByIdAndBusinessId(itemReq.getMenuItemId(), effBizId)
                    .orElseThrow(() -> new IllegalArgumentException("Menu item not found: " + itemReq.getMenuItemId()));
            if (Boolean.FALSE.equals(menuItem.getAvailable())) {
                throw new IllegalArgumentException(menuItem.getItemName() + " is currently out of stock.");
            }

            BigDecimal unitPrice = menuItem.getPrice() != null ? menuItem.getPrice() : BigDecimal.ZERO;
            if (itemReq.getUnitPrice() != null && itemReq.getUnitPrice().compareTo(unitPrice) >= 0) {
                unitPrice = itemReq.getUnitPrice();
            }
            unitPrice = unitPrice.setScale(2, RoundingMode.HALF_UP);
            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);
            subtotal = subtotal.add(lineTotal);

            lines.add(CafeQrOrderDto.QrOrderLineDto.builder()
                    .menuItemId(menuItem.getId())
                    .itemName(menuItem.getItemName())
                    .quantity(qty)
                    .unitPrice(unitPrice)
                    .totalPrice(lineTotal)
                    .variant(itemReq.getVariant())
                    .notes(itemReq.getNotes())
                    .build());
        }

        CafeSetting setting = settingRepository.findByBusinessId(effBizId).orElse(null);
        boolean gstEnabled = setting == null || !Boolean.FALSE.equals(setting.getGstEnabled());
        boolean taxInclusive = setting != null && Boolean.TRUE.equals(setting.getTaxInclusivePricing());
        BigDecimal gstRate = setting != null && setting.getGstRate() != null ? setting.getGstRate() : BigDecimal.valueOf(5);
        BigDecimal taxAmount = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalAmount = subtotal;
        if (gstEnabled && !taxInclusive && gstRate.compareTo(BigDecimal.ZERO) > 0) {
            taxAmount = subtotal.multiply(gstRate).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            totalAmount = subtotal.add(taxAmount).setScale(2, RoundingMode.HALF_UP);
        }

        String itemsJson;
        try {
            itemsJson = objectMapper.writeValueAsString(lines);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize QR order items", e);
        }

        String ref = "QRO-" + (System.currentTimeMillis() % 1000000L) + "-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        CafeQrOrder entity = CafeQrOrder.builder()
                .qrOrderRef(ref)
                .businessId(effBizId)
                .branchId(effBranchId)
                .tableId(effTableId)
                .tableNumber(effTableNumber)
                .customerName(request.getCustomerName() != null && !request.getCustomerName().isBlank()
                        ? request.getCustomerName().trim()
                        : (effTableNumber != null ? "Table " + effTableNumber + " Guest" : "QR Guest"))
                .customerPhone(request.getCustomerPhone() != null ? request.getCustomerPhone().trim() : null)
                .notes(request.getNotes() != null ? request.getNotes().trim() : null)
                .itemsJson(itemsJson)
                .subtotal(subtotal)
                .taxAmount(taxAmount)
                .totalAmount(totalAmount)
                .status("PENDING")
                .build();

        CafeQrOrder saved = qrOrderRepository.save(entity);
        CafeQrOrderDto dto = toDto(saved);

        String branchName = resolveBranchName(effBranchId);
        String msg = "New QR Order " + saved.getQrOrderRef()
                + (effTableNumber != null ? " from Table " + effTableNumber : "")
                + " (" + lines.size() + " item" + (lines.size() == 1 ? "" : "s") + ")";

        if (realTimeSyncService != null) {
            realTimeSyncService.publishAfterCommit(RealTimeEventDto.builder()
                    .eventType("QR_ORDER_RECEIVED")
                    .businessId(effBizId)
                    .branchId(effBranchId)
                    .branchName(branchName)
                    .entityId(String.valueOf(saved.getId()))
                    .action("CREATE")
                    .timestamp(System.currentTimeMillis())
                    .message(msg)
                    .payload(dto)
                    .build());
        }

        return dto;
    }

    @Transactional(readOnly = true)
    public List<CafeQrOrderDto> getPendingQrOrders(Long businessId, Long branchId) {
        Long bId = SecurityUtils.validateAndGetBusinessId(businessId);
        Long effBranchId = SecurityUtils.resolveEffectiveBranchId(branchId);
        List<CafeQrOrder> list = effBranchId != null
                ? qrOrderRepository.findByBusinessIdAndBranchIdAndStatusOrderByCreatedAtDesc(bId, effBranchId, "PENDING")
                : qrOrderRepository.findByBusinessIdAndStatusOrderByCreatedAtDesc(bId, "PENDING");
        return list.stream().map(this::toDto).toList();
    }

    @Transactional
    public SendKotResponseDto sendQrOrderToKot(Long id) {
        CafeQrOrder qrOrder = qrOrderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("QR order not found: " + id));
        SecurityUtils.validateBusinessAndBranchAccess(qrOrder.getBusinessId(), qrOrder.getBranchId());

        if (!"PENDING".equalsIgnoreCase(qrOrder.getStatus())) {
            throw new IllegalStateException("QR order " + qrOrder.getQrOrderRef() + " has already been processed (" + qrOrder.getStatus() + ").");
        }

        List<CafeQrOrderDto.QrOrderLineDto> lines = parseLines(qrOrder.getItemsJson());
        if (lines.isEmpty()) {
            throw new IllegalStateException("QR order has no items.");
        }

        List<SendKotItemDto> kotItems = lines.stream()
                .map(line -> SendKotItemDto.builder()
                        .menuItemId(line.getMenuItemId())
                        .itemName(line.getItemName())
                        .quantity(line.getQuantity())
                        .unitPrice(line.getUnitPrice())
                        .price(line.getUnitPrice())
                        .variant(line.getVariant())
                        .notes(line.getNotes())
                        .build())
                .toList();

        SendKotRequestDto kotReq = SendKotRequestDto.builder()
                .businessId(qrOrder.getBusinessId())
                .branchId(qrOrder.getBranchId())
                .tableId(qrOrder.getTableId())
                .tableNumber(qrOrder.getTableNumber())
                .orderType(qrOrder.getTableId() != null || qrOrder.getTableNumber() != null ? OrderType.DINE_IN : OrderType.TAKEAWAY)
                .items(kotItems)
                .customerName(qrOrder.getCustomerName())
                .customerPhone(qrOrder.getCustomerPhone())
                .notes(qrOrder.getNotes())
                .build();

        SendKotResponseDto kotRes = orderService.sendKOT(kotReq);

        qrOrder.setStatus("SENT_TO_KOT");
        qrOrder.setProcessedAt(LocalDateTime.now());
        if (kotRes.getOrder() != null) {
            qrOrder.setLinkedOrderId(kotRes.getOrder().getId());
        }
        if (kotRes.getKot() != null) {
            qrOrder.setLinkedKotId(kotRes.getKot().getId());
            qrOrder.setLinkedKotNumber(kotRes.getKot().getKotNumber());
        }
        CafeQrOrder saved = qrOrderRepository.save(qrOrder);
        CafeQrOrderDto dto = toDto(saved);

        if (realTimeSyncService != null) {
            realTimeSyncService.publishAfterCommit(RealTimeEventDto.builder()
                    .eventType("QR_ORDER_UPDATED")
                    .businessId(saved.getBusinessId())
                    .branchId(saved.getBranchId())
                    .branchName(resolveBranchName(saved.getBranchId()))
                    .entityId(String.valueOf(saved.getId()))
                    .action("UPDATE")
                    .timestamp(System.currentTimeMillis())
                    .message("QR Order " + saved.getQrOrderRef() + " sent to KOT")
                    .payload(dto)
                    .build());
        }

        return kotRes;
    }

    @Transactional
    public CafeQrOrderDto rejectQrOrder(Long id) {
        CafeQrOrder qrOrder = qrOrderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("QR order not found: " + id));
        SecurityUtils.validateBusinessAndBranchAccess(qrOrder.getBusinessId(), qrOrder.getBranchId());

        if (!"PENDING".equalsIgnoreCase(qrOrder.getStatus())) {
            throw new IllegalStateException("QR order " + qrOrder.getQrOrderRef() + " is already " + qrOrder.getStatus());
        }

        qrOrder.setStatus("CANCELLED");
        qrOrder.setProcessedAt(LocalDateTime.now());
        CafeQrOrder saved = qrOrderRepository.save(qrOrder);
        CafeQrOrderDto dto = toDto(saved);

        if (realTimeSyncService != null) {
            realTimeSyncService.publishAfterCommit(RealTimeEventDto.builder()
                    .eventType("QR_ORDER_UPDATED")
                    .businessId(saved.getBusinessId())
                    .branchId(saved.getBranchId())
                    .branchName(resolveBranchName(saved.getBranchId()))
                    .entityId(String.valueOf(saved.getId()))
                    .action("UPDATE")
                    .timestamp(System.currentTimeMillis())
                    .message("QR Order " + saved.getQrOrderRef() + " dismissed")
                    .payload(dto)
                    .build());
        }
        return dto;
    }

    private CafeTable resolvePublicTable(Long businessId, Long branchId, Long tableId, String tableNumber) {
        if (tableId != null) {
            CafeTable t = tableRepository.findById(tableId).orElse(null);
            if (t != null) {
                if (businessId != null && !businessId.equals(t.getBusinessId())) {
                    throw new IllegalArgumentException("Table does not belong to this cafe.");
                }
                return t;
            }
        }
        if (businessId != null && tableNumber != null && !tableNumber.isBlank()) {
            if (branchId != null) {
                Optional<CafeTable> byBranch = tableRepository.findByBusinessIdAndBranchIdAndTableNumber(businessId, branchId, tableNumber.trim());
                if (byBranch.isPresent()) return byBranch.get();
            }
            return tableRepository.findByTableNumberAndBusinessId(tableNumber.trim(), businessId).orElse(null);
        }
        return null;
    }

    private Long resolveDefaultBranchId(Long businessId) {
        List<CafeBranch> branches = branchRepository.findByBusinessId(businessId);
        return branches.isEmpty() ? 1L : branches.get(0).getId();
    }

    private String resolveBranchName(Long branchId) {
        if (branchId == null) return "Main Branch (HQ)";
        return branchRepository.findById(branchId).map(CafeBranch::getBranchName).orElse("Branch #" + branchId);
    }

    private CafeMenuItemResponseDto toMenuItemDto(CafeMenuItem item) {
        return CafeMenuItemResponseDto.builder()
                .id(item.getId())
                .businessId(item.getBusinessId())
                .branchId(item.getBranchId())
                .categoryName(item.getCategoryName())
                .itemName(item.getItemName())
                .description(item.getDescription())
                .price(item.getPrice())
                .vegetarian(item.getVegetarian())
                .preparationTimeMins(item.getPreparationTimeMins())
                .available(item.getAvailable())
                .image(item.getImage())
                .hsnCode(item.getHsnCode())
                .hsnDescription(item.getHsnDescription())
                .taxRate(item.getTaxRate())
                .taxPreference(item.getTaxPreference())
                .taxInclusive(item.getTaxInclusive())
                .customizations(item.getCustomizations())
                .build();
    }

    private List<CafeQrOrderDto.QrOrderLineDto> parseLines(String json) {
        if (json == null || json.isBlank()) return Collections.emptyList();
        try {
            return objectMapper.readValue(json, new TypeReference<List<CafeQrOrderDto.QrOrderLineDto>>() {});
        } catch (Exception e) {
            log.warn("Failed to parse QR order items_json: {}", e.getMessage());
            return Collections.emptyList();
        }
    }

    private CafeQrOrderDto toDto(CafeQrOrder entity) {
        return CafeQrOrderDto.builder()
                .id(entity.getId())
                .qrOrderRef(entity.getQrOrderRef())
                .businessId(entity.getBusinessId())
                .branchId(entity.getBranchId())
                .branchName(resolveBranchName(entity.getBranchId()))
                .tableId(entity.getTableId())
                .tableNumber(entity.getTableNumber())
                .customerName(entity.getCustomerName())
                .customerPhone(entity.getCustomerPhone())
                .notes(entity.getNotes())
                .items(parseLines(entity.getItemsJson()))
                .subtotal(entity.getSubtotal())
                .taxAmount(entity.getTaxAmount())
                .totalAmount(entity.getTotalAmount())
                .status(entity.getStatus())
                .linkedOrderId(entity.getLinkedOrderId())
                .linkedKotId(entity.getLinkedKotId())
                .linkedKotNumber(entity.getLinkedKotNumber())
                .createdAt(entity.getCreatedAt())
                .processedAt(entity.getProcessedAt())
                .build();
    }
}
