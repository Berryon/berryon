---
name: berryon-model-launch
description: Implement or review a Berryon image or video model launch across shared contracts, pricing, providers, Studio, the Design and Flow canvases, release campaigns and Cloud public pages.
---

# Berryon model launch

Use repository-relative paths below. Establish which checkout is in scope. Cloud has both the `.upstream-sync-sha` marker and a `generation-runtime` workspace under `apps`. For upstream-only work, record pending Cloud checks for the integration owner.

## 0. Choose the model

- [ ] Compare the registry with the live supplier lists: `https://api.fal.ai/v1/models` and `https://docs.apimart.ai/llms.txt`. Read APIMart list prices from `https://api.apimart.ai/api/pricing/model?model=<id>`. Ignore temporary discounts.
- [ ] Use APIMart when it offers the model. Workflow capabilities accept ordinary video generation through APIMart only, so a video model that exists only on fal needs a new runtime route first.
- [ ] Prefer a model that adds a price tier, a capability or a quality level the registry lacks. State which existing model it replaces or sits beside.
- [ ] Recheck registry comments that say a supplier lacks a model. Moving an existing model to another supplier is a routing and pricing change, not a launch.
- [ ] Use a built-in definition by default. The dynamic video catalog covers only the APIMart Seedance text-to-video protocol, and Studio does not list catalog models.

## 1. Confirm the contract

- [ ] Record the exact supplier model and endpoints for each input mode. Compare documented limits and sample requests with available provider responses. Call out unverified combinations and any paid probes that still need authorization.
- [ ] Identify the internal ID, family, supported providers, defaults and launch date. Keep existing IDs stable for saved projects and retries.

## 2. Register capabilities and validate requests

- [ ] Update `packages/shared/src/schemas/generation-model.ts`, `schemas/ai-image.ts` under the same source root, and `config/model-registry.ts`. Match keys to literal IDs in the correct modality. For a video model with more than two reference images, set `publicMaxReferenceImages`, because Studio and public pages otherwise allow two.
- [ ] Exercise supported and rejected sizes, quality, ratios, durations, batch counts, first/last frames, references and mixed inputs. Verify limits agree across public, task and provider request schemas.

## 3. Verify prices and approvals

- [ ] Bind the profile in `model-pricing-map.ts`. Compare `pricing-profiles.ts`, `lib/quote.ts` and any `supplier-pricing-catalog.ts` rows against list rates and invoice ceilings. Test auto size, every bucket boundary, fallback durations, reference allowances and input seconds. Keep integer micro-USD through settlement.
- [ ] Check supplier estimates, Cloud markup, zero self-host reservations, approval caps, price changes, retry and idempotent replay. Confirm a rejected quote creates no debit and a replay preserves the original one.

## 4. Trace provider execution

- [ ] Check API routing, credentials, paused models, request mapping, moderation, asset access, immutable execution specs and workflow capabilities. Follow submit, poll, cancel, retry, result persistence and refund paths.
- [ ] In Cloud, verify the runtime accepts the same provider and payload. Compare actual output counts, costs and settlement receipts where authorized.

## 5. Exercise all three workspaces

The registry adds the model to every picker. These entries are separate:

- [ ] Add the model to `apps/web/src/lib/model-icons.ts`. Typecheck fails when a registered model has no entry.
- [ ] Check `STORYBOARD_VIDEO_MODELS` in the storyboard floating bar and the video keywords in `apps/api/src/routes/agent/tool-search.ts`. Both are hand-written lists, and nothing fails when they miss a model.
- [ ] Check defaults. The first video model in the registry is the Design default, and the lowest `order` is the Studio default. Change either one only on purpose.

Studio (the shared composer in the web app's `src/components/studio` directory):

- [ ] Add the model to `VIDEO_MODEL_META` or `IMAGE_MODEL_META` in `studio-models.ts`: short name, accent, group, order, badge, tagline and defaults in both languages. Typecheck fails when an entry is missing, and the tests reject defaults the model does not support.
- [ ] Run `studio-models.test.ts`. It builds payloads for every model and mode. For an image page with its own tool slug, update `MODEL_PAGE_SLUGS` in `studio-source.ts` and its test.
- [ ] Check text, frame and reference modes, the quoted price, the submitted payload, the result card, Remix and a restored draft. Open Studio from the landing page and confirm it keeps the model and settings.
- [ ] Confirm the NEW badge appears in the Studio picker. It follows the same release campaign as the Design picker and expires with it.
- [ ] Leave video and image templates on their tested model. Changing a template model needs new samples and a price check.

Design and Flow:

- [ ] Verify model name, icon, description and NEW badge. Compare Design picker, floating bar and direct chat with Flow composer, connected references, group preflight and batch queue.
- [ ] Check that the Flow Agent lists the model with correct limits and price, and that approved groups finish on the server after the tab closes.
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

## 9. Land both repositories

- [ ] Merge the shared half upstream first: schemas, registry, pricing, API adapter, icons, Studio entry, copy and campaign.
- [ ] Prepare the Cloud half: runtime adapter, landing page, changelog, and the audit inventory, examples, baseline and parity in the `billing-audit` scripts. The sync checks fail when one of these is missing.
- [ ] Repeat the route in the Cloud copies of `marketing-routes.ts` and its test, and add the page to the curated models in `navigation.ts`. The sync skips these files.
- [ ] Put the sync and the Cloud half in one pull request from its own branch. Create the sync commits with the `sync-upstream.mjs` script. The automatic sync overwrites its own branch, so do not add commits there.
- [ ] Publish only after the sync merges, then run one real generation in each workspace where paid runs are authorized. Compare the supplier charge with the quote.

## 10. Verify and hand off

- [ ] Run focused unit and property tests, package typechecks, Biome, `pnpm check:invariants`, `node --import tsx --test scripts/check-repo-invariants.test.ts` and `node --test scripts/ci.test.mjs`. Check that launch inputs select the web build.
- [ ] Within scope, run the web build, Cloud postbuild and gallery checks, browser interactions and isolated database regressions. Record the tested revision, results, unverified paths and deployment status separately. Keep publication and deployment within the requested scope.
