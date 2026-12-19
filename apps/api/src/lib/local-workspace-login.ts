import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";

export const LOCAL_WORKSPACE_EMAIL = "local@berryon.localhost";
export const LOCAL_WORKSPACE_NAME = "Local User";

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function hostnameOf(host: string): string | null {
  try {
    return new URL(`http://${host}`).hostname;
  } catch {
    return null;
  }
}

export function isSameOriginLoopbackRequest(headers: Headers | undefined): boolean {
  const host = headers?.get("host")?.trim().toLowerCase();
  const origin = headers?.get("origin")?.trim().toLowerCase();
  if (!host || !origin) return false;
  const hostname = hostnameOf(host);
  if (!hostname || !LOOPBACK_HOSTNAMES.has(hostname)) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function isLocalWorkspaceLoginEnabled(source: NodeJS.ProcessEnv = process.env): boolean {
  const selfHost = source.SELF_HOST_MODE === "true" || source.SELF_HOST_MODE === "1";
  return selfHost && source.SELF_HOST_LOCAL_LOGIN === "true";
}

export function localWorkspaceLogin(enabled: boolean) {
  return {
    id: "local-workspace-login",
    endpoints: {
      signInLocalWorkspace: createAuthEndpoint(
        "/sign-in/local-workspace",
        { method: "POST" },
        async (ctx) => {
          if (!enabled || !isSameOriginLoopbackRequest(ctx.headers)) {
            throw new APIError("NOT_FOUND", { code: "LOCAL_LOGIN_UNAVAILABLE" });
          }
          const adapter = ctx.context.internalAdapter;
          const existing = await adapter.findUserByEmail(LOCAL_WORKSPACE_EMAIL);
          const user =
            existing?.user ??
            (await adapter.createUser(
              {
                email: LOCAL_WORKSPACE_EMAIL,
                emailVerified: true,
                name: LOCAL_WORKSPACE_NAME,
              },
              { method: "local-workspace" },
            ));
          const session = await adapter.createSession(user.id);
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ user: { id: user.id, email: user.email, name: user.name } });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
