import { zValidator } from "@hono/zod-validator";
import {
  type ByokProviderId,
  type ByokSettingsResponse,
  byokProviderIdSchema,
  type UpdateByokSettingsInput,
  updateByokSettingsSchema,
  validateSafeByokUrl,
} from "@repo/shared";
import { Hono } from "hono";
import {
  deleteByokProviderForUser,
  getByokSettingsForUser,
  updateByokSettingsForUser,
} from "../lib/byok-store";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { isSelfHostMode } from "../lib/self-host-mode";

export interface ByokRouteStore {
  getSettings(userId: string): Promise<ByokSettingsResponse>;
  updateSettings(userId: string, input: UpdateByokSettingsInput): Promise<ByokSettingsResponse>;
  deleteProvider(userId: string, provider: ByokProviderId): Promise<ByokSettingsResponse>;
}

export interface ByokRouteOptions {
  store?: ByokRouteStore;
  getSession?: typeof getSessionOrMock;
  isSelfHostMode?: () => boolean;
}

const defaultStore: ByokRouteStore = {
  getSettings: getByokSettingsForUser,
  updateSettings: updateByokSettingsForUser,
  deleteProvider: deleteByokProviderForUser,
};

export function createByokRoute(options: ByokRouteOptions = {}) {
  const store = options.store ?? defaultStore;
  const getSession = options.getSession ?? getSessionOrMock;
  const checkSelfHostMode = options.isSelfHostMode ?? isSelfHostMode;

  return new Hono()
    .get("/", async (c) => {
      const session = await getSession(c);
      if (!session) return errors.unauthorized(c);
      if (!checkSelfHostMode()) {
        return errors.forbidden(c, "BYOK API keys are only available in self-host mode");
      }

      const settings = await store.getSettings(session.user.id);
      return ok(c, settings);
    })
    .put("/", zValidator("json", updateByokSettingsSchema), async (c) => {
      const session = await getSession(c);
      if (!session) return errors.unauthorized(c);
      if (!checkSelfHostMode()) {
        return errors.forbidden(c, "BYOK API keys are only available in self-host mode");
      }

      const body = c.req.valid("json");
      const baseUrls = [
        body.apimartBaseUrl,
        body.anthropicBaseUrl,
        body.deepseekBaseUrl,
        body.openaiBaseUrl,
      ].filter((value): value is string => Boolean(value));

      for (const rawUrl of baseUrls) {
        const check = validateSafeByokUrl(rawUrl, { allowHttp: false });
        if (!check.valid) {
          return errors.badRequest(c, check.reason);
        }
      }

      const settings = await store.updateSettings(session.user.id, body);
      return ok(c, settings);
    })
    .delete("/:provider", async (c) => {
      const session = await getSession(c);
      if (!session) return errors.unauthorized(c);
      if (!checkSelfHostMode()) {
        return errors.forbidden(c, "BYOK API keys are only available in self-host mode");
      }

      const parsed = byokProviderIdSchema.safeParse(c.req.param("provider"));
      if (!parsed.success) {
        return errors.badRequest(c, "Unsupported BYOK provider");
      }

      const settings = await store.deleteProvider(session.user.id, parsed.data);
      return ok(c, settings);
    });
}

const byokRoute = createByokRoute();
export default byokRoute;
