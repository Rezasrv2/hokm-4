#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "==> Building Vite production bundle..."
cd "$ROOT_DIR"
npm install
npm run build

echo "==> Copying dist/ into android-app/app/src/main/assets/www..."
ASSETS_DIR="$SCRIPT_DIR/app/src/main/assets/www"
rm -rf "$ASSETS_DIR"
mkdir -p "$ASSETS_DIR"
cp -r "$ROOT_DIR/dist/"* "$ASSETS_DIR/"

echo "==> Building Android Debug APK with Gradle..."
cd "$SCRIPT_DIR"
if [ -x "./gradlew" ]; then
  ./gradlew assembleDebug
else
  gradle assembleDebug
fi

echo "==> Done! APK output: android-app/app/build/outputs/apk/debug/app-debug.apk"
