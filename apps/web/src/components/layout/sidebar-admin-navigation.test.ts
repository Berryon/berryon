import assert from "node:assert/strict";
import test from "node:test";
import { ROUTES } from "@/lib/routes";
import { buildAdminSidebarNavItems } from "./sidebar-admin-navigation";

const titles = { title: "Admin", nodeCanvasTitle: "Node canvas" };

test("non-admins get no admin navigation, including the node canvas link", () => {
  assert.deepEqual(buildAdminSidebarNavItems({ isAdmin: false, ...titles }), []);
  assert.deepEqual(buildAdminSidebarNavItems({ isAdmin: undefined, ...titles }), []);
});

test("admins get the node canvas gallery and the admin console", () => {
  assert.deepEqual(
    buildAdminSidebarNavItems({ isAdmin: true, ...titles }).map(({ title, href }) => ({
      title,
      href,
    })),
    [
      { title: "Node canvas", href: ROUTES.FLOW_SHOWCASES },
      { title: "Admin", href: ROUTES.ADMIN },
    ],
  );
});
