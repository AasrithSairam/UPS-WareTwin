package com.waretwin.repo;

import com.waretwin.model.SurgePlan;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SurgePlanRepo extends JpaRepository<SurgePlan, Long> {
    List<SurgePlan> findByWarehouseIdOrderByIdDesc(Long warehouseId);
}