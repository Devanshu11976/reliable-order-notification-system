package com.devanshu.notifications;

import com.devanshu.notifications.model.Notification;
import com.devanshu.notifications.model.OrderCreatedEvent;
import com.devanshu.notifications.repo.NotificationRepository;
import com.devanshu.notifications.service.NotificationHandler;
import com.devanshu.notifications.service.NotificationSender;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class NotificationHandlerTest {
    private NotificationRepository repo;
    private NotificationSender sender;
    private NotificationHandler handler;
    private final OrderCreatedEvent event =
            new OrderCreatedEvent(UUID.randomUUID(), UUID.randomUUID(), "a@b.com", "Keyboard", 2);

    @BeforeEach
    void setUp() {
        repo = mock(NotificationRepository.class);
        sender = mock(NotificationSender.class);
        handler = new NotificationHandler(repo, sender, new SimpleMeterRegistry());
    }

    @Test
    void newEventIsSentWithEventIdAsProviderKeyAndRecorded() {
        when(repo.existsById(event.eventId().toString())).thenReturn(false);
        handler.handle(event);
        verify(sender).send(eq(event.eventId().toString()), eq("a@b.com"), anyString());
        verify(repo).save(any(Notification.class));
    }

    @Test
    void duplicateEventIsSkipped() {
        when(repo.existsById(event.eventId().toString())).thenReturn(true);
        handler.handle(event);
        verifyNoInteractions(sender);
        verify(repo, never()).save(any());
    }

    @Test
    void senderFailurePropagatesSoRetryAndDlqKickIn() {
        when(repo.existsById(anyString())).thenReturn(false);
        doThrow(new IllegalStateException("down")).when(sender).send(anyString(), anyString(), anyString());
        assertThrows(IllegalStateException.class, () -> handler.handle(event));
        verify(repo, never()).save(any());
    }
}
