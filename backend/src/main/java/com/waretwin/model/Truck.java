package com.waretwin.model;

import jakarta.persistence.*;

@Entity
public class Truck {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long warehouseId;
    public String name;
    public String dock;
    public String nfcCode;
    public int capacity;
}
