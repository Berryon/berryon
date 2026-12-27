import { cors } from "hono/cors";
import { getAllowedOrigins } from "../lib/allowed-origins";

export function createCorsMiddleware(config: {
  NODE_ENV: string;
  FRONTEND_URL: string;
  MARKETING_URL?: string;
  ALLOWED_ORIGINS?: string[];
}) {
  const allowedOrigins = getAllowedOrigins(config);
  return cors({
    credentials: true,
    exposeHeaders: ["ETag"],
    maxAge: 86400,
    origin: (origin) => {
      if (config.NODE_ENV === "production") {
        return allowedOrigins.includes(origin) ? origin : null;
      }
      try {
        const url = new URL(origin);
        const { hostname, protocol } = url;
        const local =
          hostname === "localhost" ||
          hostname.endsWith(".localhost") ||
          hostname === "127.0.0.1" ||
          hostname === "[::1]";
        return local && (protocol === "http:" || protocol === "https:") && url.origin === origin
          ? origin
          : null;
      } catch {
        return null;
      }
    },
  });
}
