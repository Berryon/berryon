# Berryon Architecture

> **⚠️ Deprecated provider: Google Vertex AI.** Vertex is currently disabled in all environments
> (no credentials provisioned). fal.ai is the sole active AI provider. Any mention of Vertex,
> Imagen, or Veo below describes legacy code paths that remain in the tree but are not wired
> up end-to-end and should not be targeted by new work.

## System Overview

```
┌─────────────┐     SSE / REST      ┌─────────────┐
│  React SPA   │ ◄──────────────────► │  Hono API   │
│  (Vite)      │    typed via RPC     │  (Node.js)  │
│  + tldraw    │                      │             │
└──────┬───────┘                      └──┬──┬──┬────┘
       │                                 │  │  │
       │ presigned PUT                   │  │  │
       ▼                                 │  │  │
┌─────────────┐   upload / CDN      ◄───┘  │  │
│ Cloudflare   │                           │  │
│ R2 Storage   │                           │  │
└─────────────┘                            │  │
                                           │  │
┌─────────────┐   fal.ai             ◄─────┘  │
│ AI Providers │   (image / video / inpaint)  │
│ fal          │   Vertex: deprecated, off    │
└─────────────┘                               │
                                              │
┌─────────────┐   Direct API         ◄───────┘
│ Anthropic    │   (agent chat SSE)
│ Claude       │
└─────────────┘

┌─────────────┐               ┌─────────────┐
│ PostgreSQL   │ ◄──Drizzle──►│ Stripe       │
│ (Drizzle ORM)│               │ (Payments)   │
└─────────────┘               └─────────────┘
```

## Monorepo Structure

```
berryon/
├── apps/
│   ├── api/             # Hono backend — routes, services, DB, auth
│   └── web/             # Vite + React frontend — pages, canvas, stores
├── packages/
│   └── shared/          # Zod schemas, types, config (pricing, models, credits)
├── scripts/             # check-file-lines.ts (pre-commit: max 500 lines/file)
├── turbo.json           # Build pipeline
├── biome.json           # Lint/format config
└── pnpm-workspace.yaml  # Workspace definition
```

**Package exports:**
- `@repo/api` → `dist/index.js` (server) + `dist/client.js` (RPC types)
- `@repo/api/client` → pre-compiled client types for frontend import
- `@repo/shared` → schemas, config, types

## End-to-End Type Safety (RPC Pattern)

The core architectural pattern. No manual type definitions cross the API boundary.

**How it works:**

1. Backend defines routes and chains them onto a single expression in `apps/api/src/index.ts`:
   ```typescript
   const app = baseApp
     .route("/api/projects", projectsRoute)
     .route("/api/ai-images", aiImagesRoute)
     // ... all routes chained
   export type AppType = typeof app;
   ```

2. Pre-compiled RPC client (`apps/api/src/client.ts`):
   ```typescript
   export type ApiClient = ReturnType<typeof hc<typeof app>>;
   export const hcWithType = (...args): ApiClient => hc<typeof app>(...args);
   ```
   Types are computed once at `tsc` build time, not re-inferred on every IDE keystroke.

3. Frontend creates typed client (`apps/web/src/lib/api.ts`):
   ```typescript
   export const api = hcWithType(env.VITE_API_URL, { fetch: apiFetch });
   // Usage: const res = await api.api.projects.$get(); — fully typed
   ```

4. `apiFetch` wrapper handles credentials, error toasts, and paywall error routing.

**Critical:** All route chaining must stay on one expression — breaking the chain loses type inference.

## Database Schema

**ORM:** Drizzle with PostgreSQL. All timestamps use `withTimezone: true`.

