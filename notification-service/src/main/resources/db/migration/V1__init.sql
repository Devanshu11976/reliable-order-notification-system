create table notification (
    event_id    varchar(64) primary key,
    order_id    varchar(64)  not null,
    recipient   varchar(255) not null,
    message     varchar(255) not null,
    status      varchar(32)  not null,
    created_at  timestamptz  not null
);
