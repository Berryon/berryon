import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";

export type RequestContext = {
  requestId: string;
  path: string;
  ip: string | null;
  ipTrusted: boolean;
  country: string | null;
  asn: number | null;
  hostingOrVpnAsn: boolean | null;
  deviceHash?: string | null;
  userAgent: string | null;
  userId?: string;
  sessionHash?: string;
  clearanceExpiresAt?: string;
  verification?: string;
  rejectionCode?: string;
  generationEvents?: number;
};

// Native async context also follows Agent tools after the HTTP stream opens.
export const requestContext = new AsyncLocalStorage<RequestContext>();

export function identifyRequest(userId: string, sessionId: string) {
  const context = requestContext.getStore();
  if (!context) return;
  context.userId = userId;
  context.sessionHash = createHash("sha256").update(sessionId).digest("hex");
}
