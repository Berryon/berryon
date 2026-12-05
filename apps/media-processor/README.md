# Berryon media processor

A two-minute cron keeps the shared production Container warm by calling its internal readiness
endpoint. This uses one named basic instance and incurs running Container charges during idle
periods. To restore the ten-minute inactivity shutdown, set `triggers.crons` to `[]` in
`wrangler.jsonc` and publish. Wrangler preserves deployed schedules when the field is omitted.

The private `materialize` RPC routes user tasks and the hourly media canary to the same named
Container, `media-pool:v1:1`. It validates provider output hosts, validates images with Sharp, and
writes deterministic `generation-results/{taskId}/{attemptId}/{index}` objects to R2. Images with
`imageFormat: "preserve"` retain valid static JPEG/PNG/WebP bytes unless a pixel transform is needed.
`imageFormat: "jpeg-or-png"` converts incompatible opaque inputs to JPEG and transparent inputs to PNG.
Masks and rendered layer previews remain PNG. Requests omitting the option retain legacy PNG
behavior for mixed Worker/Container/runtime versions; replay never rewrites existing artifacts.
Videos only require a source URL from the runtime. The Container
downloads the bounded bytes, probes the first video stream with the pinned `/usr/bin/ffprobe`, and
writes the discovered width, height, and optional duration to R2 metadata. The bytes are preserved
without Sharp or ffmpeg transcoding. Provider `Content-Type` is still restricted to `video/mp4`,
`video/webm`, `video/quicktime`, `video/x-m4v`, or `video/mpeg`.

The R2 bridge validates media-specific metadata on every write and read. Conditional R2 writes
make the deterministic key idempotent: a replay reads and validates the existing artifact instead
of overwriting it. Redirects remain manual and bounded, source hosts must be HTTPS allowlisted, and
downloads/uploads are limited by the configured byte caps. Each RPC has a fixed 240-second budget,
shortened by an optional caller `deadlineAt`. The Worker, Container, and per-key HMAC capabilities
share that absolute deadline, including startup, response reads, R2 checks, processing waits, and
uploads. A source download shares its 30-second budget across every redirect and body read; video
probes retain their shorter timeout. The runtime shares one deadline across result batches and
preserves the existing delivery and late-recovery windows. Replays validate stored metadata and
never download, process, or rewrite completed artifacts.

Older callers can omit `deadlineAt`; a new Container also respects older tokens' shorter expiry.
During rolling upgrades the caller still stops waiting at its deadline. Expiry stops further writes
and cancels supported network operations; it cannot forcibly stop in-flight native image processing
or an R2 write already submitted. Deterministic conditional writes keep those late completions safe
to reconcile on retry.

The Linux process has no R2, database, provider, payment, or authentication credential. Short-lived
HMAC capabilities authorize only the expected result key through the surrounding Worker's outbound
R2 bridge. Configure `R2_BRIDGE_SECRET` as a Wrangler secret; copy `.dev.vars.example` for local
development.

```bash
pnpm types
pnpm test:run
pnpm build
pnpm build:container
pnpm check
```

`pnpm check` performs a Wrangler dry-run and builds the image from the repository's pinned pnpm
lockfile. It does not deploy.
