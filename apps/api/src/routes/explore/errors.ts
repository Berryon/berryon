import type { Context } from "hono";
import { ExploreServiceError } from "../../lib/explore-service";
import { errors } from "../../lib/response";

export function handleExploreServiceError(c: Context, error: unknown) {
  if (!(error instanceof ExploreServiceError)) {
    throw error;
  }

  if (error.code === "FORBIDDEN") {
    return errors.forbidden(c, error.message);
  }

  if (error.code === "NOT_FOUND") {
    return errors.notFound(c, error.message);
  }

  return errors.badRequest(c, error.message);
}
