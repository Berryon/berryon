import { zValidator } from "@hono/zod-validator";
import {
  editTextLabPrepareRequestSchema,
  editTextLabRecognizeRequestSchema,
  editTextLabRunRequestSchema,
} from "@repo/shared";
import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";

import {
  EditTextLabIdentityError,
  createEditTextLabWorkflow,
} from "../../lib/edit-text-lab/workflow";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { requireAdmin } from "../../middleware/admin";

type EditTextLabWorkflow = ReturnType<typeof createEditTextLabWorkflow>;

function isR2Unavailable(error: unknown): error is Error {
  return error instanceof Error && error.message === "R2 storage is not configured";
}

export function createEditTextLabRoute({
  requireDevEnvironment,
  workflow = createEditTextLabWorkflow(),
}: {
  requireDevEnvironment: MiddlewareHandler;
  workflow?: EditTextLabWorkflow;
}) {
  const route = new Hono()
    .post(
      "/prepare",
      requireDevEnvironment,
      requireAdmin,
      zValidator("json", editTextLabPrepareRequestSchema),
      async (c) => {
        const session = await getSessionOrMock(c);
        if (!session) return errors.unauthorized(c);
        try {
          return ok(c, { samples: await workflow.prepare(c.var.r2Service) });
        } catch (error) {
          if (isR2Unavailable(error)) {
            return errors.serviceUnavailable(c, error.message);
          }
          throw error;
        }
      },
    )
    .post(
      "/recognize",
      requireDevEnvironment,
      requireAdmin,
      zValidator("json", editTextLabRecognizeRequestSchema),
      async (c) => {
        const session = await getSessionOrMock(c);
        if (!session) return errors.unauthorized(c);
        try {
          return ok(c, await workflow.recognize(c.req.valid("json").sampleId, c.var.r2Service));
        } catch (error) {
          if (isR2Unavailable(error)) return errors.serviceUnavailable(c, error.message);
          if (error instanceof EditTextLabIdentityError && error.reason === "unknown-sample") {
            return errors.notFound(c, "Edit Text Lab sample not found");
          }
          throw error;
        }
      },
    )
    .post(
      "/run",
      requireDevEnvironment,
      requireAdmin,
      zValidator("json", editTextLabRunRequestSchema),
      async (c) => {
        const session = await getSessionOrMock(c);
        if (!session) return errors.unauthorized(c);
        try {
          return ok(c, await workflow.run(c.req.valid("json"), c.var.r2Service));
        } catch (error) {
          if (isR2Unavailable(error)) return errors.serviceUnavailable(c, error.message);
          if (error instanceof EditTextLabIdentityError) {
            if (error.reason === "unknown-sample") {
              return errors.notFound(c, "Edit Text Lab sample not found");
            }
            return errors.conflict(c, "Recognition must be repeated before running this sample");
          }
          throw error;
        }
      },
    );
  return route;
}
