package com.waretwin.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
public class Job {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long boxId;
    public Long truckId;
    public Long workerId;
    public String priority;
    public String status;
    public Instant createdAt;
    public Instant startedAt;
    public Instant finishedAt;
    public Instant dueAt;
    public Integer expectedSeconds;
    public Integer actualSeconds;
    public Integer walkMeters;
    public String predictedBy;
    public Boolean sample;
}