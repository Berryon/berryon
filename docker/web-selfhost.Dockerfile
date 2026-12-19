# syntax=docker/dockerfile:1
#
# Self-hosted Web image: builds @repo/web without external CDN requirements and
# serves static assets + reverse proxies /api/* and /media/* (/s3/*) via Caddy.

FROM node:24-bookworm-slim AS builder

ENV CI=true \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NODE_OPTIONS=--max-old-space-size=4096

RUN corepack enable && (corepack prepare pnpm@12.5.1 --activate || \
    (sleep 3 && corepack prepare pnpm@12.5.1 --activate))

# pnpm 12 also fetches a platform binary on first use. Keep it in the
# image so starting the API and worker never depends on registry access.
RUN pnpm --version || (sleep 3 && pnpm --version) || (sleep 8 && pnpm --version)

WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches ./patches
COPY packages/shared/package.json ./packages/shared/
COPY packages/generation-core/package.json ./packages/generation-core/
COPY apps/api/package.json ./apps/api/
COPY apps/worker/package.json ./apps/worker/
COPY apps/web/package.json ./apps/web/

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --store-dir=/pnpm/store --frozen-lockfile --filter "@repo/web..."

COPY packages/ ./packages/
COPY apps/api/ ./apps/api/
COPY apps/web/ ./apps/web/
COPY scripts/ ./scripts/

ARG VITE_SELF_HOST_MODE=true
ARG VITE_API_URL=
ARG VITE_LOCAL_EMAIL_LOGIN=false
ARG VITE_LOCAL_AUTO_LOGIN=false
ENV VITE_LOCAL_EMAIL_LOGIN=$VITE_LOCAL_EMAIL_LOGIN \
    VITE_LOCAL_AUTO_LOGIN=$VITE_LOCAL_AUTO_LOGIN \
    VITE_SELF_HOST_MODE=$VITE_SELF_HOST_MODE \
    VITE_API_URL=$VITE_API_URL

RUN pnpm --filter @repo/web build

FROM caddy:2-alpine

COPY --from=builder /app/apps/web/build/client/ /usr/share/caddy/
COPY docker/selfhost.Caddyfile /etc/caddy/Caddyfile

EXPOSE 8080

COPY examples/projects/ /usr/share/caddy/examples/projects/
COPY examples/media/ /usr/share/caddy/examples/media/
COPY examples/catalog.js examples/import.js examples/index.html /usr/share/caddy/examples/
