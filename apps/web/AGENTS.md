# Focused tests

Run `pnpm --filter @repo/web test:run <file, directory or quoted glob>...`. Pass related paths in one command so they share processes. Avoid calling `node --test` directly: it starts one process per file.

To run only the tests a change can affect, pass changed files relative to the repo root: `pnpm --filter @repo/web test:run --related <files>...`. Add `--list` to print the selection. Tests that read files always run, and unexplained changes run everything.

# Interaction changes

- Use shared overlay primitives in `src/components/ui` for workspace dialogs, sheets, menus and pickers. For a custom layer, pass a numeric `style.zIndex` so nested portals can inherit it. When a menu opens another picker, use `handoffScope` and `onSelectAfterClose` as described in `docs/UI_COMPONENT_GUIDELINES.md`.
- Give Escape to the top layer. Respect handled events, text inputs, `isComposingKey` and key repeats. Run keyboard and pointer commands against the same explicit target.
- Keep editable text as typed until submission. Merge asynchronous updates only into untouched fields. Check that an async result still belongs to the active project, page and item before applying it.
- Cover state transitions with focused tests. For portal, pointer and keyboard changes, verify the observable outcome with real clicks and keys in `apps/web/scripts/check-interactions.mjs`. Use synthetic data. From the repo root run `NODE_ENV=production pnpm --filter @repo/web build:bundle` followed by `pnpm --filter @repo/web test:interactions`. The browser test uses Chrome or Playwright Chromium and intercepts requests locally. A failure writes `artifacts/interactions/trace.zip`.

## Model launches

Use [berryon-model-launch](../../.agents/skills/berryon-model-launch/SKILL.md) when adding or reviewing an image or video model. Verify both canvases, pricing and provider support. Give each launch a dedicated model page and an explicit campaign covering every family member. In Cloud, check all four public locales, indexability, galleries and bilingual changelog links.

## Self-hosted skills

Keep the shared runtime independent of hosted catalogs, campaign copy, recipes and media. Use neutral fixtures in tests. The bundled examples use local artwork in `public/examples`. For a custom installation, declare IDs in `packages/shared/src/schemas/skill-catalog.ts`, register effects in `apps/api/src/routes/agent/style-catalog.ts` or trusted deliverables in `apps/api/src/routes/agent/deliverable-skills/`, and provide labels in `src/locales/{en,zh-CN}/skill-catalog.ts`. Skill picker artwork in `src/pages/home/home-skills.ts` uses the same IDs. A skill does not require a public landing page.

## Create home and Studio

`/app` is Studio. `src/components/studio` holds the only copy of the composer, history and detail dialog, and `src/pages/home` supplies the welcome state and recent projects. Keep templates and style catalogs out of this repository. A deployment that has its own templates replaces `src/components/studio/studio-extension.ts`, so shared Studio code must work with `studioExtension` set to `null`. Self-hosted builds show no prices, refunds or balance wording.
