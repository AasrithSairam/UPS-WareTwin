package com.waretwin.repo;

import com.waretwin.model.Job;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JobRepo extends JpaRepository<Job, Long> {
    List<Job> findAllByOrderByIdDesc();
    List<Job> findByStatus(String status);
    Optional<Job> findFirstByBoxIdAndStatusOrderByIdAsc(Long boxId, String status);
    Optional<Job> findFirstByWorkerIdAndStatusAndTruckIdOrderByIdAsc(Long workerId, String status, Long truckId);
    Optional<Job> findFirstByWorkerIdAndStatusOrderByIdAsc(Long workerId, String status);
}