package com.devanshu.notifications.service;

import com.devanshu.notifications.model.Notification;
import com.devanshu.notifications.model.OrderCreatedEvent;
import com.devanshu.notifications.repo.NotificationRepository;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationHandler {
    private static final Logger log = LoggerFactory.getLogger(NotificationHandler.class);
    private final NotificationRepository repo;
    private final NotificationSender sender;
    private final Counter sentCounter;

    public NotificationHandler(NotificationRepository repo, NotificationSender sender, MeterRegistry metrics) {
        this.repo = repo;
        this.sender = sender;
        this.sentCounter = metrics.counter("notifications.sent");
    }

    /**
     * Idempotent at two levels: a redelivered event is skipped via the DB, and the provider call carries
     * eventId as its own idempotency key. Failures propagate => retry => DLQ.
     */
    @Transactional
    public void handle(OrderCreatedEvent event) {
        String id = event.eventId().toString();
        if (repo.existsById(id)) return;

        String message = "Order confirmed: %d x %s".formatted(event.quantity(), event.item());
        sender.send(id, event.customerEmail(), message);

        Notification n = new Notification();
        n.setEventId(id);
        n.setOrderId(event.orderId().toString());
        n.setRecipient(event.customerEmail());
        n.setMessage(message);
        repo.save(n);
        sentCounter.increment();
        log.info("[OUTBOX-DEBUG] DELIVERY_SUCCESS eventId={} orderId={}", event.eventId(), event.orderId());
    }
}
