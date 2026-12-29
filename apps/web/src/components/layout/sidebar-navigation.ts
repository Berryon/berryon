import { ROUTES } from "@/lib/routes";
import type { SidebarIconName } from "./sidebar-icon";

export interface SidebarNavItem {
  title: string;
  href: string;
  icon: SidebarIconName;
  badge?: string;
  outsideRouter?: boolean;
}

interface SidebarNavGroup {
  id: "main" | "workspaces" | "library";
  title?: string;
  items: SidebarNavItem[];
}

type SidebarLabelKey =
  | "sidebar.home"
  | "sidebar.create"
  | "sidebar.tools"
  | "sidebar.explore"
  | "sidebar.examples"
  | "sidebar.groups.workspaces"
  | "sidebar.design"
  | "sidebar.video"
  | "sidebar.betaLabel"
  | "sidebar.groups.library"
  | "sidebar.brandKits"
  | "sidebar.assets"
  | "sidebar.moodboards";

export function buildSidebarNavGroups({
  t,
  canUseVideo,
  selfHostMode,
}: {
  t: (key: SidebarLabelKey) => string;
  canUseVideo: boolean;
  selfHostMode: boolean;
}): SidebarNavGroup[] {
  const workspaces: SidebarNavItem[] = [
    { title: t("sidebar.design"), href: ROUTES.PROJECTS, icon: "design" },
  ];
  if (canUseVideo) {
    workspaces.push({
      title: t("sidebar.video"),
      href: ROUTES.FLOW_SHOWCASES,
      icon: "video",
      badge: t("sidebar.betaLabel"),
    });
  }
  return [
    {
      id: "main",
      items: [
        {
          title: t(selfHostMode ? "sidebar.create" : "sidebar.home"),
          href: ROUTES.HOME,
          icon: "home",
        },
        selfHostMode
          ? {
              title: t("sidebar.examples"),
              href: "/examples/",
              icon: "examples",
              outsideRouter: true,
            }
          : { title: t("sidebar.explore"), href: ROUTES.EXPLORE, icon: "explore" },
      ],
    },
    { id: "workspaces", title: t("sidebar.groups.workspaces"), items: workspaces },
    {
      id: "library",
      title: t("sidebar.groups.library"),
      items: [
        { title: t("sidebar.brandKits"), href: ROUTES.BRAND_KITS, icon: "brand-kits" },
        { title: t("sidebar.assets"), href: ROUTES.ASSETS, icon: "assets" },
        { title: t("sidebar.moodboards"), href: ROUTES.MOODBOARDS, icon: "moodboards" },
        { title: t("sidebar.tools"), href: ROUTES.TOOLS, icon: "tools" },
      ],
    },
  ];
}

export function isSidebarItemActive(href: string, pathname: string): boolean {
  return pathname === href || (href !== ROUTES.HOME && pathname.startsWith(`${href}/`));
}
