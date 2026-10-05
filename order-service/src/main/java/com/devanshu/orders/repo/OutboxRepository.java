package com.devanshu.orders.repo;

import com.devanshu.orders.model.OutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface OutboxRepository extends JpaRepository<OutboxEvent, UUID> {

    /** Row-locks the batch; concurrent relay instances skip rows another instance holds. */
    @Query(value = "select * from outbox_event where sent = false order by created_at limit 50 for update skip locked",
            nativeQuery = true)
    List<OutboxEvent> lockNextBatch();

    long countBySentFalse();

    List<OutboxEvent> findAllByOrderByCreatedAtDesc();
}
