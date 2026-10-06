package com.devanshu.orders.service;

import com.devanshu.orders.dto.CreateOrderRequest;
import com.devanshu.orders.dto.OrderCreatedEvent;
import com.devanshu.orders.model.Order;
import com.devanshu.orders.model.OutboxEvent;
import com.devanshu.orders.repo.OrderRepository;
import com.devanshu.orders.repo.OutboxRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

@Service
public class OrderService {
    private static final Logger log = LoggerFactory.getLogger(OrderService.class);
    private final OrderRepository orders;
    private final OutboxRepository outbox;
    private final ObjectMapper mapper;

    public OrderService(OrderRepository orders, OutboxRepository outbox, ObjectMapper mapper) {
        this.orders = orders;
        this.outbox = outbox;
        this.mapper = mapper;
    }

    /**
     * Same key + same body  => the original order is returned, no new outbox event.
     * Same key + other body => IdempotencyConflictException (422).
     */
    @Transactional
    public Order create(String idempotencyKey, CreateOrderRequest req) {
        String hash = hash(req);
        return orders.findByIdempotencyKey(idempotencyKey)
                .map(existing -> {
                    if (!existing.getRequestHash().equals(hash)) throw new IdempotencyConflictException(idempotencyKey);
                    return existing;
                })
                .orElseGet(() -> persist(idempotencyKey, hash, req));
    }

    @Transactional(readOnly = true)
    public Order findByKey(String idempotencyKey) {
        return orders.findByIdempotencyKey(idempotencyKey).orElseThrow();
    }

    public static String hash(CreateOrderRequest r) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256")
                    .digest((r.customerEmail() + "|" + r.item() + "|" + r.quantity()).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private Order persist(String key, String hash, CreateOrderRequest req) {
        Order order = new Order();
        order.setCustomerEmail(req.customerEmail());
        order.setItem(req.item());
        order.setQuantity(req.quantity());
        order.setIdempotencyKey(key);
        order.setRequestHash(hash);
        orders.save(order);

        OutboxEvent event = new OutboxEvent();
        try {
            event.setPayload(mapper.writeValueAsString(new OrderCreatedEvent(
                    event.getId(), order.getId(), order.getCustomerEmail(), order.getItem(), order.getQuantity())));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        outbox.save(event); // same transaction as the order: both commit or neither does
        log.info("[OUTBOX-DEBUG] ORDER_CREATED orderId={} eventId={}", order.getId(), event.getId());
        log.info("[OUTBOX-DEBUG] OUTBOX_CREATED id={} status=PENDING", event.getId());
        return order;
    }
}
