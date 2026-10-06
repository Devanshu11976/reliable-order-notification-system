<p align="center">
  <img src="assets/header.svg" alt="Reliable Order & Notification System" width="100%"/>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Java-17-orange?logo=openjdk&logoColor=white"/>
  <img src="https://img.shields.io/badge/Spring_Boot-6DB33F?logo=springboot&logoColor=white"/>
  <img src="https://img.shields.io/badge/RabbitMQ-FF6600?logo=rabbitmq&logoColor=white"/>
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white"/>
  <img src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white"/>
  <img src="https://img.shields.io/badge/Deployed_on-Render-46E3B7?logo=render&logoColor=white"/>
</p>

<p align="center"><b>Orders never get lost. Notifications never get duplicated.</b></p>

---

## 📑 Contents

[Architecture](#-architecture) · [Startup](#-startup) · [RabbitMQ topology](#-rabbitmq-topology) · [Create order](#-creating-an-order) · [Idempotency](#-idempotency) · [Outbox](#-transactional-outbox) · [Publisher](#-outbox-publisher) · [Consumer](#-notification-consumer) · [DLQ](#-failure--dlq) · [Dashboard API](#-dashboard-api) · [Deployment](#-deployment-render) · [Debugging](#-production-debugging)

---

## 🏗 Architecture

<p align="center">
  <img src="assets/architecture.svg" alt="Animated architecture flow" width="100%"/>
</p>

> 🟡 order event &nbsp; 🟢 notification &nbsp; 🔴 dead-lettered message

| # | Component | Role |
|---|-----------|------|
| 1 | Frontend dashboard | Creates orders, shows live stats |
| 2 | Order Service | Accepts orders, writes order + outbox atomically |
| 3 | Order PostgreSQL | `order_service` schema, Flyway-managed |
| 4 | RabbitMQ / CloudAMQP | Broker, direct exchange |
| 5 | Notification Service | Consumes events, sends notifications |
| 6 | Notification PostgreSQL | Stores delivered notifications (dedupe) |
| 7 | Provider abstraction | `NotificationSender` — swappable email/notification provider |

```text
Frontend ── POST /api/orders ──▶ Order Service
                                   │  BEGIN TX
                                   │   ├─ save Order
                                   │   └─ save OutboxEvent(sent=false)
                                   │  COMMIT
                                   ▼
                             Order PostgreSQL
                                   │  scheduled outbox publisher
                                   ▼
                    RabbitMQ  orders.exchange ─ order.created ─▶ notification.queue
                                                                        │
                                                                        ▼
                                                              Notification Service
                                                          validate → send → save row
                                                                        ▼
                                                            Notification PostgreSQL
```

---

## 🚀 Startup

### Order Service — `OrderServiceApplication.java`

```java
@SpringBootApplication
@EnableScheduling
```

1. Boots Spring, scans `com.devanshu.orders`
2. Wires repositories, services, controllers, config, `OutboxPublisher`
3. Connects to PostgreSQL → runs **Flyway** migrations
4. Connects to RabbitMQ → declares exchanges, queues, bindings
5. Starts HTTP server and the outbox scheduler

Expected log:

```text
[OUTBOX-DEBUG] OutboxPublisher bean initialized beanName=outboxPublisher
```

Missing = publisher bean never initialized.

### Notification Service — `NotificationServiceApplication.java`

Creates REST controllers, repositories, the RabbitMQ listener (`OrderEventListener.java`), `NotificationHandler`, provider abstraction, DB connection, Flyway migrations.

---

## 🐇 RabbitMQ topology

Declared in **both** services (`RabbitConfig.java`) so startup order never causes missing queues.

| Item | Value |
|------|-------|
| Exchange | `orders.exchange` (direct) |
| Routing key | `order.created` |
| Queue | `notification.queue` |
| Dead-letter exchange | `orders.dlx` |
| Dead-letter queue | `notification.dlq` |

```text
orders.exchange ──order.created──▶ notification.queue
                                          │ (failed)
                                          ▼
                                     orders.dlx ──▶ notification.dlq
```

---

## 📝 Creating an order

```http
POST https://reliable-order-service.onrender.com/api/orders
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

`OrderController` reads the key, validates the body, checks key reuse, calls `OrderService.create()`.

| Status | Meaning |
|--------|---------|
| `201 Created` | New order |
| `200 OK` | Idempotent replay |
| `422 Unprocessable Entity` | Same key, different body |

---

## 🔁 Idempotency

SHA-256 hash of `customerEmail | item | quantity`, stored with the order.

```text
customer@example.com|Keyboard|1
```

| Case | Result |
|------|--------|
| Same key + same body | Return existing order. No new order, no new outbox event |
| Same key + different body | `IdempotencyConflictException` → `422` |

---

## 📦 Transactional outbox

`OrderService.create()` is `@Transactional`:

```text
BEGIN
  1. create Order
  2. save Order
  3. create OutboxEvent
  4. generate event UUID
  5. serialize OrderCreatedEvent
  6. save OutboxEvent (sent=false)
COMMIT
```

Order and outbox row commit together — never one without the other.

```json
{
  "eventId": "event-uuid",
  "orderId": "order-uuid",
  "customerEmail": "customer@example.com",
  "item": "Keyboard",
  "quantity": 1
}
```

```text
[OUTBOX-DEBUG] ORDER_CREATED orderId=... eventId=...
[OUTBOX-DEBUG] OUTBOX_CREATED id=... status=PENDING
```

### Schema (`V1__init.sql`)

| Field | Value |
|-------|-------|
| Schema | `order_service` |
| Table | `outbox_event` |
| PK | `id` |
| Payload | `payload` |
| State | `sent` (boolean) |
| Timestamp | `created_at` |

```text
sent = false → pending
sent = true  → published
```

> There is **no** `PENDING`/`PUBLISHED` string column. State is a boolean.

### Production schema resolution

Flyway creates tables in `order_service`. In `application.yml`:

```yaml
connection-init-sql: SET search_path TO order_service
```

So the native publisher query resolves `outbox_event` → `order_service.outbox_event`. Without it, the native query can fail while JPA queries still work.

---

## ⏱ Outbox publisher

`OutboxPublisher.java` — `@Scheduled(fixedDelay = 2000)` (~2s after the previous run finishes).

```text
PUBLISHER TICK
   ▼
count sent=false
   ▼
lock ≤50 rows
   ▼
for each row → publish → wait for confirm → sent=true → flush
```

```sql
select *
from outbox_event
where sent = false
order by created_at
limit 50
for update skip locked
```

**`FOR UPDATE SKIP LOCKED`** → instance A locks event 1, instance B skips it and takes another row.

### Publish

| Part | Value |
|------|-------|
| Body | `OutboxEvent.payload` |
| Content type | `application/json` |
| Message ID | `OutboxEvent.id` |
| Exchange / key | `orders.exchange` / `order.created` |

```java
ops.send(RabbitConfig.EXCHANGE, RabbitConfig.ROUTING_KEY, message);
ops.waitForConfirmsOrDie(5000);   // broker confirm

e.setSent(true);                  // only after confirm
outbox.saveAndFlush(e);
```

Publish fails → row stays `sent=false` → retried next tick.

```text
[OUTBOX-DEBUG] PUBLISHER TICK
[OUTBOX-DEBUG] PENDING COUNT = 3
[OUTBOX-DEBUG] PROCESSING EVENT id=... status=PENDING
[OUTBOX-DEBUG] PUBLISHING EVENT id=... exchange=orders.exchange routingKey=order.created
[OUTBOX-DEBUG] RABBITMQ PUBLISH SUCCESS id=...
[OUTBOX-DEBUG] STATUS UPDATED TO PUBLISHED id=...
```

### Publisher failure cases

<details>
<summary><b>A — Publisher bean doesn't load</b></summary>

Missing `OutboxPublisher bean initialized`. Causes: component scan failure, context failure, wrong package, bean construction failure, service didn't start.
</details>

<details>
<summary><b>B — Scheduler doesn't run</b></summary>

Bean log exists, `PUBLISHER TICK` never appears. Causes: scheduling disabled, context shutting down, scheduler thread unavailable, service restart loop. (`@EnableScheduling` is already present.)
</details>

<details>
<summary><b>C — DB query fails</b></summary>

```text
PUBLISHER TICK → PENDING COUNT = 3 → PUBLISHER RUN FAILED error=...
```

Check: DB connection, `countBySentFalse()`, `lockNextBatch()`, native SQL, schema resolution, transaction handling.
</details>

<details>
<summary><b>D — Publisher sees zero records</b></summary>

`PENDING COUNT = 0`. Causes: wrong database, schema, or credentials; records not in the DB Render uses; dashboard and publisher on different DB configs.
</details>

<details>
<summary><b>E — RabbitMQ publish fails</b></summary>

```text
PROCESSING EVENT → PUBLISHING EVENT → PUBLISH FAILED error=...
```

Row stays `sent=false`, retried next tick.
</details>

<details>
<summary><b>F — Publish OK, DB update fails</b></summary>

```text
RABBITMQ PUBLISH SUCCESS → PUBLISH FAILED error=...
```

At-least-once: broker has the message, DB still says `sent=false`, event may publish again. Consumer dedupes on `eventId`.
</details>

---

## 📬 Notification consumer

`OrderEventListener.java`:

```java
@RabbitListener(queues = RabbitConfig.QUEUE)   // notification.queue
```

```text
message → deserialize JSON → validate eventId + orderId → NotificationHandler
```

```text
[OUTBOX-DEBUG] NOTIFICATION_CONSUMED eventId=... orderId=...
```

### Deduplication — `NotificationHandler.java`

```java
repo.existsById(eventId)
```

Already processed → skip, ack, no notification, no new row. Protects against publisher retry, DB-update failure after publish, consumer redelivery, manual DLQ redrive.

### Delivery

```text
receive → check eventId → build message → NotificationSender → save row → sent metric++ → ack
```

Message: `Order confirmed: <quantity> x <item>`

```text
[OUTBOX-DEBUG] DELIVERY_SUCCESS eventId=... orderId=...
```

---

## ☠️ Failure & DLQ

Provider throws → exception reaches the listener container.

```yaml
retry:
  enabled: true
  max-attempts: 3
  initial-interval: 1000ms
  multiplier: 2
```

```text
Attempt 1 ✗ → wait 1s → Attempt 2 ✗ → wait 2s → Attempt 3 ✗ → reject
notification.queue ─▶ orders.dlx ─▶ notification.dlq
```

### Malformed events

```text
deserialize fails / IDs missing → log → publish to DLX/DLQ → ack original
```

No endless retries on permanently invalid JSON.

---

## 📊 Dashboard API

### `GET /api/orders/stats`

```json
{ "orders": 3, "pendingOutbox": 3 }
```

`pendingOutbox` = `outbox.countBySentFalse()`.

### `GET /api/notifications/stats`

```json
{ "sent": 0, "failing": false, "dlqDepth": 0, "queueDepth": 0 }
```

| Field | Meaning |
|-------|---------|
| `sent` | Saved notifications |
| `failing` | Simulated provider state |
| `dlqDepth` | Messages in `notification.dlq` |
| `queueDepth` | Messages in `notification.queue` |

### Reading the dashboard

```text
Total Orders: 3   Outbox Pending: 3   Queue Depth: 0   Delivered: 0   DLQ: 0
```

Orders and outbox rows exist; nothing reached the queue → failure is **before or during the outbox publisher**.

| First missing log | Meaning |
|---|---|
| `OutboxPublisher bean initialized` | Bean not created |
| `PUBLISHER TICK` | Scheduler not running |
| `PENDING COUNT` | Count query failed |
| `PROCESSING EVENT` | Native query failed / no rows |
| `PUBLISHING EVENT` | Selection/locking failed |
| `RABBITMQ PUBLISH SUCCESS` | Publish or confirm failed |
| `STATUS UPDATED TO PUBLISHED` | DB status update failed |
| `NOTIFICATION_CONSUMED` | Routing, queue, or notification service issue |
| `DELIVERY_SUCCESS` | Provider or notification DB issue |

---

## ☁️ Deployment (Render)

**Build** (`order-service/Dockerfile`): Maven + Java 17 → copy `pom.xml` → fetch deps → copy source → build Spring Boot JAR.
**Runtime**: Eclipse Temurin 17 JRE → `app.jar`

```dockerfile
ENTRYPOINT ["java", "-jar", "app.jar"]
```

```text
SPRING_PROFILES_ACTIVE=prod
```

| Group | Variables |
|-------|-----------|
| RabbitMQ | `RABBIT_HOST`, `RABBIT_PORT=5671`, `RABBIT_USER`, `RABBIT_PASSWORD`, `RABBIT_VHOST`, `RABBIT_SSL=true` |
| Database | `DB_URL`, `DB_USER`, `DB_PASSWORD` |
| HTTP | `SERVER_PORT` → `PORT` → `8081` (order service fallback) |

Health: `GET /actuator/health`

---

## ✅ Happy-path trace

```text
 1. HTTP request received
 2. Idempotency key checked
 3. Transaction begins
 4. Order saved
 5. Outbox event saved (sent=false)
 6. Commit
    [OUTBOX-DEBUG] ORDER_CREATED orderId=... eventId=...
    [OUTBOX-DEBUG] OUTBOX_CREATED id=... status=PENDING
 7. Scheduler tick
    [OUTBOX-DEBUG] PUBLISHER TICK
    [OUTBOX-DEBUG] PENDING COUNT = 1
    [OUTBOX-DEBUG] PROCESSING EVENT id=... status=PENDING
    [OUTBOX-DEBUG] PUBLISHING EVENT id=... exchange=orders.exchange routingKey=order.created
 8. Broker confirms
    [OUTBOX-DEBUG] RABBITMQ PUBLISH SUCCESS id=...
 9. DB updated
    [OUTBOX-DEBUG] STATUS UPDATED TO PUBLISHED id=...
10. Notification service consumes
    [OUTBOX-DEBUG] NOTIFICATION_CONSUMED eventId=... orderId=...
11. Provider succeeds → row saved → message acked
    [OUTBOX-DEBUG] DELIVERY_SUCCESS eventId=... orderId=...
```

Final dashboard: `Orders 4 · Outbox Pending 0 · Queue 0 · Delivered 1 · DLQ 0`

```mermaid
sequenceDiagram
    autonumber
    participant F as Frontend
    participant O as Order Service
    participant D as Order DB
    participant P as Outbox Publisher
    participant R as RabbitMQ
    participant N as Notification Service
    participant ND as Notification DB
    F->>O: POST /api/orders (Idempotency-Key)
    O->>D: TX: save Order + OutboxEvent(sent=false)
    O-->>F: 201 Created
    loop every 2s
        P->>D: SELECT ... sent=false FOR UPDATE SKIP LOCKED
        P->>R: publish order.created
        R-->>P: confirm
        P->>D: sent=true
    end
    R->>N: deliver (notification.queue)
    N->>ND: exists(eventId)?
    N->>ND: save notification
    N-->>R: ack
```

---

## 🔍 Production debugging

Deploy, create **one** new order, read Render logs. The **last** `[OUTBOX-DEBUG]` line tells you where it broke:

| Last message seen | Diagnosis |
|---|---|
| `OutboxPublisher bean initialized` | Scheduler not executing, or app shutting down |
| `PUBLISHER TICK` | Pending-count query failed |
| `PENDING COUNT = 3` (no `PROCESSING EVENT`) | Check native query and schema/search path |
| `PROCESSING EVENT id=...` | RabbitMQ publish or confirm failing |
| `RABBITMQ PUBLISH SUCCESS id=...` | Outbox DB update failing |
| `STATUS UPDATED TO PUBLISHED id=...` (no consumer log) | Check shared RabbitMQ host, vhost, exchange, routing key, binding, notification service startup, listener connection |
| `NOTIFICATION_CONSUMED ...` (no delivery) | Check provider failure, notification DB, retry logs, DLQ depth |

This identifies the first failing stage without changing dashboard behavior artificially.
