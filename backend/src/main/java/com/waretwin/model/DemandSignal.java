package com.waretwin.model;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
public class DemandSignal {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long warehouseId;
    public String kind;
    public String title;
    public String category;
    public LocalDate startDate;
    public LocalDate endDate;
    public Integer liftLow;
    public Integer liftHigh;
    public String confidence;
    public String note;
    @Column(length = 2000)
    public String reason;
    @Column(length = 700)
    public String evidence;
    @Column(length = 300)
    public String source;
    @Column(length = 800)
    public String sourceUrl;
    @Column(length = 200)
    public String product;
    @Column(length = 20)
    public String origin;
}