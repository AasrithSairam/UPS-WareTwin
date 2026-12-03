package com.waretwin.model;

import jakarta.persistence.*;

@Entity
public class Worker {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long warehouseId;
    public String name;
    public int age;
    public String phone;
}
