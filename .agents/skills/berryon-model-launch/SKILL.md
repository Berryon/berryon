---
name: berryon-model-launch
description: Implement or review a Berryon image or video model launch across shared contracts, pricing, providers, both canvases, release campaigns and Cloud public pages.
---

# Berryon model launch

Use repository-relative paths below. Establish which checkout is in scope. Cloud has both the `.upstream-sync-sha` marker and a `generation-runtime` workspace under `apps`. For upstream-only work, record pending Cloud checks for the integration owner.

## 1. Confirm the contract

- [ ] Record the exact supplier model and endpoints for each input mode. Compare documented limits and sample requests with available provider responses. Call out unverified combinations and any paid probes that still need authorization.
- [ ] Identify the internal ID, family, supported providers, defaults and launch date. Keep existing IDs stable for saved projects and retries.

## 2. Register capabilities and validate requests

- [ ] Update `packages/shared/src/schemas/generation-model.ts`, `schemas/ai-image.ts` under the same source root, and `config/model-registry.ts`. Match keys to literal IDs in the correct modality.
- [ ] Exercise supported and rejected sizes, quality, ratios, durations, batch counts, first/last frames, references and mixed inputs. Verify limits agree across public, task and provider request schemas.

## 3. Verify prices and approvals

- [ ] Bind the profile in `model-pricing-map.ts`. Compare `pricing-profiles.ts`, `lib/quote.ts` and any `supplier-pricing-catalog.ts` rows against list rates and invoice ceilings. Test auto size, every bucket boundary, fallback durations, reference allowances and input seconds. Keep integer micro-USD through settlement.
- [ ] Check supplier estimates, Cloud markup, zero self-host reservations, approval caps, price changes, retry and idempotent replay. Confirm a rejected quote creates no debit and a replay preserves the original one.

## 4. Trace provider execution

- [ ] Check API routing, credentials, paused models, request mapping, moderation, asset access, immutable execution specs and workflow capabilities. Follow submit, poll, cancel, retry, result persistence and refund paths.
- [ ] In Cloud, verify the runtime accepts the same provider and payload. Compare actual output counts, costs and settlement receipts where authorized.

## 5. Exercise both canvases

- [ ] Verify model name, icon, description and NEW badge. Compare Design picker, floating bar and direct chat with Flow composer, connected references, group preflight and batch queue.
- [ ] Change settings and references during confirmation. Check the displayed amount, submitted payload and `approvedMicroUsd` together. Verify stale approvals require reconfirmation. Check Agent tool choices and unavailable providers.

## 6. Own the launch and navigation

- [ ] Register one canonical single-segment slug in `modelPageRoutes` and `STATIC_MARKETING_PATHS`. Check header, footer and localized links. Avoid generator presets, hubs and changelog URLs.
- [ ] Add a unique `RELEASE_CAMPAIGNS` entry with the same `href`, launch timestamp, positive `activeDays` and labels in en, zh-CN, ja and ko. For shared pages, list every same-modality member including the primary in `modelIds`. Keep the historical exception set fixed. Test launch and expiry.

## 7. Build the Cloud landing page

- [ ] Register the slug in `apps/web/public-routes.ts` for English and all three localized routes. Export an indexable handle from its `src/pages/public` module. Check preview and noindex lists, canonical URLs, hreflang, metadata, sitemap and generated HTML.
- [ ] Verify the generator opens with the intended model and supported controls. Validate creator galleries, media attribution, posters and examples against real capabilities.

## 8. Publishable launch notes

- [ ] In Cloud, add a versioned entry under the web app’s `marketing/data/changelog-entries` directory. Include the English campaign label in the title, a Chinese title and a valid date no earlier than seven days before launch.
- [ ] Link the model page in English and its `/zh-CN` counterpart in Chinese using visible Markdown links outside code fences. Verify both render and resolve.

## 9. Verify and hand off

- [ ] Run focused unit and property tests, package typechecks, Biome, `pnpm check:invariants`, `node --import tsx --test scripts/check-repo-invariants.test.ts` and `node --test scripts/ci.test.mjs`. Check that launch inputs select the web build.
- [ ] Within scope, run the web build, Cloud postbuild and gallery checks, browser interactions and isolated database regressions. Record the tested revision, results, unverified paths and deployment status separately. Keep publication and deployment within the requested scope.
