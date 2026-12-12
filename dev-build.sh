#!/usr/bin/env bash
# Sets up and runs an EAS development build for SnapIt (iOS Simulator by default).
# Usage (from the project root): ./dev-build.sh [ios|android]
set -euo pipefail

cd "$(dirname "$0")"
PLATFORM="${1:-ios}"
case "$PLATFORM" in ios|android) ;; *) echo "Platform must be ios or android." >&2; exit 1;; esac

# This project uses npm (package-lock.json).
echo "==> npx expo install expo-dev-client"
npx expo install expo-dev-client

echo "==> Checking eas-cli"
if ! command -v eas >/dev/null 2>&1; then
  echo "    eas-cli not found. Running: npm install --global eas-cli"
  npm install --global eas-cli
fi
eas --version

echo "==> Checking Expo login"
if ! eas whoami >/dev/null 2>&1; then
  echo "    Not logged in. Running: eas login"
  eas login
fi
echo "    Logged in as: $(eas whoami)"

echo "==> Checking eas.json"
if [ ! -f eas.json ]; then
  echo "    eas.json missing. Re-run after restoring it (it defines the development profile)." >&2
  exit 1
fi
if [ "$PLATFORM" = "ios" ]; then
  node -e '
    const j = require("./eas.json");
    if (j?.build?.development?.ios?.simulator !== true) { console.error("    development.ios.simulator is not true in eas.json"); process.exit(1); }
  '
  echo "    development profile has ios.simulator: true"
fi

echo
read -r -p "Everything is installed. Do you want to build now? [y/N] " ANSWER
case "$ANSWER" in
  y|Y|yes|YES|Yes) ;;
  *) echo "Not building. Re-run ./dev-build.sh $PLATFORM when you're ready."; exit 0;;
esac

echo "==> eas build --platform $PLATFORM --profile development"
echo "    When it finishes, answer Y when asked to install on the $( [ "$PLATFORM" = ios ] && echo 'iOS Simulator' || echo 'Android Emulator' )."
eas build --platform "$PLATFORM" --profile development

echo "==> npx expo start"
npx expo start
