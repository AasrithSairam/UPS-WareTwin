package com.waretwin.model;

import jakarta.persistence.*;

@Entity
public class Box {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long shelfId;
    public int bay;
    public String label;
    public boolean heavy;
    public String nfcCode;
    public String category;
    public String product;
    public String orderRef;
    public Double weightKg;
    public String client;
    public java.time.LocalDate receivedOn;
    public String origin;
    public String inboundTruck;
    public String bookedBy;
    public java.time.LocalDate staysUntil;
}
