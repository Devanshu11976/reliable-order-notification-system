package com.devanshu.orders.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

public record CreateOrderRequest(
        @NotBlank @Email String customerEmail,
        @NotBlank String item,
        @Min(1) int quantity) {}
