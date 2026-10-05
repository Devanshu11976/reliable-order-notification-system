package com.devanshu.notifications;

import com.devanshu.notifications.config.RabbitConfig;
import com.devanshu.notifications.repo.NotificationRepository;
import com.devanshu.notifications.service.NotificationSender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.RabbitMQContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Real Postgres + RabbitMQ (requires Docker). */
@SpringBootTest
@Testcontainers
class NotificationFlowIntegrationTest {
    @Container @ServiceConnection static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");
    @Container @ServiceConnection static RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:3.13-management");

    @Autowired RabbitTemplate rabbitTemplate;
    @Autowired AmqpAdmin admin;
    @Autowired NotificationRepository repo;
    @Autowired NotificationSender sender;

    @AfterEach
    void restoreProvider() { sender.setFailing(false); }

    private void publish(String eventId, String orderId, String json) {
        String body = json != null ? json : """
                {"eventId":"%s","orderId":"%s","customerEmail":"a@b.com","item":"Keyboard","quantity":1}
                """.formatted(eventId, orderId);
        rabbitTemplate.send(RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY,
                MessageBuilder.withBody(body.getBytes(StandardCharsets.UTF_8)).setContentType("application/json").build());
    }

    private int depth(String queue) { return admin.getQueueInfo(queue).getMessageCount(); }

    @Test
    void redeliveredEventIsProcessedOnceAndNothingIsDeadLettered() {
        String id = UUID.randomUUID().toString();
        int dlqBefore = depth(RabbitConfig.DLQ);

        publish(id, UUID.randomUUID().toString(), null);
        publish(id, UUID.randomUUID().toString(), null); // same eventId delivered again

        await().atMost(Duration.ofSeconds(10)).until(() -> repo.existsById(id) && depth(RabbitConfig.QUEUE) == 0);
        assertTrue(depth(RabbitConfig.DLQ) == dlqBefore, "duplicate must be skipped, not fail into the DLQ");
    }

    @Test
    void providerOutageDeadLettersThenRedriveDelivers() {
        String id = UUID.randomUUID().toString();
        int dlqBefore = depth(RabbitConfig.DLQ);
        sender.setFailing(true);

        publish(id, UUID.randomUUID().toString(), null);
        await().atMost(Duration.ofSeconds(20)).until(() -> depth(RabbitConfig.DLQ) > dlqBefore);
        assertFalse(repo.existsById(id));

        sender.setFailing(false);
        Message m;
        while ((m = rabbitTemplate.receive(RabbitConfig.DLQ)) != null) {
            rabbitTemplate.send(RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY, m);
        }
        await().atMost(Duration.ofSeconds(10)).until(() -> repo.existsById(id));
    }

    @Test
    void malformedMessageGoesStraightToDlq() {
        int dlqBefore = depth(RabbitConfig.DLQ);
        publish(null, null, "{not json");
        await().atMost(Duration.ofSeconds(5)).until(() -> depth(RabbitConfig.DLQ) > dlqBefore);
    }
}
