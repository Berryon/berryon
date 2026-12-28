import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { err } from "../../lib/response";
import { commentsRoute } from "./comments";
import { flowShareRoute } from "./flow-share";
import { invitationsRoute } from "./invitations";
import { manageRoute } from "./manage";
import { syncRoute } from "./sync";

const errorCodes: Record<number, string> = {
  402: "STORAGE_LIMIT",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  429: "RATE_LIMITED",
};
const projectReviewRoute = new Hono()
  .onError((error, c) => {
    if (error instanceof HTTPException)
      return err(c, error.status, error.message, errorCodes[error.status]);
    if (
      error.cause &&
      typeof error.cause === "object" &&
      "code" in error.cause &&
      error.cause.code === "23505"
    )
      return err(c, 409, "Request conflicts with an existing mutation", "CONFLICT");
    // DB errors can carry SQL parameters, including invitation/link tokens.
    return err(c, 500, "Review request failed", "INTERNAL_ERROR");
  })
  .route("/flow", flowShareRoute)
  .route("/", syncRoute)
  .route("/", manageRoute)
  .route("/", invitationsRoute)
  .route("/", commentsRoute);
export default projectReviewRoute;
