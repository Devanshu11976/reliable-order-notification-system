package com.devanshu.orders.service;

import com.devanshu.orders.config.RabbitConfig;
import com.devanshu.orders.model.OutboxEvent;
import com.devanshu.orders.repo.OutboxRepository;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import jakarta.annotation.PostConstruct;
import java.nio.charset.StandardCharsets;

/**
 * Outbox relay. Publishes with publisher confirms (at-least-once); consumers dedupe by eventId.
 * Rows are locked with SKIP LOCKED so several order-service instances can run the relay safely.
 */
@Component
public class OutboxPublisher {
    private static final Logger log = LoggerFactory.getLogger(OutboxPublisher.class);
    private final OutboxRepository outbox;
    private final RabbitTemplate rabbit;

    public OutboxPublisher(OutboxRepository outbox, RabbitTemplate rabbit, MeterRegistry metrics) {
        this.outbox = outbox;
        this.rabbit = rabbit;
        Gauge.builder("outbox.pending", outbox, OutboxRepository::countBySentFalse)
                .description("Events committed but not yet confirmed by the broker")
                .register(metrics);
    }

    @PostConstruct
    void initialized() {
        log.info("[OUTBOX-DEBUG] OutboxPublisher bean initialized beanName=outboxPublisher");
    }

    @Scheduled(fixedDelay = 2000)
    @Transactional
    public void publishPending() {
        log.info("[OUTBOX-DEBUG] PUBLISHER TICK");
        try {
            long pendingCount = outbox.countBySentFalse();
            log.info("[OUTBOX-DEBUG] PENDING COUNT = {}", pendingCount);
            for (OutboxEvent e : outbox.lockNextBatch()) {
                try {
                    log.info("[OUTBOX-DEBUG] PROCESSING EVENT id={} status={}", e.getId(), e.isSent() ? "PUBLISHED" : "PENDING");
                    rabbit.invoke(ops -> {
                        log.info("[OUTBOX-DEBUG] PUBLISHING EVENT id={} exchange={} routingKey={}",
                                e.getId(), RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY);
                        ops.send(RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY,
                                MessageBuilder.withBody(e.getPayload().getBytes(StandardCharsets.UTF_8))
                                        .setContentType("application/json")
                                        .setMessageId(e.getId().toString())
                                        .build());
                        ops.waitForConfirmsOrDie(5000);
                        return null;
                    });
                    log.info("[OUTBOX-DEBUG] RABBITMQ PUBLISH SUCCESS id={}", e.getId());
                    e.setSent(true);
                    outbox.saveAndFlush(e);
                    log.info("[OUTBOX-DEBUG] STATUS UPDATED TO PUBLISHED id={}", e.getId());
                } catch (Exception ex) {
                    log.warn("[OUTBOX-DEBUG] PUBLISH FAILED id={} error={}",
                            e.getId(), ex.getMessage(), ex);
                    // Leave the row pending so it can be retried safely. Do not abort the rest of the batch.
                }
            }
        } catch (Exception ex) {
            log.error("[OUTBOX-DEBUG] PUBLISHER RUN FAILED error={}", ex.getMessage(), ex);
        }
    }
}
