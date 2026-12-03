package com.waretwin.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
public class Setting {
    @Id
    public String name;
    public double amount;

    public Setting() {}

    public Setting(String name, double amount) {
        this.name = name;
        this.amount = amount;
    }
}
