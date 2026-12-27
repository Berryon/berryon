# Berryon Desktop (Electron)

Berryon Desktop packages the open-source Berryon web app, Hono API, in-process generation worker,
embedded PostgreSQL ([PGlite](https://pglite.dev)), and local filesystem media storage into a
single cross-platform desktop application—no Docker, external PostgreSQL, or S3/RustFS required.

## Architecture Overview

- **Electron Main Process** (`apps/desktop/src/main/index.ts`):
  - Enforces one instance per user profile. The backend also holds an exclusive transaction on the workspace’s .berryon-lock.sqlite file using Node’s built-in SQLite. The OS releases this lock when the backend exits.
  - Generates and encrypts `BETTER_AUTH_SECRET` and `BYOK_ENCRYPTION_KEY` via Electron's OS-backed `safeStorage` (Keychain / DPAPI / libsecret).
  - Starts and supervises the local backend inside an Electron `utilityProcess`.
  - Injects a per-launch `X-Berryon-Desktop-Token` header on requests from the app and its media previews to the local backend via `session.webRequest`, blocking unrelated local processes or browser tabs from accessing the local API.
  - Pauses background generation task claiming on laptop sleep (`powerMonitor`) to prevent duplicate provider submissions on wake.
- **Backend Utility Process** (`apps/desktop/src/backend/entry.ts` → `apps/api/src/desktop-runtime.ts`):
  - Serves the compiled SPA (`apps/web/build/client`), `/api/*`, `/media/*` (with HTTP `Range` 206 support), and signed local uploads (`/api/local-storage/upload`) on `127.0.0.1` using a persisted preferred port (default `43117`).
  - Runs PGlite (`DB_DRIVER=pglite`) with all existing Drizzle SQL migrations (`apps/api/drizzle/`).
  - Stores uploads and generated assets on disk (`STORAGE_DRIVER=fs`) under `<userData>/workspace-data/media`.
  - Runs the existing generation worker in-process (`REALTIME_PG_LISTEN=false`, conservative concurrency `2`).

## Local Development

```sh
# 1. Install workspace dependencies
corepack pnpm@12.5.1 install

# 2. Build the desktop-configured web bundle and Electron main/preload/backend bundles
corepack pnpm@12.5.1 build:desktop

# 3. Launch Electron locally
corepack pnpm@12.5.1 dev:desktop
```

## Packaging

```sh
# Build an unpacked desktop app directory for fast local verification
corepack pnpm@12.5.1 package:desktop:dir

# Build platform installers (.dmg/.zip on macOS, NSIS .exe on Windows, .AppImage/.deb on Linux)
corepack pnpm@12.5.1 package:desktop
```

### Bundled FFmpeg and FFprobe

Package on the target architecture (macOS arm64 or x64, Windows x64, Linux x64).
Staging builds FFmpeg 9.1 (LGPL 2.1 or later) with static dav1d and zlib from
SHA-256-pinned releases. Run `node apps/desktop/scripts/prepare-ffmpeg.mjs` to warm
`apps/desktop/.ffmpeg-cache`. The tools probe local MP4/MOV/WebM files and extract
PNG covers from H.264, HEVC, VP8, VP9 and AV1. Staging checks OS dependencies,
licensing and five one-second sample videos, including on cache hits.

- **macOS** requires Xcode Command Line Tools and `brew install cmake meson ninja pkgconf`.
  Add `nasm` on Intel.
- **Ubuntu** uses `sudo apt-get install build-essential binutils curl xz-utils cmake meson ninja-build nasm pkg-config`.
- **Windows** uses an MSYS2 UCRT64 shell for preparation and staging, with Node on PATH.
  Install `pacman -S --needed make diffutils tar xz curl mingw-w64-ucrt-x86_64-{gcc,binutils,cmake,meson,ninja,nasm,pkgconf}`.

`BERRYON_BUNDLE_FFMPEG` and `BERRYON_BUNDLE_FFPROBE` can independently select trusted,
unmodified LGPL 2.1 release builds subject to the same checks. For quick local builds
only, `BERRYON_SKIP_BUNDLED_FFMPEG=true` omits both tools.

The app ships versions, configure arguments, source URLs and license texts in
`resources/bin/FFmpeg*.txt`. Publish the matching archives from
`apps/desktop/.ffmpeg-cache/sources/` alongside release binaries with the build scripts.
For overrides, supply the corresponding sources and any extra third-party notices.

## Data Location

By default, all local projects, PGlite database files, and media are stored under Electron's
`userData/workspace-data` directory:

- **macOS**: `~/Library/Application Support/Berryon/workspace-data`
- **Windows**: `%APPDATA%\Berryon\workspace-data`
- **Linux**: `~/.config/Berryon/workspace-data`

Use **File → Open Workspace Data Folder** in the desktop menu to inspect or back up your files.

## Database backups and recovery

Berryon saves database copies in `database-backups` next to `pgdata` in the selected
workspace. At startup it runs a PostgreSQL checkpoint before copying, while the app
and worker are still offline. It keeps three startup copies and one copy from before
the latest schema upgrade. A new workspace gets its first copy after initialization.
Copies include database records and project layouts. Back up the workspace’s `media`
folder separately. Keep a copy on another disk in case the drive fails.

A temporary directory becomes a backup only after the copy finishes. Berryon skips
the copy and logs a warning if there is less free space than the database size plus
128 MiB. On slow or full drives, make a separate backup with Berryon closed before
upgrading. PGlite 0.6.3 accepts PostgreSQL’s `fsync=on`, but its Node filesystem
does not issue a host sync for each commit. A power failure can still lose data.

If Berryon cannot open the database, choose **Quit** to leave it in place or
**Restore Backup** to use the latest available copy. Check the date first.
Changes since that backup will be missing. Berryon keeps the original as
`pgdata.damaged-<time>-<id>` and leaves the backup intact. If no backup is
available, quit and preserve the workspace before attempting manual recovery.

## Interrupted generations

Sleep stops new claims and lets active work drain. Quitting stops the worker from waiting
for the provider. When you reopen the app, the desktop worker immediately reclaims work
left by the previous process. The workspace lock allows only one desktop worker. Docker
Self-Host workers still wait for the previous worker's heartbeat to go stale.

After APIMart or fal accepts a generation, Berryon saves the request ID before polling.
On restart it checks the original key and endpoint, polls the same request, downloads the
result and saves it locally. It never submits another generation to recover a result.
If the result bytes or upload receipt are already saved, Berryon uses them directly.

This works for APIMart images (including Midjourney, editable SVG, inpaint, upscale and
layer decomposition), video generation and video edits. It also works for fal queue
images, editable SVG, background removal, vectorization, upscale, expansion, Bria layers,
video generation and video edits. The experimental Replicate Qwen pipeline has no saved
prediction ID. Its optional fal upscale ID only identifies the background, so it cannot
recover the full set of layers. Synchronous tools and private-avatar setup run outside
the generation worker.

Recovery waits up to 30 minutes per run and ends 24 hours after acceptance, even across
restarts. The provider may remove a request or download sooner. If the original key or
endpoint changes, recovery stops with `BYOK_CREDENTIALS_UNAVAILABLE`. For requests saved
before this feature, Berryon can verify only a personal key unchanged since before the
attempt began.

A quit or crash after submission starts but before the ID is saved can still leave a
paid request without a local result. In that case the task ends with
`GENERATION_DELIVERY_TIMEOUT`. A failed provider request, an expired result, or a failed
download or local save can also prevent delivery. **Check the provider's history before
using Retry.** Retry creates a new generation and may incur another charge.

Run `cd apps/api && npx vitest run src/test/desktop-worker.test.ts` to exercise the desktop
runtime with a loopback APIMart server, including graceful quits and forced exits on both
sides of ID persistence.
