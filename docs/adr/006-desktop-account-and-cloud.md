# 006 Desktop sign-in and Berryon Cloud as an AI source

## Product rules

1. Official installers require a Berryon account. Builds made from a cloned repository do not;
   there, sign-in is optional and lives only in Settings.
2. After the first sign-in the user picks where AI comes from: Berryon Cloud or their own API keys.
   A small Skip control goes straight to the app. Nothing asks again until the user starts
   something that needs AI; that action then offers both choices.
3. Cloud and personal keys are either/or. The choice can be changed in Settings at any time.
4. Projects, media and conversations stay on this computer. Nothing syncs with the web app.
   Signing out or switching account never deletes or hides local work.
5. After a successful online check the app opens offline for 30 days. A definite rejection by the
   server (revoked token, banned user) signs out at once; a network failure or 5xx never does.
6. Cloud is a prepaid balance shared with the web app. There is no plan or subscription.
   Top-up and usage history open the web app in the system browser.

## Build switch

`BERRYON_DESKTOP_REQUIRE_ACCOUNT=true` is set only by `.github/workflows/desktop-release.yml` in
`Berryon/berryon` and compiled into the Electron main process. The default is false. A runtime
environment variable must not turn the requirement off in an official build.
`BERRYON_DESKTOP_WEB_ORIGIN` and `BERRYON_DESKTOP_API_ORIGIN` are compile-time too and default to
`https://berryon.ai` and `https://api.berryon.ai`. Unpackaged development runs may override them.

## Ownership

- **Electron main** owns the token, account cache, last online check and AI source. The token is
  stored with `safeStorage`, never reaches the renderer, and is never logged.
- **Local backend** receives `{ apiOrigin, token, accountId, aiSource, appVersion }` over the
  utility-process message channel at start and on every change. It makes every Cloud AI request.
  When signed out, `token` and `accountId` are null. If Cloud rejects the token, the backend tells
  main, which checks the account at once.
- **Renderer** sees only `window.berryonDesktop.account`.
- Local data stays owned by the existing local user. The Berryon account is not a local user.

```ts
type DesktopAiSource = "cloud" | "byok";
interface DesktopAccountState {
  required: boolean;
  status: "loading" | "signed_out" | "connecting" | "signed_in" | "verification_required";
  user: { id: string; name: string | null; email: string; image: string | null } | null;
  balanceMicroUsd: number | null; // null when unknown, never shown as zero
  offline: boolean;
  aiSource: DesktopAiSource | null; // null after Skip
  aiSourcePrompted: boolean;
  error: "timeout" | "denied" | "network" | "client_outdated" | null;
}
interface DesktopAccountBridge {
  getState(): Promise<DesktopAccountState>;
  signIn(): Promise<void>;
  cancelSignIn(): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
  setAiSource(source: DesktopAiSource | null): Promise<void>; // also marks it as prompted
  openTopUp(): Promise<void>;
  openUsage(): Promise<void>;
  onChange(listener: (state: DesktopAccountState) => void): () => void;
}
```

`signOut` keeps local work and personal keys, and clears the token, account cache and Cloud source.

## Sign-in

RFC 8252 loopback redirect with PKCE (S256).

1. Main listens on `127.0.0.1` on a random port for at most ten minutes and opens
   `${web}/desktop/connect?port&state&challenge&device&platform`.
2. The page signs the user in if needed, shows the account and device name, and waits for an
   explicit "Continue" click. It never approves by itself.
3. The page receives a redirect to `http://127.0.0.1:{port}/callback?code&state`, or `?error=denied&state`.
   The host is fixed on the server; only a port from 1024 to 65535 is accepted.
4. Main checks `state`, exchanges the code with its verifier, shows a short "return to Berryon" page
   and closes the listener. Codes last two minutes, work once and are stored hashed.

## Cloud HTTP contract

