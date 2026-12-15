import { act } from "@testing-library/react";
import { authClient } from "@/lib/auth-client";

/**
 * Test-only: pins the signed-in account the history hooks key their cache by, without a network
 * session request. Import after `installDomTestGlobals()`.
 */
export function setTestSessionUser(userId: string | null) {
  const atom = authClient.$store.atoms.session as unknown as { set: (value: unknown) => void };
  act(() => {
    atom.set({
      data: userId ? { user: { id: userId }, session: { userId } } : null,
      error: null,
      isPending: false,
      isRefetching: false,
    });
  });
}