| Table | Purpose | Key Fields |
|-------|---------|------------|
| `user` | Better Auth managed + app extensions | `credits`, `stripeCustomerId`, `referralCode` |
| `session` | Better Auth sessions | `token`, `userId`, `expiresAt` |
| `account` | OAuth provider accounts | `providerId`, `accountId`, `userId` |
| `verification` | Email verification tokens | `identifier`, `value`, `expiresAt` |
| `orders` | Credit purchases | `packageId`, `credits`, `status`, `stripeSessionId` (UNIQUE for idempotency) |
| `projects` | Canvas projects | `canvasData` (JSON), `thumbnail`, `isPublic`, `deletedAt` (soft-delete) |
| `ai_images` | All images + videos | `source` (ai/upload), `mediaType` (image/video), `r2Key`, `r2Url`, `creditsUsed`, `duration` |
| `ai_usage_history` | AI API call audit log | `operation`, `model`, `provider`, `creditsCharged`, `durationMs`, `success` |
| `credit_records` | Credit balance audit trail | `type`, `amount`, `balanceBefore`, `balanceAfter`, `metadata` (jsonb) |
| `feedback` | Bug reports / feature requests | `type`, `status`, `adminNotes` |
| `referrals` | Referral events | `referrerId`, `referredId`, `creditsAwarded` |
| `agent_messages` | Agent chat history | `projectId`, `userId`, `role` (user/assistant), `content` |

**Relations:** User has-many of everything. Project has-many (aiImages, agentMessages). All cascade on user delete. Projects use soft-delete (`deletedAt`).

## Service Layer & Dependency Injection

Services are defined as interfaces for testability:

```
apps/api/src/services/
├── types.ts           # IAIService, IR2Service interfaces
├── gemini-ai.ts       # GeminiAIService (Google Vertex AI — DEPRECATED, disabled)
├── fal-ai.ts          # FalAIService (fal.ai)
├── composite-ai.ts    # CompositeAIService — routes by model ID
└── r2.ts              # R2Service (Cloudflare R2 via AWS SDK v3)
```

**CompositeAIService** routes models to providers:
- fal.ai models (`nano-banana-2`, `nano-banana-pro`, `seedream-4.5`, `seedream-5-lite`, `flux-2-pro`, `gpt-image-1.5`, `kling-v3-pro`, `seedance-v1.5-pro`) → `FalAIService`
- ~~Vertex AI models (`veo-3.1-*`) → `GeminiAIService`~~ — **DEPRECATED**; Vertex is disabled, so these models currently return `MODEL_PROVIDER_UNAVAILABLE`.
- ~~Inpaint and upscale always use Vertex~~ — **DEPRECATED** for the same reason; inpaint falls through to fal.ai (`nano-banana-2/edit`) when Vertex is unconfigured, and upscale is currently unavailable.

**Injection via middleware** (`middleware/services.ts`):
```typescript
c.set("aiService", options?.aiService ?? getDefaultAIService());
c.set("r2Service", options?.r2Service ?? getDefaultR2Service());
```
Singletons are lazy-initialized. Tests inject mocks via `servicesMiddleware({ aiService: mockService })`.

## Frontend State Management

Three Zustand stores:

**`useAIStore`** (main, with slice composition):
- `generatingTasks: Map<string, GeneratingTask>` — tracks in-flight AI tasks
- Model/settings state: `currentModel`, `aspectRatio`, `imageSize`, `numberOfImages`, `mediaMode`, video settings
- Upload slice (composed in): `uploadTasks: Map`, presigned URL upload flow
- Actions: `generateImage()`, `generateImages()`, `generateVideo()`, `inpaintImage()`, `upscaleImage()`
- Constants: `MAX_CONCURRENT_TASKS = 5`, `MAX_CONCURRENT_UPLOADS = 3`

**`useAgentStore`** (agent chat):
- `isOpen`, `isWorking`, `chatHistory`, `lastExecutedActions`
- `abortController` for SSE cancellation
- `appendToLastAssistant(chunk)` — accumulates streaming text
- `hydrateMessages()` — loads history from DB on canvas open

## Canvas Integration (tldraw)

**Key files:** `apps/web/src/components/canvas/tldraw-canvas.tsx`, `apps/web/src/lib/`

### Custom Shapes

| Shape | File | Description |
|-------|------|-------------|
| `character-card` | `lib/shapes/character-card/` | Bundled character data + reference images, inline editing |
| `berryon-video` | `lib/video-shape-util.tsx` | Extends VideoShapeUtil — single-click select, double-click play |

### Asset Store

`createImageAssetStoreWithUpload()` — custom `TLAssetStore` that intercepts dropped/pasted images and uploads to R2 via the upload slice. Falls back to base64 on failure.

