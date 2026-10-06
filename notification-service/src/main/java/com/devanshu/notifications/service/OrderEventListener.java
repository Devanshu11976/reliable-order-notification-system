package com.devanshu.notifications.service;

import com.devanshu.notifications.config.RabbitConfig;
import com.devanshu.notifications.model.OrderCreatedEvent;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

import java.io.IOException;

/**
 * Transient failures (provider down, DB blip): retried 3x with exponential backoff (application.yml), then
 * dead-lettered by the broker. Permanent failures (malformed payload) skip retries and go straight to the DLQ.
 */
@Component
public class OrderEventListener {
    private static final Logger log = LoggerFactory.getLogger(OrderEventListener.class);
    private final NotificationHandler handler;
    private final ObjectMapper mapper;
    private final RabbitTemplate rabbit;

    public OrderEventListener(NotificationHandler handler, ObjectMapper mapper, RabbitTemplate rabbit) {
        this.handler = handler;
        this.mapper = mapper;
        this.rabbit = rabbit;
    }

    @RabbitListener(queues = RabbitConfig.QUEUE)
    public void onMessage(Message message) throws IOException {
        OrderCreatedEvent event;
        try {
            event = mapper.readValue(message.getBody(), OrderCreatedEvent.class);
            if (event.eventId() == null || event.orderId() == null) throw new IOException("missing ids");
        } catch (IOException malformed) {
            log.error("Malformed event, dead-lettering without retry: {}", malformed.getMessage());
            rabbit.send(RabbitConfig.DLX, RabbitConfig.DLQ, message);
            return; // ack the original; the copy now lives in the DLQ
        }
        MDC.put("eventId", event.eventId().toString());
        try {
            log.info("[OUTBOX-DEBUG] NOTIFICATION_CONSUMED eventId={} orderId={}",
                    event.eventId(), event.orderId());
            handler.handle(event);
        } finally {
            MDC.remove("eventId");
        }
    }
}
