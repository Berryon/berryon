#!/bin/sh
# Fetch the film's media and fonts. Large binaries are fetched or recorded, never committed.
#
# The app footage is recorded from the homepage demo at 60 fps (the film speeds shots up by
# non-integer rates, and 60 fps keeps those frame steps even):
#   (cd ../../apps/web && node scripts/home-demo/record-footage.mjs <dev-origin> en ../../film/introducing/assets/footage/app-en.mp4)
#   (same with zh-CN → app-zh-CN.mp4)
#
# The music is HeyGen catalog track 63eccd9e817d415092ce79aa167f1e05 (needs a HyperFrames sign-in):
#   npx hyperframes media-use resolve --type bgm --intent "energetic indie electronic launch, punchy drums, big drop" --project .
#   cp .media/audio/bgm/bgm_001.wav assets/audio/bgm.wav
set -eu
cd "$(dirname "$0")"
mkdir -p assets/media assets/fonts assets/footage assets/audio
# PULP clips, made with Seedance 2.5 and resampled to 30 fps. Hashes: public-media-assets.json.
for name in film-hero film-billboard film-subway film-subway-zh film-phone film-rooftop; do
  url=$(node -e "const m=require('../../packages/shared/src/config/public-media-assets.json');process.stdout.write(m['/home-demo/film/'+process.argv[1]+'.mp4'].url)" "$name")
  curl -fsSL -o "assets/media/$name.mp4" "$url"
done
cp ../../apps/web/public/assets/logo.png assets/media/berryon-mark.png
curl -fsSL -o assets/fonts/noto-sans-sc.woff2 "https://img.berryon.ai/brand-fonts/v1/noto-sans-sc/939f1a3b1e15eb2f.woff2"
