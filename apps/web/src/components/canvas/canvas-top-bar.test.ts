import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

type Element = { type: unknown; props: Record<string, unknown> & { children?: unknown } };

const OwnerReviewControls = () => null;
const PublishModal = () => null;

function renderTopBar(selfHostMode: boolean) {
  const module = { exports: {} as { CanvasTopBar: (props: object) => Element } };
  const jsx = (type: unknown, props: Element["props"]) => ({ type, props });
  const noop = () => null;
  const dependencies: Record<string, unknown> = {
    react: { useState: (value: unknown) => [value, noop] },
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    "react-i18next": { useTranslation: () => ({ t: (key: string) => key }) },
    "@phosphor-icons/react": {},
    "@/env": { env: { VITE_SELF_HOST_MODE: false } },
    "@/components/review/owner-review-controls": { OwnerReviewControls },
    "@/components/ui/overlay-layer": { OverlayLayer: { Provider: "layer" } },
    "@/lib/utils": { cn: noop },
    "@/stores/use-agent-store": {
      useAgentStore: (select: (state: object) => unknown) =>
        select({ isOpen: false, agentPanelSide: "right" }),
    },
    "@/stores/use-canvas-rail-store": { useCanvasRailStore: noop },
    "./canvas-agent-launcher": {},
    "./canvas-page-tabs": {},
    "./canvas-project-menu": {},
    "./canvas-top-bar-parts": { TopBarEnd: "end", TopBarPill: "pill", TopBarStart: "start" },
    "./publish-modal": { PublishModal },
  };
  runInNewContext(
    transformSync(readFileSync(new URL("./canvas-top-bar.tsx", import.meta.url), "utf8"), {
      format: "cjs",
      jsx: "automatic",
      loader: "tsx",
    }).code,
    { module, exports: module.exports, require: (name: string) => dependencies[name] },
  );

  const elements: Element[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const element = node as Element;
    elements.push(element);
    walk(element.props.children);
  };
  walk(module.exports.CanvasTopBar({ projectId: "project", selfHostMode }));
  return elements;
}

test("publishing to Explore is offered only on the hosted product", () => {
  for (const selfHostMode of [false, true]) {
    const elements = renderTopBar(selfHostMode);
    const review = elements.find((element) => element.type === OwnerReviewControls);
    assert.equal(review?.props.projectId, "project");
    assert.equal(typeof review?.props.onPublishToExplore === "function", !selfHostMode);
    assert.equal(
      elements.some((element) => element.type === PublishModal),
      !selfHostMode,
    );
  }
});
