# syntax=docker/dockerfile:1
#
# Runtime image for the Berryon generation worker.

FROM node:24-bookworm-slim

ENV CI=true \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NODE_OPTIONS=--max-old-space-size=4096

RUN corepack enable && (corepack prepare pnpm@12.5.1 --activate || \
    (sleep 3 && corepack prepare pnpm@12.5.1 --activate))

# pnpm 12 also fetches a platform binary on first use. Keep it in the
# image so starting the API and worker never depends on registry access.
RUN pnpm --version || (sleep 3 && pnpm --version) || (sleep 8 && pnpm --version)

ENV NODE_ENV=production \
    NODE_OPTIONS=--max-old-space-size=2048 \
    NODE_COMPILE_CACHE=/tmp/node-compile-cache \
    UV_THREADPOOL_SIZE=16

WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches ./patches
COPY packages/shared/package.json ./packages/shared/
COPY packages/generation-core/package.json ./packages/generation-core/
COPY apps/api/package.json ./apps/api/
COPY apps/worker/package.json ./apps/worker/
COPY apps/web/package.json ./apps/web/

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --store-dir=/pnpm/store --frozen-lockfile --prod --filter "@repo/worker..." --filter "@repo/api..."

COPY packages/ ./packages/
COPY apps/api/src ./apps/api/src
COPY apps/api/tsconfig.json ./apps/api/
COPY apps/worker/src ./apps/worker/src
COPY apps/worker/tsconfig.json ./apps/worker/

CMD ["pnpm", "--filter", "@repo/worker", "start"]
