package com.devanshu.orders;

import com.devanshu.orders.config.RabbitConfig;
import com.devanshu.orders.dto.CreateOrderRequest;
import com.devanshu.orders.repo.OrderRepository;
import com.devanshu.orders.repo.OutboxRepository;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.*;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.RabbitMQContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Duration;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.*;

/** Real Postgres + RabbitMQ (requires Docker). */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class OrderFlowIntegrationTest {
    @Container @ServiceConnection static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");
    @Container @ServiceConnection static RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:3.13-management");

    @Autowired TestRestTemplate http;
    @Autowired RabbitTemplate rabbitTemplate;
    @Autowired OrderRepository orders;
    @Autowired OutboxRepository outbox;

    private ResponseEntity<String> post(String key, CreateOrderRequest body) {
        HttpHeaders h = new HttpHeaders();
        h.set("Idempotency-Key", key);
        return http.exchange("/api/orders", HttpMethod.POST, new HttpEntity<>(body, h), String.class);
    }

    @Test
    void duplicateRequestsCreateOneOrderAndPublishOneEvent() {
        var body = new CreateOrderRequest("a@b.com", "Keyboard", 1);
        assertEquals(HttpStatus.CREATED, post("key-1", body).getStatusCode());
        assertEquals(HttpStatus.OK, post("key-1", body).getStatusCode()); // replay

        String orderId = orders.findByIdempotencyKey("key-1").orElseThrow().getId().toString();
        await().atMost(Duration.ofSeconds(15)).until(() -> outbox.countBySentFalse() == 0);

        long hits = 0;
        Message m;
        while ((m = rabbitTemplate.receive(RabbitConfig.QUEUE, 1500)) != null) {
            if (new String(m.getBody()).contains(orderId)) hits++;
        }
        assertEquals(1, hits, "exactly one event for the order");
    }

    @Test
    void sameKeyWithDifferentBodyIsRejected() {
        assertEquals(HttpStatus.CREATED, post("key-2", new CreateOrderRequest("a@b.com", "Keyboard", 1)).getStatusCode());
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY,
                post("key-2", new CreateOrderRequest("a@b.com", "Mouse", 5)).getStatusCode());
    }
}
