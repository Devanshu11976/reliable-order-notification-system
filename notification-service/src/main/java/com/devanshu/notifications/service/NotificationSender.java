package com.devanshu.notifications.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Stand-in for an email/SMS provider that honours an idempotency key (as Stripe, SES, Twilio-style APIs do).
 * That closes the crash window between "provider accepted" and "DB commit": a replay with the same key is a no-op.
 * Flip "failing" to simulate a provider outage.
 */
@Component
public class NotificationSender {
    private static final Logger log = LoggerFactory.getLogger(NotificationSender.class);
    private final Set<String> delivered = ConcurrentHashMap.newKeySet();
    private volatile boolean failing = false;

    public void send(String idempotencyKey, String recipient, String message) {
        if (failing) throw new IllegalStateException("Notification provider unavailable");
        if (!delivered.add(idempotencyKey)) {
            log.info("Provider already delivered {}, ignoring replay", idempotencyKey);
            return;
        }
        log.info("Notification sent to {}: {}", recipient, message);
    }

    public boolean isFailing() { return failing; }
    public void setFailing(boolean failing) { this.failing = failing; }
}
