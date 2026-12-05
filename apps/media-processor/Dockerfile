FROM node:24-bookworm-slim AS build

WORKDIR /repo
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Frozen installs read every workspace patchedDependency, including packages this image does not use.
COPY patches/ patches/
COPY apps/media-processor/package.json apps/media-processor/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN corepack pnpm@12.5.1 install --filter @repo/media-processor... --frozen-lockfile

COPY apps/media-processor/tsconfig.json apps/media-processor/tsconfig.container.json apps/media-processor/
COPY apps/media-processor/src apps/media-processor/src
COPY packages/shared/src packages/shared/src
RUN corepack pnpm@12.5.1 --filter @repo/media-processor build:container
# Deploy rejects workspace patches that sit outside this package's dependency tree.
RUN corepack pnpm@12.5.1 --filter @repo/media-processor deploy --legacy --prod /runtime --config.allow-unused-patches=true
# Node does not strip TypeScript inside node_modules; compile the one shared runtime entry.
RUN cd apps/media-processor && ./node_modules/.bin/tsc --ignoreConfig ../../packages/shared/src/schemas/editable-layer.ts ../../packages/shared/src/schemas/exact-logo.ts ../../packages/shared/src/schemas/deliverable-render.ts --target ES2022 --module NodeNext --moduleResolution NodeNext --skipLibCheck --outDir /shared-runtime \
  && node --input-type=module -e 'import fs from "node:fs"; import {createRequire} from "node:module"; const require=createRequire("/runtime/package.json"); const file=require.resolve("@repo/shared/editable-layer"); fs.copyFileSync("/shared-runtime/editable-layer.js",file.replace(/\.ts$/,".js")); const pkg=file.replace(/src\/schemas\/editable-layer\.ts$/,"package.json"); const data=JSON.parse(fs.readFileSync(pkg,"utf8")); fs.copyFileSync("/shared-runtime/exact-logo.js",file.replace("editable-layer.ts","exact-logo.js")); fs.copyFileSync("/shared-runtime/deliverable-render.js",file.replace("editable-layer.ts","deliverable-render.js")); data.exports["./deliverable-render"]="./src/schemas/deliverable-render.js"; data.exports["./exact-logo"]="./src/schemas/exact-logo.js"; data.exports["./editable-layer"]="./src/schemas/editable-layer.js"; fs.writeFileSync(pkg,JSON.stringify(data));'

FROM node:24-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production \
    NODE_COMPILE_CACHE=/tmp/node-compile-cache
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg=7:5.1.9-0+deb12u1 fontconfig fonts-dejavu-core fonts-noto-cjk \
  && test -x /usr/bin/ffprobe \
  && rm -rf /var/lib/apt/lists/*
COPY --from=build /runtime/node_modules ./node_modules
COPY --from=build /runtime/package.json ./package.json
COPY --from=build /repo/apps/media-processor/dist ./dist
COPY apps/media-processor/docker-entrypoint.sh /usr/local/bin/berryon-media-processor
RUN chmod +x /usr/local/bin/berryon-media-processor \
  && chown -R node:node /app

USER node
EXPOSE 8080
CMD ["/usr/local/bin/berryon-media-processor"]
