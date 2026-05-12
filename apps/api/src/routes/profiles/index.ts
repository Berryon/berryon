import { zValidator } from "@hono/zod-validator";
import { getProfileDetailSchema, updatePublicProfileSchema } from "@repo/shared";
import { Hono } from "hono";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  ProfileServiceError,
  getProfileDetail,
  updatePublicProfile,
} from "../../lib/profile-service";
import { errors, ok } from "../../lib/response";

function handleProfileServiceError(c: Parameters<typeof errors.badRequest>[0], error: unknown) {
  if (error instanceof ProfileServiceError) {
    if (error.status === 400) {
      return errors.badRequest(c, error.message);
    }
    if (error.status === 404) {
      return errors.notFound(c, error.message);
    }
    if (error.status === 409) {
      return errors.conflict(c, error.message);
    }
  }

  throw error;
}

const profilesRoute = new Hono()
  .post(
    "/detail",
    zValidator("json", getProfileDetailSchema, (result, c) => {
      if (!result.success) {
        return errors.badRequest(c, "Invalid profile detail request", result.error.issues);
      }
    }),
    async (c) => {
      const session = await getSessionOrMock(c);

      try {
        const profile = await getProfileDetail(c.req.valid("json"), session?.user.id);
        if (!profile) {
          return errors.notFound(c, "Profile not found");
        }

        return ok(c, profile);
      } catch (error) {
        return handleProfileServiceError(c, error);
      }
    },
  )
  .post(
    "/update",
    zValidator("json", updatePublicProfileSchema, (result, c) => {
      if (!result.success) {
        return errors.badRequest(c, "Invalid profile update", result.error.issues);
      }
    }),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) {
        return errors.unauthorized(c);
      }

      try {
        const profile = await updatePublicProfile(session.user.id, c.req.valid("json"));
        return ok(c, profile);
      } catch (error) {
        return handleProfileServiceError(c, error);
      }
    },
  );

export default profilesRoute;
