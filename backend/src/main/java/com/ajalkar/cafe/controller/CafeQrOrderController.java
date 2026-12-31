package com.ajalkar.cafe.controller;

import com.ajalkar.cafe.dto.ApiResponse;
import com.ajalkar.cafe.dto.CafeQrOrderDto;
import com.ajalkar.cafe.dto.SendKotResponseDto;
import com.ajalkar.cafe.service.CafeQrOrderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/cafe/qr-orders")
@RequiredArgsConstructor
@Tag(name = "Cafe QR Orders", description = "Staff endpoints for incoming customer QR orders")
public class CafeQrOrderController {

    private final CafeQrOrderService qrOrderService;

    @GetMapping("/pending")
    @Operation(summary = "Fetch pending customer QR orders awaiting Send to KOT")
    public ResponseEntity<ApiResponse<List<CafeQrOrderDto>>> getPendingOrders(
            @RequestParam(required = false) Long businessId,
            @RequestParam(required = false) Long branchId
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Pending QR orders fetched", qrOrderService.getPendingQrOrders(businessId, branchId)));
    }

    @PostMapping("/{id}/send-to-kot")
    @Operation(summary = "Accept a QR order and send it to Kitchen KOT")
    public ResponseEntity<ApiResponse<SendKotResponseDto>> sendToKot(@PathVariable Long id) {
        SendKotResponseDto res = qrOrderService.sendQrOrderToKot(id);
        return ResponseEntity.ok(ApiResponse.ok("QR order sent to KOT", res));
    }

    @PostMapping("/{id}/reject")
    @Operation(summary = "Dismiss or cancel a pending QR order")
    public ResponseEntity<ApiResponse<CafeQrOrderDto>> rejectOrder(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok("QR order dismissed", qrOrderService.rejectQrOrder(id)));
    }
}
