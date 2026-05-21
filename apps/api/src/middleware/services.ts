/**
 * Services Middleware
 * Injects service instances into Hono context for dependency injection
 */

import type { MiddlewareHandler } from "hono";
import { createApimartAIService } from "../services/apimart-ai.service";
import { CompositeAIService } from "../services/composite-ai.service";
import { createFalAIService } from "../services/fal-ai.service";
import { createGeminiAIService } from "../services/gemini-ai.service";
import { createR2Service } from "../services/r2.service";
import type { IAIService, IR2Service } from "../services/types";

// Default service instances (created once, reused across requests)
let defaultAIService: IAIService | null = null;
let defaultR2Service: IR2Service | null = null;

export function getDefaultAIService(): IAIService {
  if (!defaultAIService) {
    const vertexService = createGeminiAIService();
    const falService = createFalAIService();
    const apimartService = createApimartAIService();
    defaultAIService = new CompositeAIService(vertexService, falService, apimartService);
  }
  return defaultAIService;
}

export function getDefaultR2Service(): IR2Service {
  if (!defaultR2Service) {
    defaultR2Service = createR2Service();
  }
  return defaultR2Service;
}

export interface ServicesMiddlewareOptions {
  aiService?: IAIService;
  r2Service?: IR2Service;
}

/**
 * Middleware that injects services into context
 * In production, uses real services
 * In tests, allows injecting mock services
 */
export function servicesMiddleware(options?: ServicesMiddlewareOptions): MiddlewareHandler {
  return async (c, next) => {
    c.set("aiService", options?.aiService ?? getDefaultAIService());
    c.set("r2Service", options?.r2Service ?? getDefaultR2Service());
    await next();
  };
}

/**
 * Reset default services (useful for testing)
 */
export function resetDefaultServices(): void {
  defaultAIService = null;
  defaultR2Service = null;
}
