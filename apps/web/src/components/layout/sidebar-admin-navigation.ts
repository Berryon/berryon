import type { Icon } from "@phosphor-icons/react";
import { ShieldCheck, TreeStructure } from "@phosphor-icons/react";
import { ROUTES } from "@/lib/routes";

export interface SidebarNavItem {
  title: string;
  href: string;
  icon: Icon;
  external?: boolean;
}

interface BuildAdminSidebarNavItemsOptions {
  isAdmin?: boolean;
  title: string;
  nodeCanvasTitle: string;
}

export function buildAdminSidebarNavItems({
  isAdmin,
  title,
  nodeCanvasTitle,
}: BuildAdminSidebarNavItemsOptions): SidebarNavItem[] {
  if (isAdmin !== true) return [];

  return [
    { title: nodeCanvasTitle, href: ROUTES.FLOW_SHOWCASES, icon: TreeStructure },
    { title, href: ROUTES.ADMIN, icon: ShieldCheck },
  ];
}
