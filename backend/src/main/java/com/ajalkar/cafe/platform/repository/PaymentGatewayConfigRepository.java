package com.ajalkar.cafe.platform.repository;

import com.ajalkar.cafe.platform.entity.PaymentGatewayConfig;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PaymentGatewayConfigRepository extends JpaRepository<PaymentGatewayConfig, Long> {
    Optional<PaymentGatewayConfig> findByGatewayCode(String gatewayCode);
}
