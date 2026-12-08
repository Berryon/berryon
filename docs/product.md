# Berryon Product Overview

Berryon is an AI-powered infinite canvas AIGC workspace for designers. Users work on a spatial canvas where they can generate, compare, arrange, and refine visual assets through both direct controls and an AI agent chat.

**Product positioning:** Infinite-canvas AIGC tool for general designers. Users direct the work on the canvas, and multi-model generation and the AI Agent speed it up. Target: graphic designers, VI designers, brand designers, content designers, and creative professionals who need to generate, compare, organize, and iterate visual assets.

**Agent Skills V1:** Official effect Skills, composer capsules, and Agent-first creation for new projects while preserving existing projects.

## Core Concepts

- **Canvas**: an infinite tldraw-based workspace per project, where all content lives as draggable, resizable shapes
- **Reference Card**: a custom shape type that bundles reusable visual direction, descriptions, tags, and reference images for consistent AI generation
- **Balance**: a prepaid USD balance that pays for AI operations (generation, inpainting, upscaling, video) at the supplier's list price. It never expires
- **Agent**: an AI chat assistant (DeepSeek) that can see the canvas and execute actions on it

## Pages & Navigation

| Page | Path | Purpose |
|------|------|---------|
| Marketing homepage | `https://berryon.ai/` | Public, prerendered React Router brand homepage |
| Pricing | `https://berryon.ai/pricing` | Public pricing: top-up amounts and supplier list prices, with authenticated checkout |
| Image Tools | `https://berryon.ai/image-tools` | Public browser utility and SEO tool route |
| Changelog | `https://berryon.ai/changelog` | Public product updates and model launch history |
| Login / Register | `/login`, `/register` | Authentication |
| Home | `https://berryon.ai/app` | App dashboard: quick-create via prompt, recent projects grid |
| Projects | `/projects` | Full project list |
| Settings | `/settings` | Legacy alias back to the app home; account and billing live in app surfaces |
| Admin | `/admin` | User management, balance grants, feedback review (email-gated) |
| Canvas | `/canvas/:id` | Full-screen canvas editor |

The repository now serves public pages and authenticated tools from the same React Router app on
`berryon.ai`; the dashboard lives at `/app`. Public pages are prerendered, while account and
canvas routes remain session-aware and non-indexable. `berryon.ai` and `berryon.ai` are legacy redirect hosts.
These are repository routing contracts. This document does not confirm that the hosted cutover is live.
App layouts: `PublicLayout` for auth pages, `AppLayout` for workspace navigation, and
`CanvasLayout` for the full-screen editor.

## Feature Inventory

### Dashboard (Home)

- **Prompt quick-create**: type a description, press Enter → new project opens with AI generation queued
- **Blank project**: dialog with name + optional description
- **Recent projects**: grid of last 6 projects with thumbnail from first image

### Canvas Editor

The canvas is the core workspace. It extends tldraw with custom shapes, overlays, and AI integrations.

#### Toolbar & Controls

- **Vertical toolbar**: standard tldraw tools (select, hand, draw, eraser, text, shapes)
- **Top bar**: back button, project name, save button, create reference card button
- **Floating Action Bar**: appears when an image/shape is selected; primary AI trigger
  - Text prompt textarea
  - Mode toggle: image / video
  - Settings popover (resolution, aspect ratio, count for images; aspect ratio, duration for video)
  - Model selector
  - Generate button with price display
- **Floating Toolbar**: appears above selected image/video; offers copy, download, inpaint, upscale, info

#### AI Image Generation

Image models route through the shared registry to APIMart or fal.ai. The live catalog includes GPT
Image, Nano Banana, SeedDream, Flux, and Midjourney families. For exact capabilities and price
quotes, read `packages/shared`; this document does not list them.

- Text-to-image and image-to-image (up to 14 reference images)
- Aspect ratios: auto, 1:1, 3:2, 2:3, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9
- Resolution tiers: 0.5K, 1K, 2K, 4K (the price scales with resolution)
- 1–4 images per request (model-dependent)
- Max 8 concurrent generation tasks

#### AI Inpainting

- Select an image → click Inpaint in floating toolbar
- Full-screen overlay with freehand brush (adjustable size, `[`/`]` shortcuts)
- Paint mask over region to regenerate → submit prompt → new image appears beside original
- APIMart GPT Image 2 official, native alpha-mask editing, medium quality / 1K tier
- Fixed price per task (see `packages/shared`); queued execution, failure refund and refresh recovery use the shared task lifecycle

#### AI Image Upscaling

- Model: SeedVR2 through fal.ai
- 2x or 4x factor, max 17MP output
- The price is quoted from input dimensions and scale factor

#### AI Video Generation

Video models route through APIMart. The live catalog includes Veo, Kling, Seedance, and Happy Horse;
exact durations, aspect ratios, resolutions, and price quotes come from the shared registries.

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

A collapsible chat panel (bottom-right corner) powered by DeepSeek:
- Canvas-aware: receives all shape data, reference cards, and current selection
- Multi-turn: agent can chain up to 20 turns per user message
- Streaming SSE responses with real-time action execution
- Persisted conversation history per project

Agent capabilities:
- Send text messages (replies in the language of the current request unless the user asks for another)
- Create/update reference cards (with AI-generated reference images)
- Move, delete, select shapes
- Generate images and videos (server-side execution)
- Arrange/layout shapes in grid, row, column, or free patterns

### Settings

Three tabs:
- **Account**: display name edit, account deletion
- **Billing**: USD balance, top-ups via Stripe, order history
- **Usage**: paginated balance ledger with type labels

### Admin

Email-gated admin panel:
- Search and list users with balances
- Grant balance to any user (with reason)
- Review feedback submissions, update status, add notes

## Auth & Payments

### Authentication

- Session-based cookies via Better Auth
- OAuth: Google, GitHub (dynamically enabled based on configured credentials)
- Dev mode: `DEV_MOCK_SESSION=true` bypasses auth with a fixed test user
- Signup bonus: $1.00 of balance on registration
- Public tool pages show examples before payment. A generation without enough balance opens the
  top-up dialog.

### Pricing

Every operation is charged at the upstream supplier's public list price, with no markup and no
rounding. The quote functions and `supplier-pricing-catalog.ts` in `packages/shared` hold the
per-model prices; this document does not list them.

| Operation | Charge |
|-----------|--------|
| Image, video, inpaint, upscale, background removal, layerize | Supplier list price, quoted before you run |
| Agent conversation | LLM supplier list price (DeepSeek tokens), typically under $0.01 per turn |
| Agent image/video | Same as direct generation |

Balances are stored as integer micro-USD. Ledger entry types: `signup_bonus`, `purchase`,
`generation`, `inpaint`, `upscale`, `background_remove`, `decompose`, `video` (each with a
`*_refund` counterpart), `manual_grant`, `credit_conversion` (balances converted from the old
credits at $0.01 each).

### Top-ups

A top-up is any amount from $10 to $5,000. Checkout adds 5.5% + $0.40, and the balance grows by
exactly the amount chosen. The balance never expires, and there are no subscriptions.

### Limits

Every account has the same limits: 8 concurrent generations and 20 GB of storage.

### Self-hosting

Self-hosted Berryon has no balance. You bring your own provider keys and pay the providers
directly.

### Paywall Behavior

Error codes `INSUFFICIENT_BALANCE`, `PAYMENT_REQUIRED`, `LIMIT_REACHED` trigger a paywall modal (not a toast) in the frontend.
