package com.waretwin.repo;

import com.waretwin.model.AppUser;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

public interface AppUserRepo extends JpaRepository<AppUser, Long> {
    Optional<AppUser> findByUsername(String username);
    boolean existsByRole(String role);
    @Transactional
    void deleteByWorkerId(Long workerId);
}