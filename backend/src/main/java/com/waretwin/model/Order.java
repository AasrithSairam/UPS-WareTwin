package com.waretwin.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "orders")
public class Order {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long warehouseId;
    public String orderRef;
    public String client;
    public String customer;
    public String city;
    public Integer transitDays;
    public LocalDate deliveryDate;
    public Long truckId;
    public LocalDate dispatchDate;
    public String priority;
    public Instant createdAt;
}
