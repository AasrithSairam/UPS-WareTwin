package com.waretwin.repo;

import com.waretwin.model.Worker;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkerRepo extends JpaRepository<Worker, Long> {
    List<Worker> findByWarehouseId(Long warehouseId);
}
