import { eq } from "drizzle-orm";
import { db } from "../db";
import { desktopRunRoutes, desktopTaskRoutes } from "../db/schema";
import { desktopRoute, withDesktopRoute } from "./desktop-cloud-session";
import { isDesktopMode } from "./desktop-security";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
function binding() {
  const { aiSource, accountId } = desktopRoute();
  return { aiSource: aiSource ?? "byok", accountId: aiSource === "cloud" ? accountId : null };
}
export async function pinTaskRoute(tx: Tx, taskId: string, approvedMicroUsd?: number) {
  if (isDesktopMode())
    await tx.insert(desktopTaskRoutes).values({ taskId, ...binding(), approvedMicroUsd });
}
export async function pinRunRoute(tx: Tx, runId: string) {
  if (isDesktopMode()) await tx.insert(desktopRunRoutes).values({ runId, ...binding() });
}
export async function resumeDesktopRun<T>(
  runId: string | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  if (!isDesktopMode() || !runId) return fn();
  const [route] = await db.select().from(desktopRunRoutes).where(eq(desktopRunRoutes.runId, runId));
  return withDesktopRoute(route ?? { aiSource: "byok", accountId: null }, fn);
}
