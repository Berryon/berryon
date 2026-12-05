import type { Icon } from "@phosphor-icons/react";
import { ShieldCheck } from "@phosphor-icons/react";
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
}

export function buildAdminSidebarNavItems({
  isAdmin,
  title,
}: BuildAdminSidebarNavItemsOptions): SidebarNavItem[] {
  if (isAdmin !== true) return [];

  return [{ title, href: ROUTES.ADMIN, icon: ShieldCheck }];
}
