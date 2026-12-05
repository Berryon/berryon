# UI Component Guidelines

Design-system context for Berryon's product and public surfaces. Read this before adding or
changing an interactive control; the local guides (`apps/web/AGENTS.md`) stay short and point here
for the full rules.

## Source of truth

- Shared primitives live in `apps/web/src/components/ui` (shadcn/ui + Radix UI).
- Styling uses Berryon semantic tokens (`bg-card`, `text-muted-foreground`, `border-border`, …), not
  raw Tailwind palette colors.
- Public and marketing surfaces use the light Marketing theme and `src/marketing.css`; the app
  workspace uses the dark Void theme. Do not mix the two on one surface.

## Marketing theme color

Public pages carry the brand accent; the app workspace stays monochrome on purpose. The color comes
from existing brand assets (logo amber + footer gradient), not a new palette.

| Token (`.marketing` scope) | Value | Use |
| --- | --- | --- |
| `--marketing-accent` | amber `33 65% 38%` | ticks, active markers, borders on dark cards |
| `--marketing-accent-strong` | `30 72% 30%` | accent **text** (must stay ≥4.5:1 on `--background`) |
| `--marketing-accent-soft` | `38 85% 92%` | badge/chip backgrounds |
| `--marketing-accent-border` | `35 60% 74%` | featured-card outlines, chip borders |
| `--marketing-cool` | slate `212 30% 38%` | secondary glow only |
| `--marketing-glow` | `38 80% 62%` | `main::before` paper-light gradient |

Rules:

- `--primary` (black) stays the action color. Accent marks attention and value; it never replaces a
  primary CTA fill, and body copy keeps neutral colors.
- Wide-tracking muted eyebrows are recolored globally inside `main`; new surfaces follow the same
  `uppercase tracking-[0.18em] text-muted-foreground` convention instead of hard-coding gold.
- Accent tokens only exist on `.marketing`; never use `text-marketing-*` inside the app/Void theme.
- Cover the accent area with restraint (well under ~10% of the viewport) and verify in en + zh-CN
  screenshots, desktop and mobile.

## Selects: never a raw `<select>` on public/marketing surfaces

Native `<select>` hands the caret and dropdown to the browser: Chrome draws the caret ~8px from the
right border, each page then guesses its own height/padding/radius, and the result reads as
unstyled. The fix is one shared control, not per-page CSS.

| Rule | Detail |
| --- | --- |
| Component | `MarketingSelect` from `@/components/ui/marketing-select` |
| Trigger tokens | 44px height (`h-11`), 16px horizontal inset (`px-4`), 12px radius (`rounded-xl`), `text-sm` |
| Caret | The shared `SelectTrigger` reserves a 16px caret inset (`pl-3 pr-4`) and renders the icon with `shrink-0`; never re-add a native form control next to it |
| SSR | The trigger label is rendered from `options`, so prerendered pages keep the selected text |
| Native `<select>` | Forbidden in `apps/web/marketing`, `apps/web/src/components/public`, `apps/web/src/pages/public` |

Example:

```tsx
<MarketingSelect
  id={`${page.slug}-model`}
  onValueChange={setModel}
  options={models.map((model) => ({ label: model.name, value: model.id }))}
  value={model}
/>
```

## Adding a new control

1. Check `apps/web/src/components/ui` first. Reuse the existing primitive; do not hand-roll a
   `button`/`div` replacement.
2. If the primitive is missing, add the matching shadcn/Radix component under
   `apps/web/src/components/ui` and style it with semantic tokens.
3. If a public surface needs different tokens from the app, add a thin wrapper next to the
   primitive (the way `MarketingSelect` wraps `Select`) instead of overriding classes at call
   sites.
4. Wire labels with `htmlFor` + `id`; keep keyboard, focus, disabled, and ARIA behavior from the
   primitive.
5. Verify visually (screenshots) on the surface you touched, not only in unit tests.

## Enforcement

- `apps/web/src/components/ui/public-select-usage.test.ts` fails if a raw `<select>` returns to a
  public/marketing surface or the shared trigger tokens drift.
- `pnpm check:ui-primitives` (root) is a repo-level guard for the same rules and for missing
  primitive files; `scripts/ci-check.mjs` runs it for any Web change, and `pnpm quality` runs it in
  the full suite.
- Biome a11y rules (`noLabelWithoutControl`, etc.) still apply to labels around custom controls.

Run both before shipping a surface change:

```bash
pnpm check:ui-primitives
cd apps/web && pnpm exec node --import tsx --test --test-force-exit \
  src/components/ui/public-select-usage.test.ts
```

## Regression note

A merged fix can be silently reverted by a stale worktree commit that rewrites its tree on top of
`main` (Berryon had exactly this happen to the select migration: `marketing-select.tsx` and its
guard test were deleted by a feature commit whose parent already contained them). When a PR touches
these shared primitives unexpectedly, or when a page regresses, re-run the checks above and verify
the deployed surface instead of trusting the earlier merge.

## Workspace visual system (Void)

The app workspace is black/white/gray, content-forward, with a cinematic workstation feel. Public
pages keep the light Marketing theme above; do not impose workspace dark surfaces or compact
layouts on them.

- Semantic tokens only: `bg-card`, `bg-muted`, `bg-background`, `text-foreground`,
  `text-muted-foreground`, `border-border`, `bg-primary`, `text-primary-foreground`. No hardcoded
  gray utilities or colored surfaces such as `bg-blue-500`; colored text only for
  `text-destructive` or narrow semantic status exceptions.
- Buttons are solid fills, not gradients. Inputs and textareas need `bg-background`. Use
  `text-primary-foreground`, not `text-white`, on `bg-primary`.
- Canvas shapes use a 12px radius (`rounded-xl`); custom shapes use `ShapeContainer`, and shape
  cards use `bg-surface` to separate from the canvas background.
- Keep panels compact, dense, and quiet. Use restrained dark glass, thin borders, and subtle depth
  only when it improves hierarchy. Content should be the strongest color on the canvas.
- Avoid unnecessary secondary labels and descriptions; let the layout do the explaining. Avoid
  oversized utility-panel headings, marketing cards for tool menus, playful/bubbly UI, and dominant
  colorful surfaces.
- Ongoing Agent status text uses the shared `Shimmer` with specific phase labels. Stop it for
  completed, failed, or cancelled states; do not pair it with a spinner. Keep measurable progress
  bars and respect reduced motion through the shared styles.
