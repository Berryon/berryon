/**
 * Video is available to every confirmed Cloud and self-hosted account. useUserMe only exposes
 * a profile matching the current session. Template management checks admin privileges separately.
 */
export function canUseVideoWorkspace(user: { id?: string } | null | undefined): boolean {
  return Boolean(user?.id);
}

/** Route access: nothing renders while the profile loads, then allowed users pass and others leave. */
export type VideoWorkspaceAccess = "loading" | "allowed" | "denied";

export function getVideoWorkspaceAccess(
  user: { id?: string } | null | undefined,
  pending: boolean,
): VideoWorkspaceAccess {
  if (pending) return "loading";
  return canUseVideoWorkspace(user) ? "allowed" : "denied";
}

export const VIDEO_TABS = ["mine", "templates"] as const;
export type VideoTab = (typeof VIDEO_TABS)[number];

export function parseVideoTab(value: string | null | undefined): VideoTab | null {
  return VIDEO_TABS.find((tab) => tab === value) ?? null;
}

/**
 * The tab `/flows` opens on. An explicit `?tab=` wins, a `?template=` deep link opens Templates,
 * and otherwise "My videos" when the user has any, Templates when they have none (or the count
 * failed to load). `null` while the count is still loading, so the page does not flash a tab.
 */
export function resolveVideoTab({
  requested,
  hasTemplateParam,
  myVideoCount,
  myVideosFailed = false,
}: {
  requested: string | null | undefined;
  hasTemplateParam: boolean;
  myVideoCount: number | undefined;
  myVideosFailed?: boolean;
}): VideoTab | null {
  const explicit = parseVideoTab(requested);
  if (explicit) return explicit;
  if (hasTemplateParam) return "templates";
  // A failed append or refetch must leave the existing rows and retry button in place.
  if (myVideoCount === undefined) return myVideosFailed ? "templates" : null;
  return myVideoCount > 0 ? "mine" : "templates";
}
