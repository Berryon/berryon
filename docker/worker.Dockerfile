# syntax=docker/dockerfile:1
#
# Runtime image for the Berryon generation worker.

FROM node:24-bookworm-slim

ENV CI=true \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NODE_ENV=production \
    NODE_OPTIONS=--max-old-space-size=2048 \
    NODE_COMPILE_CACHE=/tmp/node-compile-cache \
    UV_THREADPOOL_SIZE=16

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

RUN pnpm install --frozen-lockfile --filter "@repo/worker..." --filter "@repo/api..."

COPY . .

CMD ["pnpm", "--filter", "@repo/worker", "start"]
