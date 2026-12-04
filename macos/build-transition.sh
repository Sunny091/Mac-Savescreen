#!/bin/bash
set -euo pipefail
out="${1:?Supply the destination directory}"
mkdir -p "$out"
out="$(cd "$out" && pwd -P)"
cd "$(dirname "$0")/.."
node_modules/.bin/esbuild macos/transition/scene.js --bundle --outfile="$out/scene.js"
cp macos/transition/index.html macos/transition/transition.css src/sign.css \
  src/bolted-oak.png src/tavern.jpg src/tavern-portrait.jpg \
  wallpapers/travelers-inn/*.png "$out/"
