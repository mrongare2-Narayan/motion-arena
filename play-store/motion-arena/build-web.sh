#!/usr/bin/env bash
# Collects the Play Store edition into one folder: store pages + the game files shared with the website.
# Usage: build-web.sh <output folder>   (used by the Android build and for the hosted TV page)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$here/../.."; out="${1:?output folder}"
rm -rf "$out"; mkdir -p "$out/js" "$out/lib/wasm"
cp -r "$here/web/." "$out/"
for f in engine games shooter archery mantra dance videodance tracking ui pose sim; do cp "$root/js/$f.js" "$out/js/"; done
cp "$root"/lib/{peerjs.min.js,qrcode.js,vision_bundle.mjs,pose_landmarker_lite.task,pose_landmarker_full.task} "$out/lib/"
cp "$root"/lib/wasm/* "$out/lib/wasm/"
