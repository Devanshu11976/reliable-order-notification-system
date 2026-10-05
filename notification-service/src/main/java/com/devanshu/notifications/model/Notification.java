package com.devanshu.notifications.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** Primary key = eventId, so the database itself guarantees one notification per event. */
@Entity
@Getter @Setter @NoArgsConstructor
public class Notification {
    @Id private String eventId;
    private String orderId;
    private String recipient;
    private String message;
    private String status = "SENT";
    private Instant createdAt = Instant.now();
}
