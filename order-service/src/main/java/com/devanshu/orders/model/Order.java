package com.devanshu.orders.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "orders")
@Getter @Setter @NoArgsConstructor
public class Order {
    @Id private UUID id = UUID.randomUUID();
    private String customerEmail;
    private String item;
    private int quantity;
    private String status = "CREATED";
    @Column(unique = true, nullable = false) private String idempotencyKey;
    @Column(nullable = false) private String requestHash;
    private Instant createdAt = Instant.now();
}
