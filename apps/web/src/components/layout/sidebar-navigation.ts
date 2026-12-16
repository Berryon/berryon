import type { Icon } from "@phosphor-icons/react";
import {
  BookOpenText,
  Compass,
  FolderSimple,
  House,
  ImageSquare,
  ImagesSquare,
  Megaphone,
  Palette,
  ShieldCheck,
  Video,
} from "@phosphor-icons/react";
import { ROUTES } from "@/lib/routes";

/** The two workspaces, named by what they make. Shared by the nav, the chooser and recents. */
export const DESIGN_WORKSPACE_ICON: Icon = ImageSquare;
export const VIDEO_WORKSPACE_ICON: Icon = Video;

export const SELF_HOST_RELEASES_PATH = "/releases";

export interface SidebarNavItem {
  title: string;
  href: string;
  icon: Icon;
  external?: boolean;
  /** Small trailing label in the expanded sidebar, e.g. "Beta". */
  badge?: string;
}

export interface SidebarNavGroup {
  id: "main" | "create" | "library" | "more";
  /** Group heading in the expanded sidebar; untitled groups are only separated by spacing. */
  title?: string;
  items: SidebarNavItem[];
}

export type SidebarLabelKey =
  | "sidebar.home"
  | "sidebar.groups.create"
  | "sidebar.design"
  | "sidebar.video"
  | "sidebar.betaLabel"
  | "sidebar.groups.library"
  | "sidebar.brandKits"
  | "sidebar.assets"
  | "sidebar.moodboards"
  | "sidebar.explore"
  | "sidebar.featureGuide"
  | "sidebar.changelog"
  | "header.admin";

interface BuildSidebarNavGroupsOptions {
  t: (key: SidebarLabelKey) => string;
  /** `canUseVideoWorkspace(user)`. */
  canUseVideo: boolean;
  isAdmin?: boolean;
  selfHostMode: boolean;
  featureGuideUrl: string;
  marketingChangelogUrl: string;
}

/**
 * Sidebar navigation: Home; Create (Design, Video); Library (brand kits, assets, moodboards); then
 * Explore, the feature guide (hosted only), the changelog and, for admins, the admin console.
 * Users who cannot use Video get no Video entry at all.
 */
export function buildSidebarNavGroups({
  t,
  canUseVideo,
  isAdmin,
  selfHostMode,
  featureGuideUrl,
  marketingChangelogUrl,
}: BuildSidebarNavGroupsOptions): SidebarNavGroup[] {
  const create: SidebarNavItem[] = [
    { title: t("sidebar.design"), href: ROUTES.PROJECTS, icon: DESIGN_WORKSPACE_ICON },
  ];
  if (canUseVideo) {
    create.push({
      title: t("sidebar.video"),
      href: ROUTES.FLOW_SHOWCASES,
      icon: VIDEO_WORKSPACE_ICON,
      badge: t("sidebar.betaLabel"),
    });
  }

  const more: SidebarNavItem[] = [
    { title: t("sidebar.explore"), href: ROUTES.EXPLORE, icon: Compass },
  ];
  if (!selfHostMode) {
    more.push({
      title: t("sidebar.featureGuide"),
      href: featureGuideUrl,
      icon: BookOpenText,
      external: true,
    });
  }
  more.push({
    title: t("sidebar.changelog"),
    href: selfHostMode ? SELF_HOST_RELEASES_PATH : marketingChangelogUrl,
    icon: Megaphone,
    external: !selfHostMode,
  });
  if (isAdmin === true) {
    more.push({ title: t("header.admin"), href: ROUTES.ADMIN, icon: ShieldCheck });
  }

  return [
    { id: "main", items: [{ title: t("sidebar.home"), href: ROUTES.HOME, icon: House }] },
    { id: "create", title: t("sidebar.groups.create"), items: create },
    {
      id: "library",
      title: t("sidebar.groups.library"),
      items: [
        { title: t("sidebar.brandKits"), href: ROUTES.BRAND_KITS, icon: Palette },
        { title: t("sidebar.assets"), href: ROUTES.ASSETS, icon: FolderSimple },
        { title: t("sidebar.moodboards"), href: ROUTES.MOODBOARDS, icon: ImagesSquare },
      ],
    },
    { id: "more", items: more },
  ];
}

/** Whether a sidebar item is the current page (Home only matches exactly). */
export function isSidebarItemActive(item: SidebarNavItem, pathname: string): boolean {
  if (item.external === true) return false;
  if (item.href === ROUTES.HOME) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
