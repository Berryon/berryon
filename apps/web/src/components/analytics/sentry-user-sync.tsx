import { useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import { setSentryUser } from "@/lib/sentry";

export function SentryUserSync() {
  const { data: session, isPending, error } = useSession();
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!isPending && !error) void setSentryUser(userId);
  }, [error, isPending, userId]);

  return null;
}
