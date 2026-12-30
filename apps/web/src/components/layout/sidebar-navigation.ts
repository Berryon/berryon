import {
  BookOpen,
  FolderSimple,
  House,
  type Icon,
  Images,
  MagicWand,
  SquaresFour,
  Swatches,
} from "@phosphor-icons/react";
import { ROUTES } from "@/lib/routes";

type SidebarItemId =
  | "home"
  | "studio"
  | "examples"
  | "design-canvas"
  | "video-flow"
  | "assets"
  | "brand-kits"
  | "moodboards"
  | "tools";

export interface SidebarNavItem {
  id: SidebarItemId;
  title: string;
  href: string;
  icon: Icon | "design" | "video";
  public?: boolean;
  outsideRouter?: boolean;
}

interface SidebarNavGroup {
  id: "main" | "canvases" | "library";
  title?: string;
  items: SidebarNavItem[];
}

type SidebarLabelKey =
  | "sidebar.home"
  | "sidebar.studio"
  | "sidebar.examples"
  | "sidebar.canvases"
  | "sidebar.design"
  | "sidebar.video"
  | "sidebar.assets"
  | "sidebar.brandKits"
  | "sidebar.moodboards"
  | "sidebar.tools";

export function buildSidebarNavGroups({
  t,
  canUseVideo,
  selfHostMode,
  studioHref = ROUTES.HOME,
}: {
  t: (key: SidebarLabelKey) => string;
  canUseVideo: boolean;
  selfHostMode: boolean;
  studioHref?: string;
}): SidebarNavGroup[] {
  const ownHome = studioHref !== ROUTES.HOME;
  const main: SidebarNavItem[] = [
    { id: "studio", title: t("sidebar.studio"), href: studioHref, icon: Images, public: true },
  ];
  if (ownHome)
    main.unshift({
      id: "home",
      title: t("sidebar.home"),
      href: ROUTES.HOME,
      icon: House,
      public: true,
    });
  if (selfHostMode)
    main.push({
      id: "examples",
      title: t("sidebar.examples"),
      href: "/examples/",
      icon: BookOpen,
      public: true,
      outsideRouter: true,
    });

  const canvases: SidebarNavItem[] = [
    {
      id: "design-canvas",
      title: t("sidebar.design"),
      href: ROUTES.PROJECTS,
      icon: "design",
    },
  ];
  if (canUseVideo)
    canvases.push({
      id: "video-flow",
      title: t("sidebar.video"),
      href: ROUTES.FLOW_SHOWCASES,
      icon: "video",
    });

  const library: SidebarNavItem[] = [
    { id: "assets", title: t("sidebar.assets"), href: ROUTES.ASSETS, icon: FolderSimple },
    { id: "brand-kits", title: t("sidebar.brandKits"), href: ROUTES.BRAND_KITS, icon: Swatches },
    {
      id: "moodboards",
      title: t("sidebar.moodboards"),
      href: ROUTES.MOODBOARDS,
      icon: SquaresFour,
    },
  ];
  if (!ownHome)
    library.push({ id: "tools", title: t("sidebar.tools"), href: ROUTES.TOOLS, icon: MagicWand });

  return [
    { id: "main", items: main },
    { id: "canvases", title: t("sidebar.canvases"), items: canvases },
    { id: "library", items: library },
  ];
}

export function isSidebarItemActive(href: string, pathname: string): boolean {
  return pathname === href || (href !== ROUTES.HOME && pathname.startsWith(`${href}/`));
}
