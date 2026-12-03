package com.waretwin.repo;

import com.waretwin.model.Shelf;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShelfRepo extends JpaRepository<Shelf, Long> {
    List<Shelf> findByFloorId(Long floorId);
}
