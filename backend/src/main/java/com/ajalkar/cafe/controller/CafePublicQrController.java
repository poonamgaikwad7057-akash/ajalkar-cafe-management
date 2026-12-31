package com.ajalkar.cafe.controller;

import com.ajalkar.cafe.dto.ApiResponse;
import com.ajalkar.cafe.dto.CafeQrOrderDto;
import com.ajalkar.cafe.dto.PublicQrMenuContextDto;
import com.ajalkar.cafe.dto.PublicQrOrderRequestDto;
import com.ajalkar.cafe.service.CafeQrOrderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/public/qr")
@RequiredArgsConstructor
@Tag(name = "Public Table QR Ordering", description = "Customer self-service menu and order confirmation endpoints")
public class CafePublicQrController {

    private final CafeQrOrderService qrOrderService;

    @Autowired(required = false)
    private com.ajalkar.cafe.platform.security.RateLimitService rateLimitService;

    @GetMapping("/menu-context")
    @Operation(summary = "Load cafe branding, table info, and available menu for a scanned table QR")
    public ResponseEntity<ApiResponse<PublicQrMenuContextDto>> getMenuContext(
            @RequestParam(required = false) Long businessId,
            @RequestParam(required = false) Long branchId,
            @RequestParam(required = false) Long tableId,
            @RequestParam(required = false) String table,
            HttpServletRequest httpRequest
    ) {
        String ip = extractClientIp(httpRequest);
        if (rateLimitService != null && !rateLimitService.allow("qr_menu:" + ip, 60, 60_000L)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many requests. Please try again in a minute.");
        }
        PublicQrMenuContextDto context = qrOrderService.getPublicMenuContext(businessId, branchId, tableId, table);
        return ResponseEntity.ok(ApiResponse.ok("Menu context fetched", context));
    }

    @PostMapping("/orders")
    @Operation(summary = "Submit a customer QR order for staff notification")
    public ResponseEntity<ApiResponse<CafeQrOrderDto>> placeQrOrder(
            @Valid @RequestBody PublicQrOrderRequestDto request,
            HttpServletRequest httpRequest
    ) {
        String ip = extractClientIp(httpRequest);
        String key = "qr_order:" + ip + ":" + (request.getBusinessId() != null ? request.getBusinessId() : 0L);
        if (rateLimitService != null && !rateLimitService.allow(key, 12, 60_000L)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many orders submitted from this device. Please wait a minute.");
        }
        CafeQrOrderDto created = qrOrderService.placePublicQrOrder(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Order sent to cafe staff for confirmation", created));
    }

    private String extractClientIp(HttpServletRequest req) {
        if (req == null) return "unknown";
        String xff = req.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) return xff.split(",")[0].trim();
        return req.getRemoteAddr() != null ? req.getRemoteAddr() : "unknown";
    }
}
