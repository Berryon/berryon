import { adminClient, emailOTPClient, oneTapClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { env } from "../env";
import { fetchWithRequestIntegrity } from "./request-integrity";
import {
  captureSignupAttributionForAuthRequest,
  rememberSignupFirstTouch,
} from "./signup-attribution";

if (typeof window !== "undefined") {
  rememberSignupFirstTouch({ url: window.location.href, referrer: document.referrer });
}

const authBaseFetch = globalThis.fetch;

/**
 * Better Auth client for the frontend
 * Provides type-safe authentication methods
 */
export const authClient = createAuthClient({
  baseURL: env.VITE_API_URL,
  plugins: [adminClient(), emailOTPClient(), oneTapClient({ clientId: env.VITE_GOOGLE_CLIENT_ID })],
  fetchOptions: {
    customFetchImpl: (input, init) => fetchWithRequestIntegrity(input, init, authBaseFetch),
    onRequest: (request) => {
      if (typeof request.url === "string" && request.url.includes("/sign-out")) {
        void import("./canvas-local-cache")
          .then((mod) => mod.clearCachedCanvasProjects())
          .catch(() => {});
      }
      return captureSignupAttributionForAuthRequest(request, env.VITE_API_URL);
    },
  },
});

// Mock user data for development (matches backend mock-session.ts)
const MOCK_USER = {
  id: "dev-user-00000000-0000-0000-0000-000000000000",
  name: "Dev User",
  email: "dev@localhost",
  emailVerified: true,
  image: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const MOCK_SESSION = {
  id: "dev-session-00000000-0000-0000-0000-000000000000",
  userId: MOCK_USER.id,
  expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
  createdAt: new Date(),
  updatedAt: new Date(),
  token: "mock-token",
};

/** Private queries switch to a disabled, empty key during a session recheck. */
export function useConfirmedUserId() {
  const { data, isPending, isRefetching, error } = useSession();
  return isPending || isRefetching || error ? undefined : data?.user.id;
}

/** Bind the request to the owner that rendered it, even before a cookie change is announced. */
export function accountRequest(ownerId: string | undefined, signal?: AbortSignal) {
  if (!ownerId) throw new Error("Account unavailable");
  return { headers: { "X-Expected-User-Id": ownerId }, init: { signal } };
}

/** Last known identity for reads. Better Auth retains it during a session recheck. */
export function getCurrentUserId(): string | undefined {
  const userId = authClient.$store.atoms.session?.get().data?.user.id;
  if (userId) return userId;
  return env.VITE_DEV_MOCK_SESSION ? MOCK_USER.id : undefined;
}

/** Check the live atom at dispatch time, including mutations resumed after going offline. */
export function isCurrentSession(expected: ReturnType<typeof useSession>["data"]): boolean {
  if (!expected) return false;
  const current = authClient.$store.atoms.session?.get();
  if (current?.isPending || current?.isRefetching || current?.error) return false;
  if (!current?.data) return env.VITE_DEV_MOCK_SESSION && expected.session.id === MOCK_SESSION.id;
  return (
    current.data.user.id === expected.user.id && current.data.session.id === expected.session.id
  );
}

/**
 * Hook to access session data
 * In development with VITE_DEV_MOCK_SESSION=true, returns mock session
 */
export function useSession() {
  const realSession = authClient.useSession();

  // Return mock session in development mode
  if (env.VITE_DEV_MOCK_SESSION && !realSession.data) {
    return {
      ...realSession, // Preserve all original methods including refetch
      data: {
        session: MOCK_SESSION,
        user: MOCK_USER,
      },
      isPending: false,
      error: null,
    };
  }

  return realSession;
}
