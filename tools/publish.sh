#!/bin/sh
# Rebuild the cart and the playable web build at the repo root (for GitHub Pages).
# Run from anywhere: sh tools/publish.sh   then commit and push.
set -e
cd "$(dirname "$0")/.."
B3D=${B3D:-b3d}
$B3D check .
$B3D pack . --out bittydig3d.b3d.json
$B3D export . --out .
