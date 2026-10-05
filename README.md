# Reliable Order and Notification System

Event-driven order and notification services using PostgreSQL, RabbitMQ, a transactional outbox, retries, a DLQ, redrive, and idempotent notification processing.

## Architecture

The React dashboard calls the Order Service and Notification Service. The Order Service writes an order and outbox event in one transaction, then publishes confirmed messages to RabbitMQ. The Notification Service consumes those messages, retries provider failures, and stores each event only once.

## Local development

Requirements: Docker Desktop with Compose, Node.js 20+ (only needed for frontend development outside Docker), and Java/Maven if running service tests directly.

The repository defaults to the `local` Spring profile. Compose explicitly sets it and provides the container hostnames, so existing localhost development remains unchanged.

```powershell
docker compose up --build
```

Open:

- Frontend: http://localhost:3000
- Order Service health: http://localhost:8081/actuator/health
- Notification Service health: http://localhost:8082/actuator/health
- RabbitMQ management: http://localhost:15672 (`guest` / `guest`)

To run the Vite frontend directly while Compose runs the backend:

```powershell
cd frontend
npm ci
npm run dev
```

The Vite proxy keeps `/api/orders` and `/api/notifications` pointed at localhost services. No `VITE_API_URL` is needed for local development.

Run tests (integration tests require Docker):

```powershell
cd order-service
mvn test
cd ..\notification-service
mvn test
```

## Configuration

Both services keep Flyway enabled and use `spring.jpa.hibernate.ddl-auto=validate`. The default/local profile uses Docker Compose or localhost defaults. The production profile has no database or broker credential defaults and reads connection details from environment variables.

| Variable | Services | Production use |
|---|---|---|
| `SPRING_PROFILES_ACTIVE=prod` | Both | Activates production configuration |
| `DB_URL` | Both | Full JDBC PostgreSQL URL, including Supabase parameters such as `?sslmode=require` |
| `DB_USER` | Both | PostgreSQL username |
| `DB_PASSWORD` | Both | PostgreSQL password |
| `RABBIT_HOST` | Both | CloudAMQP hostname |
| `RABBIT_PORT` | Both | TLS port, normally `5671` |
| `RABBIT_USER` | Both | CloudAMQP username |
| `RABBIT_PASSWORD` | Both | CloudAMQP password |
| `RABBIT_VHOST` | Both | CloudAMQP virtual host |
| `RABBIT_SSL=true` | Both | Enables TLS for CloudAMQP |
| `CORS_ALLOWED_ORIGINS` | Both | Comma-separated exact Vercel origin(s), for example `https://orders.example.com` |
| `SERVER_PORT` | Both | Optional platform-provided port; defaults to 8081/8082 |
| `VITE_API_URL` | Frontend | Deployed Order Service base URL, for example `https://orders-api.onrender.com` |
| `VITE_NOTIFICATION_API_URL` | Frontend | Deployed Notification Service base URL; leave empty locally |

Do not commit `.env` files or credentials. Copy `.env.example` only for local reference; Compose supplies its own non-production development values.

## Production deployment

### 1. GitHub

1. Create a new GitHub repository.
2. From this repository root, run `git init`, `git add .`, `git commit`, then `git branch -M main`.
3. Add the GitHub remote and run `git push -u origin main`.
4. Confirm that `.env`, build output, `node_modules`, and Maven `target` directories are ignored.

### 2. Supabase PostgreSQL

Create two Supabase projects or two databases/schemas with separate credentials (one for orders and one for notifications). For each database, copy the JDBC connection details from Supabase, use the session pooler/direct host supported by your plan, and append `?sslmode=require` to each JDBC URL.

The Order Service uses:

```text
DB_URL=jdbc:postgresql://<supabase-host>:5432/<database>?sslmode=require
DB_USER=<orders-user>
DB_PASSWORD=<orders-password>
```

The Notification Service uses the same variables with its own database/user/password. Flyway creates the schema on first startup.

### 3. CloudAMQP RabbitMQ

1. Create a CloudAMQP instance and a dedicated user/vhost.
2. Copy the hostname, TLS port, username, password, and vhost from the CloudAMQP details page.
3. Use `RABBIT_PORT=5671` and `RABBIT_SSL=true`.
4. Allow connections from the Render services if your plan exposes network restrictions.

Both services must use the same RabbitMQ instance and vhost so they share the declared exchange, queue, and DLQ.

### 4. Render Order Service

Create a **Web Service** from the GitHub repository:

1. Root directory: `order-service`
2. Environment: Docker
3. Dockerfile path: `order-service/Dockerfile` (or `./Dockerfile` when the root directory is set)
4. Health check path: `/actuator/health`
5. Add `SPRING_PROFILES_ACTIVE=prod`, the production database variables, the CloudAMQP variables, and `CORS_ALLOWED_ORIGINS` (the final Vercel URL).
6. Deploy and copy the generated HTTPS URL. This is the value for frontend `VITE_API_URL`.

### 5. Render Notification Service

Create a second **Web Service** from the same repository:

1. Root directory: `notification-service`
2. Environment: Docker
3. Dockerfile path: `notification-service/Dockerfile` (or `./Dockerfile` with that root directory)
4. Health check path: `/actuator/health`
5. Add `SPRING_PROFILES_ACTIVE=prod`, the notification Supabase `DB_URL`, `DB_USER`, and `DB_PASSWORD`, the same CloudAMQP variables, and the Vercel origin in `CORS_ALLOWED_ORIGINS`.
6. Deploy and verify the health endpoint before sending traffic.

Render supplies `PORT` automatically, but this application uses `SERVER_PORT`; set `SERVER_PORT` to the Render service port if your Render setup does not map the standard port. The Docker image defaults are 8081 and 8082.

### 6. Vercel Frontend

1. Import the GitHub repository into Vercel.
2. Set the project root to `frontend`.
3. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
4. Add `VITE_API_URL=https://<order-service>.onrender.com` and `VITE_NOTIFICATION_API_URL=https://<notification-service>.onrender.com` (no trailing slashes).
5. Deploy.
6. Copy the final Vercel deployment origin, update `CORS_ALLOWED_ORIGINS` on both Render services to that exact origin, and redeploy the services.
7. Verify the dashboard, order creation, 2-second polling, chaos controls, outbox, DLQ, and health endpoints.

The browser calls each deployed service using its corresponding Vite base URL. Locally both variables are empty, so the existing Vite/nginx proxy paths remain unchanged.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/orders` | Create an idempotent order |
| GET | `/api/orders`, `/api/orders/stats`, `/api/orders/outbox` | Orders and outbox dashboard data |
| GET | `/api/notifications`, `/api/notifications/stats`, `/api/notifications/dlq` | Notification and queue dashboard data |
| POST | `/api/notifications/chaos?fail=true\|false` | Simulate or restore provider failure |
| POST | `/api/notifications/dlq/redrive` | Redrive dead-lettered messages |

## Manual configuration still required

- Supabase projects/databases, credentials, and SSL JDBC URLs.
- CloudAMQP instance, credentials, vhost, and TLS settings.
- Render service URLs and environment variables.
- A shared HTTPS gateway/reverse proxy is optional when `VITE_NOTIFICATION_API_URL` is set; otherwise both API path groups must be routed through one public URL.
- The exact Vercel origin must be copied back into both `CORS_ALLOWED_ORIGINS` values.
