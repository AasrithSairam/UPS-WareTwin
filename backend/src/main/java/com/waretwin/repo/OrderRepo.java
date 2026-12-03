package com.waretwin.repo;

import com.waretwin.model.Order;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepo extends JpaRepository<Order, Long> {
    List<Order> findByWarehouseId(Long warehouseId);
}
