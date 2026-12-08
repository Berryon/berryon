import { z } from "zod";
import {
  BERRYON_MAX_TOPUP_USD,
  BERRYON_MIN_TOPUP_USD,
  isValidTopUpAmountUsd,
} from "../config/pricing";

/**
 * Order status enum
 */
export const orderStatusEnum = z.enum(["pending", "completed", "failed"]);
export type OrderStatus = z.infer<typeof orderStatusEnum>;

/**
 * Schema for creating a pay-as-you-go top-up checkout session.
 * `amountUsd` is the amount added to the balance; fees are added on top.
 */
export const createCheckoutSchema = z.object({
  amountUsd: z
    .number()
    .min(BERRYON_MIN_TOPUP_USD)
    .max(BERRYON_MAX_TOPUP_USD)
    .refine(isValidTopUpAmountUsd, "Top-up amount must be whole cents"),
  returnPath: z.string().max(200).startsWith("/").optional(),
});

export type CreateCheckout = z.infer<typeof createCheckoutSchema>;

export const confirmCheckoutSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required").max(255),
});

export type ConfirmCheckout = z.infer<typeof confirmCheckoutSchema>;

/**
 * Order entity schema
 */
export const orderSchema = z.object({
  id: z.guid(),
  userId: z.string(),
  packageId: z.string(),
  amount: z.number().int().positive(), // Amount charged, in cents
  currency: z.string(),
  /** Balance granted, in micro-USD. Null for legacy credit-pack orders. */
  balanceMicroUsdGranted: z.number().int().nonnegative().nullable(),
  status: orderStatusEnum,
  stripeSessionId: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Order = z.infer<typeof orderSchema>;

/**
 * Checkout response schema
 */
export const checkoutResponseSchema = z.object({
  checkoutUrl: z.string().url(),
  sessionId: z.string(),
});

export type CheckoutResponse = z.infer<typeof checkoutResponseSchema>;

/**
 * Query parameters for orders list
 */
export const ordersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type OrdersQuery = z.infer<typeof ordersQuerySchema>;

/**
 * Pagination metadata for orders response
 */
export const ordersPaginationSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export type OrdersPagination = z.infer<typeof ordersPaginationSchema>;

/**
 * Orders list response schema
 */
export const ordersResponseSchema = z.object({
  orders: z.array(orderSchema),
  pagination: ordersPaginationSchema,
});

export type OrdersResponse = z.infer<typeof ordersResponseSchema>;
