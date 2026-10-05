package com.devanshu.orders.service;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

/** Same Idempotency-Key reused with a different request body: a client bug, reject it (422). */
@ResponseStatus(HttpStatus.UNPROCESSABLE_ENTITY)
public class IdempotencyConflictException extends RuntimeException {
    public IdempotencyConflictException(String key) {
        super("Idempotency-Key '" + key + "' was already used with a different request");
    }
}
