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

RUN corepack enable && corepack prepare pnpm@12.5.1 --activate

WORKDIR /app

# Workspace manifests first so the dependency layer survives source changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches ./patches
COPY --parents packages/*/package.json apps/*/package.json ./

# Only the API and its workspace dependencies; sharp builds from prebuilt binaries.
RUN pnpm install --frozen-lockfile --filter "@repo/api..."

COPY . .

ARG SENTRY_RELEASE=""
ARG GIT_COMMIT_SHA=""
ARG ZEABUR_GIT_COMMIT_SHA=""
ENV SENTRY_RELEASE=${SENTRY_RELEASE:-${GIT_COMMIT_SHA:-${ZEABUR_GIT_COMMIT_SHA}}}

EXPOSE 3000

CMD ["sh", "-c", "pnpm --filter @repo/api db:migrate && exec pnpm --filter @repo/api start"]
