package com.waretwin.repo;

import com.waretwin.model.DemandSignal;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DemandSignalRepo extends JpaRepository<DemandSignal, Long> {
    List<DemandSignal> findByWarehouseIdOrderByStartDateAsc(Long warehouseId);
}