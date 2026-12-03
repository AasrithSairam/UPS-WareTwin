package com.waretwin.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
public class AuthToken {
    @Id
    public String token;
    public Long userId;
    public Instant createdAt;
}