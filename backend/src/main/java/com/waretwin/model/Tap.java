package com.waretwin.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
public class Tap {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long jobId;
    public Long workerId;
    public String nfcCode;
    public Instant tappedAt;
}