### Placeholder System

Used during AI generation and uploads to show progress:

1. `createPlaceholderShape()` → creates a 1×1 transparent image shape with `meta.source = "generating"`
2. On success: `updatePlaceholderWithImage()` or `updatePlaceholderWithVideo()` → replaces asset, updates dimensions
3. On error: `removePlaceholderShape()` → deletes the placeholder

### Canvas Save System

- **Auto-save** — 2-second debounce on `editor.store.listen`, tracks `hasUnsavedChangesRef`
- **Event-triggered** — `requestCanvasSave()` fires `CustomEvent("canvas:requestSave")` → immediate save (after upload/generation completes)
- **Manual** — Cmd/Ctrl+S or Save button

### Image Size Cap

`DEFAULT_MAX_IMAGE_SIZE = 320px`. A `sideEffects.registerAfterCreateHandler` scales down any new image/video shape exceeding this on creation.

## AI Pipeline (Image Generation End-to-End)

```
Frontend: useAIStore.generateImages()
  → POST /api/ai-images/generate
  → checkAIRateLimit (10/hour sliding window)
  → verifyProjectAccess (ownership + soft-delete check)
  → checkUserCredits (402 INSUFFICIENT_CREDITS if short)
  → aiService.generateImages(params)
      CompositeAIService routes by model → fal.ai (Vertex path deprecated)
      Retry on 429 with exponential backoff (max 3, starting 2s)
      120s timeout per call
  → r2Service.upload(imageBuffer, key)
  → db.transaction:
      deductCredits → update user.credits + insert credit_records
      INSERT ai_images (r2Key, r2Url, width, height, ...)
      INSERT ai_usage_history (operation, model, durationMs, ...)
  → return { image: { r2Url, id }, creditsUsed, creditsRemaining }
Frontend: createPlaceholderShape → updatePlaceholderWithImage → requestCanvasSave
```

**Video:** Same pattern but uses `experimental_generateVideo`. 10-minute timeout. Uploads `.mp4`. Replaces image placeholder with video shape.

**Inpainting:** Sends source image + mask as buffers. 60 credits hardcoded. _Originally Vertex-only; Vertex is deprecated and disabled, so `CompositeAIService` now falls through to fal.ai (`nano-banana-2/edit`) when `this.fal.isConfigured()`._

**Upload (user images):**
1. `POST /api/ai-images/presign` → generates R2 key, returns `{ uploadUrl, key }`
2. Frontend `PUT uploadUrl` directly to R2 (bypasses backend)
3. `POST /api/ai-images/presign/confirm` → inserts `ai_images` record, returns `{ r2Url, id }`

## Agent System

**Backend:** `apps/api/src/routes/agent/`
**Frontend:** `apps/web/src/lib/agent/`

### XML + Tool Use Hybrid Response Format

LLM responses use two complementary mechanisms:

**XML tags (text output)** for lightweight, frontend-executed actions:
- `<message>`, `<create_script>`, `<update_script>`, `<move_shape>`, `<delete_shape>`, `<select_shape>`, `<arrange_shapes>`, `<create_character_card>`, `<update_character_card>`, `<done>`
- Parsed by regex-based `parseXMLActions()` in `xml-parser.ts`
- Truncation-resilient: completed tags remain valid even if later content is cut off

**Anthropic tool_use** (`strict: true`) for server-executed, credit-consuming actions:
- `generate_image`, `generate_video`, `create_character_card_with_image`, `parse_script`
- Defined in `tools.ts`, schema-validated by the API

Both can coexist in a single response (`tool_choice: "auto"`).

### Multi-Turn SSE Loop

1. Frontend POSTs `{ projectId, message, canvasContext }` to `/api/agent/chat`
2. Backend loads chat history, persists user message
3. Builds system prompt as `TextBlockParam[]`:
   - **Static block** (role, actions, rules) — marked `cache_control: { type: "ephemeral" }` for Anthropic prompt caching
   - **Dynamic block** (canvas shapes, character cards, selections) — per-request
