package com.ajalkar.cafe.platform.repository;

import com.ajalkar.cafe.platform.entity.AccountDeletionRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AccountDeletionRequestRepository extends JpaRepository<AccountDeletionRequest, Long> {
    Optional<AccountDeletionRequest> findByReferenceCode(String referenceCode);
    List<AccountDeletionRequest> findAllByOrderByRequestedAtUtcDesc();
    List<AccountDeletionRequest> findByBusinessIdOrderByRequestedAtUtcDesc(Long businessId);
}
