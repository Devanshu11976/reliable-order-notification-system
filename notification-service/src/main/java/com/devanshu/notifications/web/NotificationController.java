package com.devanshu.notifications.web;

import com.devanshu.notifications.config.RabbitConfig;
import com.devanshu.notifications.model.Notification;
import com.devanshu.notifications.repo.NotificationRepository;
import com.devanshu.notifications.service.NotificationSender;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.QueueInformation;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
    private final NotificationRepository repo;
    private final NotificationSender sender;
    private final AmqpAdmin admin;
    private final RabbitTemplate rabbit;

    public NotificationController(NotificationRepository repo, NotificationSender sender,
                                  AmqpAdmin admin, RabbitTemplate rabbit) {
        this.repo = repo;
        this.sender = sender;
        this.admin = admin;
        this.rabbit = rabbit;
    }

    @GetMapping
    public List<Notification> list() { return repo.findAll(Sort.by(Sort.Direction.DESC, "createdAt")); }

    @GetMapping("/stats")
    public Map<String, Object> stats() {
        return Map.of("sent", repo.count(), "failing", sender.isFailing(), "dlqDepth", depth(RabbitConfig.DLQ),
                "queueDepth", depth(RabbitConfig.QUEUE));
    }

    /** Demo switch: simulate the notification provider going down / recovering. */
    @PostMapping("/chaos")
    public Map<String, Object> chaos(@RequestParam boolean fail) {
        sender.setFailing(fail);
        int redriven = 0;
        if (!fail) {
            // Automatically redrive DLQ messages when server/provider is restored
            Message m;
            while ((m = rabbit.receive(RabbitConfig.DLQ)) != null) {
                rabbit.send(RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY, m);
                redriven++;
            }
        }
        return Map.of("failing", fail, "redriven", redriven);
    }

    /** Moves dead-lettered messages back to the main queue. Safe: consumers are idempotent. */
    @PostMapping("/dlq/redrive")
    public Map<String, Integer> redrive() {
        int moved = 0;
        Message m;
        while ((m = rabbit.receive(RabbitConfig.DLQ)) != null) {
            rabbit.send(RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY, m);
            moved++;
        }
        return Map.of("redriven", moved);
    }

    /** List messages in DLQ for inspection without losing them */
    @GetMapping("/dlq")
    public List<Map<String, Object>> listDlq() {
        List<Map<String, Object>> messages = new java.util.ArrayList<>();
        List<Message> received = new java.util.ArrayList<>();
        int depth = depth(RabbitConfig.DLQ);
        Message m;
        int count = 0;
        while (count < depth && count < 50 && (m = rabbit.receive(RabbitConfig.DLQ)) != null) {
            received.add(m);
            Map<String, Object> msg = new java.util.HashMap<>();
            msg.put("messageId", m.getMessageProperties().getMessageId());
            msg.put("timestamp", m.getMessageProperties().getTimestamp());
            msg.put("routingKey", m.getMessageProperties().getReceivedRoutingKey());
            msg.put("payload", new String(m.getBody()));
            msg.put("headers", m.getMessageProperties().getHeaders());
            messages.add(msg);
            count++;
        }
        // Put messages back into DLQ using default exchange and queue name as routing key
        for (Message msg : received) {
            rabbit.send("", RabbitConfig.DLQ, msg);
        }
        return messages;
    }

    private int depth(String queue) {
        QueueInformation info = admin.getQueueInfo(queue);
        return info == null ? 0 : info.getMessageCount();
    }
}
