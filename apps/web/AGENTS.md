# Interaction changes

- Use shared overlay primitives in `src/components/ui` for workspace dialogs, sheets, menus and pickers. For a custom layer, pass a numeric `style.zIndex` so nested portals can inherit it. When a menu opens another picker, use `handoffScope` and `onSelectAfterClose` as described in `docs/UI_COMPONENT_GUIDELINES.md`.
- Give Escape to the top layer. Respect handled events, text inputs, `isComposingKey` and key repeats. Run keyboard and pointer commands against the same explicit target.
- Keep editable text as typed until submission. Merge asynchronous updates only into untouched fields. Check that an async result still belongs to the active project, page and item before applying it.
- Cover state transitions with focused tests. For portal, pointer and keyboard changes, verify the observable outcome with real clicks and keys in `apps/web/scripts/check-interactions.mjs`. Use synthetic data. From the repo root run `NODE_ENV=production pnpm --filter @repo/web build:bundle` followed by `pnpm --filter @repo/web test:interactions`. The browser test uses Chrome or Playwright Chromium and intercepts requests locally. A failure writes `artifacts/interactions/trace.zip`.

## Model launches

Use [berryon-model-launch](../../.agents/skills/berryon-model-launch/SKILL.md) when adding or reviewing an image or video model. Verify both canvases, pricing and provider support. Give each launch a dedicated model page and an explicit campaign covering every family member. In Cloud, check all four public locales, indexability, galleries and bilingual changelog links.

## Poster skills

When adding a poster skill, align its ID in `packages/shared/src/schemas/agent-skills.ts`, API recipe and registry in `apps/api/src/routes/agent/`, and Web catalog, route and style category in `src/site/`. From the repo root, run `corepack pnpm@12.5.1 --filter @repo/web test:run src/site/data/poster-styles.test.ts` to check localized copy, sample assets, navigation and the Agent brief handoff.
