package com.waretwin.repo;

import com.waretwin.model.Tap;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TapRepo extends JpaRepository<Tap, Long> {
    List<Tap> findByJobIdOrderByIdAsc(Long jobId);
}