4. Calls Anthropic Claude via `@anthropic-ai/sdk` with `tools` + `tool_choice: "auto"`
5. Loop up to 20 turns:
   - Stream response: collect text blocks (XML) + tool_use blocks
   - Parse XML with `parseXMLActions()`, convert tool_use to action objects
   - Emit SSE events: `message_delta`, `action`, `generate_image_start/result/error`
   - Server-side execution for tool_use actions (generate_image, etc.)
   - If `<done value="false" />` or `stop_reason: "tool_use"`, continue next turn
6. Persist combined assistant text, send `done` event

### SSE Event Types

| Event | Payload | Description |
|-------|---------|-------------|
| `message_delta` | `{ text }` | Streaming text chunk |
| `action` | `{ _type, ...params }` | Canvas operation for frontend to execute |
| `generate_image_start` | `{ placeholderId }` | Image generation started |
| `generate_image_result` | `{ placeholderId, r2Url, ... }` | Image ready |
| `generate_image_error` | `{ placeholderId, error }` | Generation failed |
| `error` | `{ message }` | Stream error |
| `done` | `{}` | Stream complete |

### Frontend Action Execution

`processSSEEvent()` routes by event type → `executeAction()` maps `_type` to tldraw operations (create shapes, move, delete, select, arrange).

## Authentication

- **Better Auth** with session-based cookies
- OAuth: Google, GitHub (dynamically enabled if credentials configured)
- Session retrieval in routes: `getSessionOrMock(c)` → returns session or dev mock
- Dev mode: `DEV_MOCK_SESSION=true` creates a fixed dev user with 10,000 credits
- Signup bonus: 100 credits via `databaseHooks.user.create.after`

## Payment Flow

### One-Time Purchases

```
POST /api/checkout → Stripe Checkout (payment mode)
  → User pays on Stripe hosted page
  → POST /api/webhooks/stripe (checkout.session.completed)
  → Idempotency check on stripeSessionId
  → db.transaction: INSERT orders + addCredits()
```

### Pay-As-You-Go

```
POST /api/checkout → Stripe Checkout (payment mode)
  → checkout.session.completed
  → INSERT orders
  → addCredits(purchasedCredits)
```

### Credit Mutations

All credit changes go through `addCredits()` / `deductCredits()` in `lib/credits-service.ts`, which atomically updates `user.credits` and inserts a `credit_records` audit row.

## Key Middleware

| Middleware | Scope | Purpose |
|-----------|-------|---------|
| CORS | Global | Allows frontend origins, `credentials: true` |
| Services | Global | Injects `aiService`, `r2Service` via DI |
| Rate limiting | Per-route | Sliding window — AI: 10/hour, API: 100/min, checkout: 5/hour |
| Error handler | Global | Catches unhandled errors, returns unified error format |
| Auth | Per-route | `getSessionOrMock(c)` — explicit, not middleware-based |

## Unified Response Format

All endpoints return:
```typescript
// Success
{ success: true, data: T }
// Error
{ success: false, error: { message: string, code?: string, issues?: ZodIssue[] } }
```

Helpers in `lib/response.ts`: `ok(c, data, status)`, `errors.unauthorized(c)`, `errors.notFound(c, msg)`, etc.

## API Route Map

| Prefix | Purpose |
|--------|---------|
| `/api/projects` | CRUD projects, save canvas data |
| `/api/ai-images/generate` | AI image generation |
| `/api/ai-images/inpaint` | AI inpainting |
| `/api/ai-images/upscale` | AI upscaling |
| `/api/ai-images/video` | AI video generation |
| `/api/ai-images/presign` | Presigned upload URL + confirm |
| `/api/ai-images` | Generation history |
| `/api/agent/chat` | SSE agent chat |
| `/api/agent/messages` | List / clear agent messages |
| `/api/user/me` | Profile CRUD |
| `/api/user/credits/history` | Credit transaction history |
| `/api/checkout` | Stripe Checkout sessions |
| `/api/orders` | Order history |
| `/api/referral` | Referral code + stats |
| `/api/feedback` | Submit feedback |
| `/api/admin` | Admin: users, credits, feedback |
| `/api/webhooks/stripe` | Stripe webhook handler |
| `/api/auth/*` | Better Auth (OAuth, sessions) |
