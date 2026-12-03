package com.waretwin.repo;

import com.waretwin.model.AuthToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

public interface AuthTokenRepo extends JpaRepository<AuthToken, String> {
    @Transactional
    void deleteByUserId(Long userId);
}