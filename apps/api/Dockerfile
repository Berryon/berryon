# syntax=docker/dockerfile:1
#
# Slim runtime image for the Berryon API.
# Copies only the workspace packages required by @repo/api (excluding apps/web, docs, and tests)
# so unrelated frontend/doc edits never invalidate the API Docker layer.

FROM node:24-bookworm-slim

ENV CI=true \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NODE_ENV=production \
    NODE_OPTIONS=--max-old-space-size=2048 \
    NODE_COMPILE_CACHE=/tmp/node-compile-cache \
    UV_THREADPOOL_SIZE=16

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg fontconfig fonts-dejavu-core fonts-noto-cjk \
  && fc-cache -f \
  && test -f /etc/fonts/fonts.conf \
  && test -x /usr/bin/ffmpeg \
  && test -x /usr/bin/ffprobe \
  && rm -rf /var/lib/apt/lists/*

# Pin system Fontconfig so pre-cached CJK/DejaVu fonts remain available for Pango layer rendering
# even after deliverable-inputs.ts checks FONTCONFIG_FILE.
ENV FONTCONFIG_FILE=/etc/fonts/fonts.conf

RUN corepack enable && (corepack prepare pnpm@12.5.1 --activate || \
    (sleep 3 && corepack prepare pnpm@12.5.1 --activate))

# pnpm 12 also fetches a platform binary on first use. Keep it in the
# image so starting the API and worker never depends on registry access.
RUN pnpm --version || (sleep 3 && pnpm --version) || (sleep 8 && pnpm --version)

WORKDIR /app

# Workspace manifests first so the dependency layer survives source changes.
COPY --link pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY --link patches ./patches
COPY --link packages/shared/package.json ./packages/shared/package.json
COPY --link packages/generation-core/package.json ./packages/generation-core/package.json
COPY --link apps/api/package.json ./apps/api/package.json

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store && \
    pnpm install --frozen-lockfile --prod --filter "@repo/api..."

# Copy only runtime sources needed by @repo/api (no apps/web, docs, or tests).
COPY --link packages/shared/src ./packages/shared/src
COPY --link packages/shared/tsconfig.json ./packages/shared/tsconfig.json
COPY --link packages/generation-core/src ./packages/generation-core/src
COPY --link packages/generation-core/tsconfig.json ./packages/generation-core/tsconfig.json
COPY --link apps/api/src ./apps/api/src
COPY --link apps/api/drizzle ./apps/api/drizzle
COPY --link apps/api/tsconfig.json ./apps/api/tsconfig.json

ARG SENTRY_RELEASE=""
ARG GIT_COMMIT_SHA=""
ENV SENTRY_RELEASE=${SENTRY_RELEASE:-${GIT_COMMIT_SHA}}

EXPOSE 3000

CMD ["sh", "-c", "pnpm --filter @repo/api db:migrate && exec pnpm --filter @repo/api start"]
