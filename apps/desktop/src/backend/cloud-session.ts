import * as desktopRuntime from "@repo/api/desktop-runtime";
import { type CloudSession, parseCloudSession } from "../shared/cloud-session";

type CloudSessionSetter = (session: CloudSession | null) => void;

function setDesktopCloudSession(session: CloudSession | null): void {
  const runtime = desktopRuntime as { setDesktopCloudSession?: CloudSessionSetter };
  runtime.setDesktopCloudSession?.(session);
}

export function applyCloudSession(
  value: unknown,
  setSession: CloudSessionSetter = setDesktopCloudSession,
): void {
  const session = parseCloudSession(value);
  if (value && !session) console.error("[Desktop Backend] Ignored an invalid Cloud session");
  setSession(session);
}
