# Berryon Desktop (Electron)

Berryon Desktop packages the open-source Berryon web app, Hono API, in-process generation worker,
embedded PostgreSQL ([PGlite](https://pglite.dev)), and local filesystem media storage into a
single cross-platform desktop application—no Docker, external PostgreSQL, or S3/RustFS required.

## Architecture Overview

- **Electron Main Process** (`apps/desktop/src/main/index.ts`):
  - Enforces a single-instance lock so only one process opens the local database directory.
  - Generates and encrypts `BETTER_AUTH_SECRET` and `BYOK_ENCRYPTION_KEY` via Electron's OS-backed `safeStorage` (Keychain / DPAPI / libsecret).
  - Starts and supervises the local backend inside an Electron `utilityProcess`.
  - Injects a per-launch `X-Berryon-Desktop-Token` header on loopback requests via `session.webRequest`, blocking unrelated local processes or browser tabs from accessing the local API.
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

### Bundling LGPL FFmpeg / FFprobe (Optional)

Because Berryon is dual-licensed (AGPL-3.0-only + commercial), only bundle **LGPL** builds of
`ffmpeg` and `ffprobe` if distributing commercially. Pass paths before staging:

```sh
BERRYON_BUNDLE_FFMPEG=/path/to/lgpl-ffmpeg \
BERRYON_BUNDLE_FFPROBE=/path/to/lgpl-ffprobe \
corepack pnpm@12.5.1 package:desktop
```

When omitted, Berryon falls back to `FFMPEG_PATH`/`FFPROBE_PATH` or a system installation on `PATH`.

## Data Location

By default, all local projects, PGlite database files, and media are stored under Electron's
`userData/workspace-data` directory:

- **macOS**: `~/Library/Application Support/Berryon/workspace-data`
- **Windows**: `%APPDATA%\Berryon\workspace-data`
- **Linux**: `~/.config/Berryon/workspace-data`

Use **File → Open Workspace Data Folder** in the desktop menu to inspect or back up your files.
