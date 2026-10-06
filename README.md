<p align="center">
  <img src="assets/header.svg" alt="Reliable Order & Notification System" width="100%"/>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Java-17-orange?logo=openjdk&logoColor=white"/>
  <img src="https://img.shields.io/badge/Spring_Boot-6DB33F?logo=springboot&logoColor=white"/>
  <img src="https://img.shields.io/badge/RabbitMQ-FF6600?logo=rabbitmq&logoColor=white"/>
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white"/>
  <img src="https://img.shields.io/badge/Flyway-CC0200?logo=flyway&logoColor=white"/>
  <img src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white"/>
  <img src="https://img.shields.io/badge/Render-46E3B7?logo=render&logoColor=white"/>
</p>

An order service and a notification service connected through RabbitMQ. Orders are written together with an outbox event in one database transaction, published reliably, and consumed idempotently.

## Architecture

<p align="center">
  <img src="assets/architecture.svg" alt="Animated architecture flow" width="100%"/>
</p>

> 🟡 order event · 🟢 notification · 🔴 dead-lettered message

| Component | Role |
|---|---|
| Frontend dashboard | Creates orders, shows stats |
| Order Service | Accepts orders, writes order + outbox event atomically |
| Order PostgreSQL | `order_service` schema, Flyway migrations |
| RabbitMQ / CloudAMQP | Broker |
| Notification Service | Consumes events, sends notification, stores record |
| Notification PostgreSQL | Notification records, used for dedupe |
| Provider abstraction | `NotificationSender` for email/notification delivery |

```text
Frontend ─ POST /api/orders ─▶ Order Service
                                 │ TX: save Order + OutboxEvent(sent=false)
                                 ▼
                           Order PostgreSQL
                                 │ scheduled outbox publisher
                                 ▼
              orders.exchange ─ order.created ─▶ notification.queue
                                                       │
                                                       ▼
                                             Notification Service
                                      validate → send → save record
                                                       ▼
                                           Notification PostgreSQL
```

## Features

- **Transactional outbox**: order and outbox event commit together
- **Idempotent order API**: `Idempotency-Key` with SHA-256 request hash
- **Reliable publishing**: scheduled publisher, broker confirms, `FOR UPDATE SKIP LOCKED`
- **At-least-once delivery** with consumer-side dedupe on `eventId`
- **Retries with exponential backoff**, then dead-letter queue
- **Malformed event handling**: routed to DLQ, no endless retries
- **Dashboard stats** endpoints for orders and notifications

## RabbitMQ topology

Declared in both services so startup order doesn't matter.

| Item | Value |
|---|---|
| Exchange | `orders.exchange` (direct) |
| Routing key | `order.created` |
| Queue | `notification.queue` |
| Dead-letter exchange | `orders.dlx` |
| Dead-letter queue | `notification.dlq` |

## API

### Create order

```http
POST /api/orders
Idempotency-Key: order-123
Content-Type: application/json
```

```json
{
  "customerEmail": "customer@example.com",
  "item": "Keyboard",
  "quantity": 1
}
```

| Status | Meaning |
|---|---|
| `201 Created` | New order |
| `200 OK` | Idempotent replay |
| `422 Unprocessable Entity` | Same key, different body |

### Stats

| Endpoint | Response |
|---|---|
| `GET /api/orders/stats` | `{ "orders": 3, "pendingOutbox": 3 }` |
| `GET /api/notifications/stats` | `{ "sent": 0, "failing": false, "dlqDepth": 0, "queueDepth": 0 }` |

`pendingOutbox` = unsent outbox rows. `failing` = simulated provider state. `dlqDepth` / `queueDepth` = messages in `notification.dlq` / `notification.queue`.

Health: `GET /actuator/health`

## How it works

### Idempotency

Request hash is SHA-256 of `customerEmail|item|quantity`, stored with the order.

| Case | Result |
|---|---|
| Same key, same body | Existing order returned. No new order or outbox event |
| Same key, different body | `IdempotencyConflictException` → `422` |

### Transactional outbox

`OrderService.create()` is `@Transactional`: save `Order`, build `OrderCreatedEvent` payload with a new event UUID, save `OutboxEvent` with `sent=false`, commit.

