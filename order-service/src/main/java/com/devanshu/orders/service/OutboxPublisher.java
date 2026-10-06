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

    @Scheduled(fixedDelay = 2000)
    @Transactional
    public void publishPending() {
        for (OutboxEvent e : outbox.lockNextBatch()) {
            try {
                rabbit.invoke(ops -> {
                    ops.send(RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY,
                            MessageBuilder.withBody(e.getPayload().getBytes(StandardCharsets.UTF_8))
                                    .setContentType("application/json")
                                    .setMessageId(e.getId().toString())
                                    .build());
                    ops.waitForConfirmsOrDie(5000);
                    return null;
                });
                e.setSent(true);
                outbox.save(e);
            } catch (Exception ex) {
                log.warn("Broker unavailable, outbox event {} stays pending: {}", e.getId(), ex.getMessage());
                // Leave the row pending so it can be retried safely. Do not abort the rest of the batch.
            }
        }
    }
}
