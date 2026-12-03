package com.waretwin.model;

import jakarta.persistence.*;

@Entity
@Table(name = "app_user")
public class AppUser {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(unique = true)
    public String username;
    @com.fasterxml.jackson.annotation.JsonIgnore
    public String passwordHash;
    public String role;
    public Long workerId;
}