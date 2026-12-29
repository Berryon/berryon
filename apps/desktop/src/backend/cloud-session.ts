import { setDesktopCloudSession } from "@repo/api/desktop-runtime";
import { type CloudSession, parseCloudSession } from "../shared/cloud-session";

export function applyCloudSession(
  value: unknown,
  setSession: (session: CloudSession | null) => void = setDesktopCloudSession,
): void {
  const session = parseCloudSession(value);
  if (value && !session) console.error("[Desktop Backend] Ignored an invalid Cloud session");
  setSession(session);
}
