#!/bin/sh
# Fetch the film's media and fonts. The app footage is recorded separately:
#   (cd ../../apps/web && node scripts/home-demo/record-footage.mjs <dev-origin> en ../../film/introducing/assets/footage/app-en.mp4)
#   (same with zh-CN → app-zh-CN.mp4)
set -eu
cd "$(dirname "$0")"
mkdir -p assets/media assets/fonts assets/footage
curl -fsSL -o assets/media/mono-launch.mp4 "https://berryon.ai/studio-demo/mono-05-launch-tvc.mp4"
cp ../../apps/web/public/assets/logo.png assets/media/berryon-mark.png
curl -fsSL -o assets/fonts/noto-sans-sc.woff2 "https://img.berryon.ai/brand-fonts/v1/noto-sans-sc/939f1a3b1e15eb2f.woff2"
# The launch film is 24 fps; resample it to a true 30 fps so the hook does not judder.
ffmpeg -v error -y -i assets/media/mono-launch.mp4 \
  -vf "minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,scale=1920:1080:flags=lanczos" \
  -c:v libx264 -crf 14 -preset slow -pix_fmt yuv420p -an assets/media/mono-launch-30.mp4
