package com.devanshu.notifications.model;

import java.util.UUID;

public record OrderCreatedEvent(UUID eventId, UUID orderId, String customerEmail, String item, int quantity) {}
