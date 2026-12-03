package com.waretwin.repo;

import com.waretwin.model.Box;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoxRepo extends JpaRepository<Box, Long> {
    List<Box> findByShelfId(Long shelfId);
    java.util.Optional<Box> findByNfcCode(String nfcCode);
}
