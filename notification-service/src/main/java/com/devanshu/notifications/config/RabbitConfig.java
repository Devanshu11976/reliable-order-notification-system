package com.devanshu.notifications.config;

import org.springframework.amqp.core.*;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Same topology is declared by both services so events are never dropped as "unroutable" if one starts first. */
@Configuration
public class RabbitConfig {
    public static final String EXCHANGE = "orders.exchange";
    public static final String ROUTING_KEY = "order.created";
    public static final String QUEUE = "notification.queue";
    public static final String DLX = "orders.dlx";
    public static final String DLQ = "notification.dlq";

    @Bean DirectExchange ordersExchange() { return new DirectExchange(EXCHANGE, true, false); }
    @Bean DirectExchange deadLetterExchange() { return new DirectExchange(DLX, true, false); }

    @Bean Queue notificationQueue() {
        return QueueBuilder.durable(QUEUE).deadLetterExchange(DLX).deadLetterRoutingKey(DLQ).build();
    }
    @Bean Queue deadLetterQueue() { return QueueBuilder.durable(DLQ).build(); }

    @Bean Binding notificationBinding() {
        return BindingBuilder.bind(notificationQueue()).to(ordersExchange()).with(ROUTING_KEY);
    }
    @Bean Binding deadLetterBinding() {
        return BindingBuilder.bind(deadLetterQueue()).to(deadLetterExchange()).with(DLQ);
    }
}
