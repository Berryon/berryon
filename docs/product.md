# Berryon Product Overview

Berryon is an AI-powered infinite canvas AIGC workspace for designers. Users work on a spatial canvas where they can generate, compare, arrange, and refine visual assets through both direct controls and an AI agent chat.

**Product positioning:** Infinite-canvas AIGC tool for general designers. The canvas is the control surface; multi-model generation and AI Agent are the accelerators. Target: graphic designers, VI designers, brand designers, content designers, and creative professionals who need to generate, compare, organize, and iterate visual assets.

**Product roadmap:** See [`plans/2026-03-09-product-roadmap.md`](plans/2026-03-09-product-roadmap.md) for P0-P3 priorities.

**Agent Skills V1 (implemented; deployment status tracked separately):**
[`Product manual`](plans/2026-09-13-agent-skills-product.md) defines official effect Skills,
composer capsules, and Agent-first creation for new projects while preserving existing projects.
Track implementation separately in the [phased plan](plans/2026-09-13-agent-skills-implementation.md).

## Core Concepts

- **Canvas** — an infinite tldraw-based workspace per project, where all content lives as draggable, resizable shapes
- **Reference Card** — a custom shape type that bundles reusable visual direction, descriptions, tags, and reference images for consistent AI generation
- **Credits** — the internal currency consumed by AI operations (generation, inpainting, upscaling, video)
- **Agent** — an AI chat assistant (Claude) that can see the canvas and execute actions on it

## Pages & Navigation

| Page | Path | Purpose |
|------|------|---------|
| Marketing homepage | `https://berryon.ai/` | Public, prerendered React Router brand homepage |
| Pricing | `https://berryon.ai/pricing` | Public plan/credit comparison with authenticated checkout |
| Image Tools | `https://berryon.ai/image-tools` | Public browser utility and SEO tool route |
| Changelog | `https://berryon.ai/changelog` | Public product updates and model launch history |
| Login / Register | `/login`, `/register` | Authentication |
| Home | `https://berryon.ai/app` | App dashboard: quick-create via prompt, recent projects grid |
| Projects | `/projects` | Full project list |
| Settings | `/settings` | Legacy alias back to the app home; account and billing live in app surfaces |
| Admin | `/admin` | User management, credit grants, feedback review (email-gated) |
| Canvas | `/canvas/:id` | Full-screen canvas editor |

The repository now serves public pages and authenticated tools from the same React Router app on
`berryon.ai`; the dashboard lives at `/app`. Public pages are prerendered, while account and
canvas routes remain session-aware and non-indexable. `berryon.art` and `app.berryon.art` are legacy redirect hosts.
These are repository routing contracts, not a claim that the hosted cutover has been verified.
See `operations/berryon-ai-domain-migration.md` for separate artifact, live and Search Console checks.
App layouts: `PublicLayout` for auth pages, `AppLayout` for workspace navigation, and
`CanvasLayout` for the full-screen editor.

## Feature Inventory

### Dashboard (Home)

- **Prompt quick-create** — type a description, press Enter → new project opens with AI generation queued
- **Blank project** — dialog with name + optional description
- **Recent projects** — grid of last 6 projects with thumbnail from first image

### Canvas Editor

The canvas is the core workspace. It extends tldraw with custom shapes, overlays, and AI integrations.

#### Toolbar & Controls

- **Vertical toolbar** — standard tldraw tools (select, hand, draw, eraser, text, shapes)
- **Top bar** — back button, project name, save button, create reference card button
- **Floating Action Bar** — appears when an image/shape is selected; primary AI trigger
  - Text prompt textarea
  - Mode toggle: image / video
  - Settings popover (resolution, aspect ratio, count for images; aspect ratio, duration for video)
  - Model selector
  - Generate button with credit cost display
- **Floating Toolbar** — appears above selected image/video; offers copy, download, inpaint, upscale, info

#### AI Image Generation

Image models route through the shared registry to APIMart or fal.ai. The live catalog includes GPT
Image, Nano Banana, SeedDream, Flux, and Midjourney families; exact capabilities and credit quotes
come from `packages/shared`, not this document.

- Text-to-image and image-to-image (up to 14 reference images)
- Aspect ratios: auto, 1:1, 3:2, 2:3, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9
- Resolution tiers: 0.5K, 1K, 2K, 4K (credit multiplier scales with resolution)
- 1–4 images per request (model-dependent)
- Max 5 concurrent generation tasks

#### AI Inpainting

