package com.ajalkar.cafe.platform.repository;

import com.ajalkar.cafe.platform.entity.LegalConsent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LegalConsentRepository extends JpaRepository<LegalConsent, Long> {
    List<LegalConsent> findByUserIdOrderByAcceptedAtUtcDesc(Long userId);
    List<LegalConsent> findByBusinessIdOrderByAcceptedAtUtcDesc(Long businessId);
}
