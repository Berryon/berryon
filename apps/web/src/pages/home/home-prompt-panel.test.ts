import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as shared from "@repo/shared";
import { transformSync } from "esbuild";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import type { HomePromptPanel } from "./home-prompt-panel";

const source = readFileSync(resolve(import.meta.dirname, "./home-prompt-panel.tsx"), "utf8");

test("home prompt panel keeps the composer clean without a featured model strip", () => {
  assert.doesNotMatch(source, /FEATURED_MODELS/);
  assert.doesNotMatch(source, /home\.poweredBy/);
  assert.match(source, /home\.brandKitIntro\.label/);
  assert.match(source, /to=\{ROUTES\.BRAND_KITS\}/);
});

type PanelProps = Parameters<typeof HomePromptPanel>[0];
type Element = React.ReactElement<Record<string, unknown>>;
const HomePromptEditor = () => null;
const BerryonLoader = () => null;
const noop = () => {};

function loadPanel(label: string) {
  const module = { exports: {} as { HomePromptPanel: typeof HomePromptPanel } };
  const dependencies: Record<string, unknown> = {
    "@repo/shared": shared,
    react: {
      ...React,
      useCallback: (callback: unknown) => callback,
      useState: (initial: unknown) => [initial, noop],
    },
    "react/jsx-runtime": jsxRuntime,
    "react-i18next": {
      useTranslation: () => ({ t: (key: string) => (key === "home.create" ? label : key) }),
    },
    "react-router": { Link: () => null },
    "@phosphor-icons/react": {
      ArrowRightIcon: () => null,
      ArrowUp: () => null,
      ImageSquare: () => null,
      PaletteIcon: () => null,
    },
    "@/components/canvas/reference-image-stack": { ReferenceImageStack: () => null },
    "@/components/common/berryon-loader": { BerryonLoader },
    "@/lib/routes": { ROUTES: { BRAND_KITS: "/brand-kits" } },
    "./home-prompt-editor": { HomePromptEditor },
  };
  runInNewContext(transformSync(source, { loader: "tsx", format: "cjs", jsx: "automatic" }).code, {
    module,
    require: (name: string) => {
      assert.ok(name in dependencies, `Unexpected component dependency: ${name}`);
      return dependencies[name];
    },
  });
  return module.exports.HomePromptPanel;
}

function elements(node: React.ReactNode): Element[] {
  return React.Children.toArray(node).flatMap((child) => {
    if (!React.isValidElement<Record<string, unknown>>(child)) return [];
    return [child, ...elements(child.props.children as React.ReactNode)];
  });
}

function directChildren(node: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(node).flatMap((child) =>
    React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment
      ? directChildren(child.props.children)
      : [child],
  );
}

function textContent(node: React.ReactNode): string {
  return React.Children.toArray(node)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") return String(child);
      return React.isValidElement<{ children?: React.ReactNode }>(child)
        ? textContent(child.props.children)
        : "";
    })
    .join("");
}

for (const label of ["Create", "创建"]) {
  test(`home create label ${label} has a host boundary and preserves submission states`, () => {
    const Panel = loadPanel(label);
    let calls = 0;
    const props: PanelProps = {
      currentPrompt: "Draw a paper bird",
      setCurrentPrompt: noop,
      isCreating: false,
      onCreate: () => calls++,
      referenceFiles: [],
      onPickReferenceFile: noop,
      onReferenceFilesDrop: noop,
      onRemoveReferenceFile: noop,
      selectedSkill: null,
      onSkillChange: noop,
    };
    const cases: Array<{ changes: Partial<PanelProps>; enabled: boolean }> = [
      { changes: {}, enabled: true },
      { changes: { currentPrompt: "   " }, enabled: false },
      {
        changes: { currentPrompt: "", selectedSkill: { skillId: "poster", title: "Poster" } },
        enabled: true,
      },
      ...[
        "retro-geometric-poster-maker",
        "big-head-photo-maker",
        "ai-80s-style",
        "photo-to-crayon",
      ].flatMap((skillId) =>
        [0, 1, 2].map((count) => ({
          changes: {
            selectedSkill: { skillId, title: skillId },
            referenceFiles: Array.from({ length: count }, (_, i) => ({
              id: String(i),
              previewUrl: `blob:${i}`,
              status: "ready" as const,
            })),
          },
          enabled: skillId === "photo-to-crayon" || count === 1,
        })),
      ),
      {
        changes: {
          selectedSkill: { skillId: "ai-80s-style", title: "80s" },
          currentPrompt: "How does this style work?",
        },
        enabled: true,
      },
      ...(["ready", "uploading", "failed"] as const).map((status) => ({
        changes: {
          currentPrompt: status === "ready" ? "" : props.currentPrompt,
          referenceFiles: [{ id: "reference", previewUrl: "blob:reference", status }],
        },
        enabled: status === "ready",
      })),
      { changes: { isCreating: true }, enabled: false },
    ];
    for (const { changes, enabled } of cases) {
      const current = { ...props, ...changes };
      const tree = elements(Panel(current));
      const button = tree.find(
        (node) => node.type === "button" && node.props["aria-label"] === label,
      );
      assert.ok(button, "create button keeps its localized accessible name");
      assert.equal(button.props.disabled, !enabled);
      assert.equal(button.props.onClick, props.onCreate);
      if (enabled) (button.props.onClick as () => void)();
      const composer = tree.find((node) => node.props["aria-busy"] !== undefined);
      assert.ok(composer);
      assert.equal(composer.props["aria-busy"], current.isCreating);
      assert.equal(composer.props.inert, current.isCreating);
      const editor = tree.find((node) => node.type === HomePromptEditor);
      assert.ok(editor);
      assert.equal(editor.props.disabled, current.isCreating);
      assert.equal(editor.props.canSubmit, enabled);
      assert.equal(editor.props.onSubmit, props.onCreate);
      const children = button.props.children as React.ReactNode;
      if (current.isCreating) {
        assert.ok(
          elements(children).some(
            (node) => node.type === BerryonLoader && node.props.size === "inline",
          ),
        );
      } else {
        assert.equal(textContent(children), label);
        // Fragments do not protect translated text from React's native child removal.
        const direct = directChildren(children);
        assert.ok(
          direct.some(
            (node) =>
              React.isValidElement(node) &&
              typeof node.type === "string" &&
              textContent(node) === label,
          ),
          "the translated create label needs a React-owned host element",
        );
        assert.ok(!direct.some((node) => typeof node === "string" && node.includes(label)));
      }
    }
    assert.equal(calls, cases.filter(({ enabled }) => enabled).length);
  });
}