```json
{
  "eventId": "event-uuid",
  "orderId": "order-uuid",
  "customerEmail": "customer@example.com",
  "item": "Keyboard",
  "quantity": 1
}
```

Table `order_service.outbox_event` (`V1__init.sql`): `id`, `payload`, `sent` (boolean), `created_at`. `sent=false` is pending, `sent=true` is published.

In production, Flyway creates tables in `order_service`, and the connection sets the search path so native queries resolve correctly:

```yaml
connection-init-sql: SET search_path TO order_service
```

### Outbox publisher

`OutboxPublisher` runs with `@Scheduled(fixedDelay = 2000)`.

```sql
select *
from outbox_event
where sent = false
order by created_at
limit 50
for update skip locked
```

`SKIP LOCKED` lets multiple publisher instances work without picking the same row.

Each row is sent with body = payload, content type `application/json`, message ID = outbox `id`, to `orders.exchange` / `order.created`:

```java
ops.send(RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY, message);
ops.waitForConfirmsOrDie(5000);   // broker confirm

e.setSent(true);                  // only after confirm
outbox.saveAndFlush(e);
```

If publishing fails, the row stays `sent=false` and is retried on a later tick. If publish succeeds but the DB update fails, the event may be published again, which is why the consumer dedupes.

### Notification consumer

`OrderEventListener` listens on `notification.queue`, deserializes the JSON, validates `eventId` and `orderId`, then calls `NotificationHandler`.

- **Dedupe**: `repo.existsById(eventId)`. If already processed, skip, ack, no new notification or row.
- **New event**: build message `Order confirmed: <quantity> x <item>` → `NotificationSender` → save `Notification` row → increment sent metric → ack.
- **Malformed event**: log, publish to DLX/DLQ, ack original.

### Retries and DLQ

```yaml
retry:
  enabled: true
  max-attempts: 3
  initial-interval: 1000ms
  multiplier: 2
```

```text
attempt 1 ✗ → wait 1s → attempt 2 ✗ → wait 2s → attempt 3 ✗ → reject
notification.queue ─▶ orders.dlx ─▶ notification.dlq
```

## Key files

| File | Purpose |
|---|---|
| `OrderServiceApplication.java` | `@SpringBootApplication`, `@EnableScheduling` |
| `OrderController.java` | `/api/orders`, `/api/orders/stats` |
| `OrderService.java` | Transactional order + outbox creation |
| `OutboxPublisher.java` | Scheduled publisher |
| `OutboxRepository.java` | Pending count, locked batch query |
| `V1__init.sql` | Flyway schema |
| `order-service/application.yml` | Config, prod search path |
| `order-service/Dockerfile` | Build and runtime image |
| `NotificationServiceApplication.java` | Notification service entry point |
| `OrderEventListener.java` | RabbitMQ listener |
| `NotificationHandler.java` | Dedupe and delivery |
| `NotificationController.java` | `/api/notifications/stats` |
| `RabbitConfig.java` | Topology (in both services) |

## Deployment (Render)

`order-service/Dockerfile`:

- **Build**: Maven + Java 17 → copy `pom.xml` → fetch dependencies → copy source → build Spring Boot JAR
- **Runtime**: Eclipse Temurin 17 JRE → `java -jar app.jar`

```text
SPRING_PROFILES_ACTIVE=prod
```

| Group | Variables |
|---|---|
| RabbitMQ | `RABBIT_HOST`, `RABBIT_PORT=5671`, `RABBIT_USER`, `RABBIT_PASSWORD`, `RABBIT_VHOST`, `RABBIT_SSL=true` |
| Database | `DB_URL`, `DB_USER`, `DB_PASSWORD` |
| HTTP port | `SERVER_PORT` → `PORT` → `8081` (order service) |

## Logging

Debug logs are prefixed `[OUTBOX-DEBUG]` and cover the full path:

```text
ORDER_CREATED → OUTBOX_CREATED → PUBLISHER TICK → PENDING COUNT → PROCESSING EVENT
→ PUBLISHING EVENT → RABBITMQ PUBLISH SUCCESS → STATUS UPDATED TO PUBLISHED
→ NOTIFICATION_CONSUMED → DELIVERY_SUCCESS
```

The first step missing from this chain shows where a message got stuck.