- Select an image → click Inpaint in floating toolbar
- Full-screen overlay with freehand brush (adjustable size, `[`/`]` shortcuts)
- Paint mask over region to regenerate → submit prompt → new image appears beside original
- APIMart GPT Image 2 official, native alpha-mask editing, medium quality / 1K tier
- Fixed 12 credits per task; queued execution, failure refund and refresh recovery use the shared task lifecycle

#### AI Image Upscaling

- Model: SeedVR2 through fal.ai
- 2x or 4x factor, max 17MP output
- Credits are quoted from input dimensions and scale factor

#### AI Video Generation

Video models route through APIMart. The live catalog includes Veo, Kling, Seedance, and Happy Horse;
exact durations, aspect ratios, resolutions, and credit quotes come from the shared registries.

- Text-to-video and image-to-video (one reference image)
- Duration: 4s, 6s, 8s
- Aspect ratios: 16:9, 9:16
- Inline playback: single-click to select, double-click to play

#### Reference Cards

Custom shape type for managing reusable visual references:
- Display mode: name, description, tags, up to 4 reference images
- Edit mode: inline form to edit name/description/tags, upload reference images
- Can be created via top bar button or through agent chat

#### Upload

- Drag-and-drop or paste images onto canvas
- Max 3 concurrent uploads
- 3-step presigned URL flow (request → PUT to R2 → confirm)
- Progress shown via placeholder shapes; cancel by deleting placeholder

#### Canvas Persistence

- Auto-save with 2-second debounce on user edits
- Immediate save after AI generation / upload completes
- Manual save: Cmd/Ctrl+S or Save button

### AI Agent Chat

A collapsible chat panel (bottom-right corner) powered by Claude:
- Canvas-aware: receives all shape data, reference cards, and current selection
- Multi-turn: agent can chain up to 20 turns per user message
- Streaming SSE responses with real-time action execution
- Persisted conversation history per project

Agent capabilities:
- Send text messages (always responds in Chinese)
- Create/update reference cards (with AI-generated reference images)
- Move, delete, select shapes
- Generate images and videos (server-side execution)
- Arrange/layout shapes in grid, row, column, or free patterns

### Settings

Four tabs:
- **Account** — display name edit, account deletion
- **Billing** — credit balance, purchase packages via Stripe, order history
- **Usage** — paginated credit transaction history with type labels
- **Referral** — unique referral code, friend count, credits earned, apply-a-code input

### Admin

Email-gated admin panel:
- Search and list users with credit balances
- Grant credits to any user (with reason)
- Review feedback submissions, update status, add notes

## Auth & Payments

### Authentication

- Session-based cookies via Better Auth
- OAuth: Google, GitHub (dynamically enabled based on configured credentials)
- Dev mode: `DEV_MOCK_SESSION=true` bypasses auth with a fixed test user
- Signup bonus: 100 permanent credits on registration; no daily credit rewards
- Public tool pages show examples before payment. First use prompts users without a prior
  credit purchase or active membership to buy a one-time credit pack; they can close the prompt
  and use their starter balance. Credit packs are the default pricing tab; explicit subscription
  choices and subscription-only feature gates remain available.

### Credit System

Credits are consumed by AI operations:

| Operation | Credits |
|-----------|---------|
| Image generation | 50–200 (varies by model + resolution) |
| Inpainting | 60 |
| Upscaling | 30 |
| Video generation | 200–400 (varies by model) |
| Agent image/video | same as direct generation |

Transaction types: `signup_bonus`, `purchase`, `generation`, `inpaint`, `upscale`, `video`, `admin_grant`, `referral`

### Credit Packages (One-Time)

| Package | Credits | Price |
|---------|---------|-------|
| Starter | 100 | $9.99 |
| Professional | 500 | $39.99 |
| Enterprise | 1500 | $99.99 |

### Subscription Tiers

| Tier | Price/mo | Monthly Credits | Max Projects | Max Resolution | Video | Concurrent Tasks |
|------|----------|----------------|-------------|---------------|-------|-----------------|
| Free | $0 | 0 | 5 | 1K | No | 1 |
| Pro | $19.99 | 500 | 50 | 2K | Yes | 3 |
| Max | $49.99 | 2000 | Unlimited | 4K | Yes | 5 |

Annual pricing available with savings.

### Referral System

- Each user gets an auto-generated 8-character referral code
- Referrer: +50 credits per successful signup
- Referred: +50 credits on signup
- Cap: 500 credits earned per month via referrals

### Paywall Behavior

Error codes `INSUFFICIENT_CREDITS`, `PAYMENT_REQUIRED`, `SUBSCRIPTION_REQUIRED`, `LIMIT_REACHED` trigger a paywall modal (not a toast) in the frontend.
