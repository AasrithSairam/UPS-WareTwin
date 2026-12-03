package com.waretwin.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
public class BreakTime {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long workerId;
    public String type;
    public Instant startedAt;
    public Instant endedAt;
    public Boolean sample;
}