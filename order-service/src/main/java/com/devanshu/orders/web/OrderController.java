package com.devanshu.orders.web;

import com.devanshu.orders.dto.CreateOrderRequest;
import com.devanshu.orders.model.Order;
import com.devanshu.orders.model.OutboxEvent;
import com.devanshu.orders.repo.OrderRepository;
import com.devanshu.orders.repo.OutboxRepository;
import com.devanshu.orders.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderService service;
    private final OrderRepository orders;
    private final OutboxRepository outbox;

    public OrderController(OrderService service, OrderRepository orders, OutboxRepository outbox) {
        this.service = service;
        this.orders = orders;
        this.outbox = outbox;
    }

    /** 201 = new order, 200 = replay of an already-used Idempotency-Key (original order returned). */
    @PostMapping
    public ResponseEntity<Order> create(@RequestHeader("Idempotency-Key") String key, @Valid @RequestBody CreateOrderRequest req) {
        boolean replay = orders.findByIdempotencyKey(key).isPresent();
        Order order;
        try {
            order = service.create(key, req);
        } catch (DataIntegrityViolationException race) { // two concurrent requests with the same key
            order = service.findByKey(key);
            replay = true;
        }
        return ResponseEntity.status(replay ? HttpStatus.OK : HttpStatus.CREATED).body(order);
    }

    @GetMapping
    public List<Order> list() { return orders.findAll(Sort.by(Sort.Direction.DESC, "createdAt")); }

    @GetMapping("/stats")
    public Map<String, Long> stats() {
        return Map.of("orders", orders.count(), "pendingOutbox", outbox.countBySentFalse());
    }

    @GetMapping("/outbox")
    public List<OutboxEvent> listOutbox() {
        return outbox.findAllByOrderByCreatedAtDesc();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Order> getById(@PathVariable UUID id) {
        return orders.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}
