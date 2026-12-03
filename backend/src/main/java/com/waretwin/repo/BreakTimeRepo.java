package com.waretwin.repo;

import com.waretwin.model.BreakTime;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

public interface BreakTimeRepo extends JpaRepository<BreakTime, Long> {
    Optional<BreakTime> findFirstByWorkerIdAndEndedAtIsNull(Long workerId);
    @Transactional
    void deleteBySample(Boolean sample);
}