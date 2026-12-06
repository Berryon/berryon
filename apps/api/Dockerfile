# syntax=docker/dockerfile:1
#
# Runtime image for the Berryon API.
#
# The API runs from TypeScript sources through tsx because the workspace packages
# (@repo/shared, @repo/generation-core) export raw .ts files. That matches the
# current production start command, so no separate compile step is required.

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

# Workspace manifests first so the dependency layer survives source changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches ./patches
COPY packages/shared/package.json ./packages/shared/
COPY packages/generation-core/package.json ./packages/generation-core/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/worker/package.json ./apps/worker/

# Only the API and its workspace dependencies; sharp builds from prebuilt binaries.
RUN pnpm install --frozen-lockfile --filter "@repo/api..."

COPY . .

ARG SENTRY_RELEASE=""
ARG GIT_COMMIT_SHA=""
ARG ZEABUR_GIT_COMMIT_SHA=""
ENV SENTRY_RELEASE=${SENTRY_RELEASE:-${GIT_COMMIT_SHA:-${ZEABUR_GIT_COMMIT_SHA}}}

EXPOSE 3000

CMD ["sh", "-c", "pnpm --filter @repo/api db:migrate && exec pnpm --filter @repo/api start"]
