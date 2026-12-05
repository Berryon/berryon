import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { i18n, i18nReady } from "@/i18n";
import { SidebarRecentsList } from "./sidebar-recents";

test("keeps the five server-ordered projects and opens each in its editor", async () => {
  await i18nReady;
  await i18n.loadNamespaces("projects");
  const projects = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    name: `Board ${i}`,
    editorType: i === 1 ? "flow" : "canvas",
    thumbnail: i === 0 ? "https://img.berryon.ai/thumbs/board-0.webp" : null,
  }));
  const render = (rows: typeof projects) =>
    renderToStaticMarkup(
      <MemoryRouter>
        <SidebarRecentsList projects={rows} onNavigate={() => {}} />
      </MemoryRouter>,
    );
  const html = render(projects);
  assert.deepEqual(
    [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]),
    ["/projects", "/canvas/0", "/flows/1", "/canvas/2", "/canvas/3", "/canvas/4"],
  );
  assert.match(html, /Board 4/);
  assert.doesNotMatch(html, /Board 5/);
  assert.match(html, /thumbs\/board-0\.webp/);
  assert.equal(render([]), "");
});
