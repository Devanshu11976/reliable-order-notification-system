package com.devanshu.orders.dto;

import java.util.UUID;

/** eventId is the idempotency key consumers dedupe on. */
public record OrderCreatedEvent(UUID eventId, UUID orderId, String customerEmail, String item, int quantity) {}
