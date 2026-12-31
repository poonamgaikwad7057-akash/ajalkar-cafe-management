package com.ajalkar.cafe.repository;

import com.ajalkar.cafe.entity.CafeQrOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CafeQrOrderRepository extends JpaRepository<CafeQrOrder, Long> {
    List<CafeQrOrder> findByBusinessIdAndStatusOrderByCreatedAtDesc(Long businessId, String status);
    List<CafeQrOrder> findByBusinessIdAndBranchIdAndStatusOrderByCreatedAtDesc(Long businessId, Long branchId, String status);
    List<CafeQrOrder> findByBusinessIdOrderByCreatedAtDesc(Long businessId);
}
