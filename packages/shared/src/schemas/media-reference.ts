import { z } from "zod";

/** Business commands carry durable media references; bytes belong in uploads. */
export const mediaReferenceSchema = z
  .string()
  .max(4096)
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        value.trim() === value &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port
      );
    } catch {
      return false;
    }
  }, "Upload media first and use its HTTPS resource URL");
