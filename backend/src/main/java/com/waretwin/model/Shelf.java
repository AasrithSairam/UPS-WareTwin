package com.waretwin.model;

import jakarta.persistence.*;

@Entity
public class Shelf {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long floorId;
    public String name;
    public int bays;
}
