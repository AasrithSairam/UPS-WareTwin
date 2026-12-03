package com.waretwin.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
public class SurgePlan {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long warehouseId;
    public String product;
    public Integer boxes;
    public Instant arrival;
    public Instant shipBy;
    public String optionName;
    public Integer totalCost;
    public Integer lateOrders;
    public String chosenBy;
    public Instant createdAt;
}