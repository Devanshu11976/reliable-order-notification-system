create table orders (
    id               uuid primary key,
    customer_email   varchar(255) not null,
    item             varchar(255) not null,
    quantity         integer      not null,
    status           varchar(32)  not null,
    idempotency_key  varchar(255) not null unique,
    request_hash     varchar(64)  not null,
    created_at       timestamptz  not null
);

create table outbox_event (
    id          uuid primary key,
    payload     varchar(2000) not null,
    sent        boolean       not null,
    created_at  timestamptz   not null
);

create index idx_outbox_pending on outbox_event (created_at) where sent = false;