Base: `${api}/api/_cloud/desktop`. Bodies use the usual `{ success, data | error }` envelope. Every
desktop request sends `Authorization: Bearer <token>` and `X-Berryon-Desktop-Version`. Bearer
routes ignore cookies. A desktop token is accepted only under this base path.

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /connect/authorize` | web session | `{port,state,challenge,deviceName,platform}` to `{redirectUrl}` |
| `POST /token` | code + verifier | `{code,verifier,deviceName,platform}` to `{token,user}` |
| `GET /me` | bearer | `{user,balanceMicroUsd}` |
| `POST /sign-out` | bearer | revokes this token |
| `GET /pricing-tariffs` | bearer | same data as the web app's tariffs |
| `POST /media` | bearer | uploads one input file for seven days, outside the web storage quota; returns `{url,expiresAt}` |
| `POST /tasks` | bearer | `{type,request,metadata?,approvedMicroUsd}` + `Idempotency-Key` to `{task}` |
| `POST /tasks/status` | bearer | `{ids}` to tasks with status, outputs, error code and charge |
| `POST /tasks/:id/cancel` | bearer | same rules as the web app |
| `POST /llm/v1/chat/completions` | bearer | OpenAI-compatible, streaming; model `berryon-agent` |

- The client asks `POST /media/relay` for an optional signed URL and upload ID, sends the original
  input bytes over HTTPS without cookies, authentication headers or redirects, then obtains the
  media URL from `POST /media/relay/confirm`. Older servers and recoverable failures use the existing
  multipart upload. A failed PUT or ten seconds without progress disables the relay for ten minutes
  in this process.
- `request` is the existing shared generation payload, not a provider payload. Cloud selects the
  provider and applies its own pricing, approval, moderation, limits, refund and recovery rules
  through `submitGenerationTask` with `projectId: null`.
- The idempotency key is derived from the local task id and attempt. Repeating it returns the same
  task and never charges again. A lost response is resolved by repeating the same key.
- The desktop downloads outputs into local storage before it marks the local task complete. Outputs
  stay available for at least seven days.
- LLM calls need a positive balance and are charged once from reported usage, including when the
  client disconnects. A reply cut off before usage arrives is charged from its size. A low balance
  allows fewer calls at once. `X-Request-Id` identifies one call.

Error codes: `DESKTOP_TOKEN_INVALID` (401), `INSUFFICIENT_BALANCE` (402), `ACCOUNT_BLOCKED` (403),
`PRICE_CHANGED` (409), `CLIENT_OUTDATED` (426), `DESKTOP_CLOUD_DISABLED` (503). Existing generation
error codes pass through unchanged.

Cloud serves the feature by default; `DESKTOP_CLOUD_ENABLED=false` turns it off.

## Local backend

- `aiSource` decides the route once, when a task is accepted, and the task stores it together with
  the Berryon account id and the Cloud task id. Changing the source or account later never moves an
  existing task to another payer.
- A Cloud task whose account is signed out waits; it is not failed or resubmitted. It resumes when
  that account signs in again.
- With no source chosen, an official build uses no key at all. A build without an account defaults to
  personal keys.
- Cloud mode never reads personal keys. Personal-key mode never sends anything to Berryon except
  account checks.
- Inputs stay local until a task runs. Large images that only guide a result are sent as a smaller
  copy (long side up to 4096 pixels, about 2 MB). Edited images, masks and logos are sent unchanged.
  An upload fails only after it stalls or cannot connect four times, with `CLOUD_UPLOAD_FAILED`.
- Local error codes: `AI_SOURCE_REQUIRED`, `CLOUD_SIGN_IN_REQUIRED`, `CLOUD_BALANCE_EMPTY`,
  `CLOUD_UNREACHABLE`, `CLOUD_UPLOAD_FAILED`, `CLOUD_FEATURE_UNAVAILABLE`, plus the existing personal-key codes.
- In Cloud mode the UI shows prices before a run, as on the web. In personal-key mode it does not.
  Text written by a model has no fixed price: it is charged by usage, and text nodes say so.
