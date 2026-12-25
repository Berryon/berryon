import type { MiddlewareHandler } from "hono";
import { getSecurityPolicyOverrides } from "../lib/security-policy-registry";

export function requestIntegrityMiddleware(): MiddlewareHandler {
  return async (c, next) => {
    const handleRequest = getSecurityPolicyOverrides().requestIntegrity?.handleRequest;
    if (!handleRequest) {
      await next();
      return;
    }
    return handleRequest(c, next);
  };
}
