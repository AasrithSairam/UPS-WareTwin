package com.waretwin.repo;

import com.waretwin.model.Floor;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FloorRepo extends JpaRepository<Floor, Long> {
    List<Floor> findByWarehouseId(Long warehouseId);
}
