package com.devanshu.orders.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Transactional outbox row: written in the same DB transaction as the order, published to RabbitMQ afterwards. */
@Entity
@Getter @Setter @NoArgsConstructor
public class OutboxEvent {
    @Id private UUID id = UUID.randomUUID();
    @Column(length = 2000, nullable = false) private String payload;
    private boolean sent = false;
    private Instant createdAt = Instant.now();
}
