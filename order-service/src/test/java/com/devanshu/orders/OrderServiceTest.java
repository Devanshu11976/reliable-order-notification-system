package com.devanshu.orders;

import com.devanshu.orders.dto.CreateOrderRequest;
import com.devanshu.orders.model.Order;
import com.devanshu.orders.model.OutboxEvent;
import com.devanshu.orders.repo.OrderRepository;
import com.devanshu.orders.repo.OutboxRepository;
import com.devanshu.orders.service.IdempotencyConflictException;
import com.devanshu.orders.service.OrderService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.AdditionalAnswers.returnsFirstArg;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class OrderServiceTest {
    private OrderRepository orders;
    private OutboxRepository outbox;
    private OrderService service;
    private final CreateOrderRequest req = new CreateOrderRequest("a@b.com", "Keyboard", 2);

    @BeforeEach
    void setUp() {
        orders = mock(OrderRepository.class);
        outbox = mock(OutboxRepository.class);
        service = new OrderService(orders, outbox, new ObjectMapper());
    }

    @Test
    void newKeyCreatesOrderAndOutboxEvent() {
        when(orders.findByIdempotencyKey("k1")).thenReturn(Optional.empty());
        when(orders.save(any(Order.class))).then(returnsFirstArg());

        Order created = service.create("k1", req);

        ArgumentCaptor<OutboxEvent> captor = ArgumentCaptor.forClass(OutboxEvent.class);
        verify(outbox).save(captor.capture());
        assertFalse(captor.getValue().isSent());
        assertTrue(captor.getValue().getPayload().contains(created.getId().toString()));
        assertEquals(OrderService.hash(req), created.getRequestHash());
    }

    @Test
    void repeatedKeyWithSameBodyReturnsExistingOrderWithoutNewEvent() {
        Order existing = new Order();
        existing.setRequestHash(OrderService.hash(req));
        when(orders.findByIdempotencyKey("k1")).thenReturn(Optional.of(existing));

        assertSame(existing, service.create("k1", req));
        verify(orders, never()).save(any());
        verify(outbox, never()).save(any());
    }

    @Test
    void repeatedKeyWithDifferentBodyIsRejected() {
        Order existing = new Order();
        existing.setRequestHash(OrderService.hash(req));
        when(orders.findByIdempotencyKey("k1")).thenReturn(Optional.of(existing));

        assertThrows(IdempotencyConflictException.class,
                () -> service.create("k1", new CreateOrderRequest("a@b.com", "Mouse", 1)));
        verify(outbox, never()).save(any());
    }
}
