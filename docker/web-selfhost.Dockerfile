# syntax=docker/dockerfile:1
#
# Self-hosted Web image: builds @repo/web without external CDN requirements and
# serves static assets + reverse proxies /api/* and /media/* (/s3/*) via Caddy.

FROM node:24-bookworm-slim AS builder

ENV CI=true \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NODE_OPTIONS=--max-old-space-size=4096

RUN corepack enable && corepack prepare pnpm@12.5.1 --activate

WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches ./patches
COPY packages/shared/package.json ./packages/shared/
COPY packages/generation-core/package.json ./packages/generation-core/
COPY apps/api/package.json ./apps/api/
COPY apps/generation-runtime/package.json ./apps/generation-runtime/
COPY apps/media-processor/package.json ./apps/media-processor/
COPY apps/web/package.json ./apps/web/
COPY apps/worker/package.json ./apps/worker/

RUN pnpm install --frozen-lockfile --filter "@repo/web..."

COPY . .

ARG VITE_SELF_HOST_MODE=true
ARG VITE_API_URL=
ENV VITE_SELF_HOST_MODE=$VITE_SELF_HOST_MODE \
    VITE_API_URL=$VITE_API_URL

RUN pnpm --filter @repo/web build

FROM caddy:2-alpine

COPY --from=builder /app/apps/web/build/client/ /usr/share/caddy/
COPY docker/selfhost.Caddyfile /etc/caddy/Caddyfile

EXPOSE 8080
