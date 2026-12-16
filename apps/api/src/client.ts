/**
 * Precompile the Hono RPC client type during build to spare tsserver repeated instantiation.
 * Import hcWithType and ApiClient from @repo/api/client. Pass a custom fetch as an option.
 */

import { hc } from "hono/client";
import type app from "./index";

/**
 * Pre-compiled API client type
 * This type is calculated at compile time, not runtime
 */
export type ApiClient = ReturnType<typeof hc<typeof app>>;

/**
 * Type-safe Hono client factory with pre-computed types
 * Use this instead of hc<AppType>() for better IDE performance
 */
export const hcWithType = (...args: Parameters<typeof hc>): ApiClient => hc<typeof app>(...args);
