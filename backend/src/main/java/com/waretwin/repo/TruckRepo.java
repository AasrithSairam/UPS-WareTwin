package com.waretwin.repo;

import com.waretwin.model.Truck;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TruckRepo extends JpaRepository<Truck, Long> {
    List<Truck> findByWarehouseId(Long warehouseId);
    java.util.Optional<Truck> findByNfcCode(String nfcCode);
}
