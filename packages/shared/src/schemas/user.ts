import { z } from "zod";

export const RESERVED_PROFILE_HANDLES = [
  "admin",
  "api",
  "app",
  "auth",
  "canvas",
  "explore",
  "home",
  "login",
  "pricing",
  "projects",
  "settings",
  "support",
  "terms",
  "welcome",
  "www",
] as const;

const reservedProfileHandles = new Set<string>(RESERVED_PROFILE_HANDLES);

export function normalizeProfileHandle(value: string): string {
  return value.trim().toLowerCase();
}

export const profileHandleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Handle must be at least 3 characters")
  .max(30, "Handle must be 30 characters or less")
  .regex(
    /^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/,
    "Handle can only contain lowercase letters, numbers, underscores, and hyphens, and must start and end with a letter or number",
  )
  .refine((handle) => !reservedProfileHandles.has(handle), "This handle is reserved");

/**
 * Schema for updating user profile
 */
export const updateUserSchema = z.object({
  name: z.string().min(1, "Name is required").max(100, "Name must be 100 characters or less"),
});

export type UpdateUser = z.infer<typeof updateUserSchema>;

/**
 * Schema for updating user timezone
 */
export const updateUserTimezoneSchema = z.object({
  timezone: z.string().min(1, "timezone required"),
});

export type UpdateUserTimezone = z.infer<typeof updateUserTimezoneSchema>;

export const profileWebsiteSchema = z
  .string()
  .url("Website must be a valid URL")
  .refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "https:" || protocol === "http:";
  }, "Website must use http or https");

export const updatePublicProfileSchema = z.object({
  handle: profileHandleSchema.optional(),
  bio: z.string().max(280, "Bio must be 280 characters or less").nullable().optional(),
  website: profileWebsiteSchema.nullable().optional(),
});

export type UpdatePublicProfile = z.infer<typeof updatePublicProfileSchema>;
