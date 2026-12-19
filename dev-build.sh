#!/usr/bin/env bash
# Sets up and runs an EAS development build for SnapIt (iOS Simulator by default).
# Usage (from the project root): ./dev-build.sh [ios|android]
set -euo pipefail

cd "$(dirname "$0")"
PLATFORM="${1:-ios}"
case "$PLATFORM" in ios|android) ;; *) echo "Platform must be ios or android." >&2; exit 1;; esac

# This project uses npm (package-lock.json).
# expo-dev-client is already declared in package.json. Run `npx expo install --fix`
# manually when changing Expo SDK versions; do not reinstall it on every build.
if node -e 'process.exit(require("./package.json").dependencies?.["expo-dev-client"] ? 0 : 1)'; then
  echo "==> expo-dev-client is already installed"
else
  echo "==> npx expo install expo-dev-client"
  npx expo install expo-dev-client
fi

echo "==> Checking eas-cli"
echo "    Using npx eas-cli@latest"

echo "==> Checking Expo login"
if ! npx eas-cli@latest whoami >/dev/null 2>&1; then
  echo "    Not logged in. Running: npx eas-cli@latest login"
  npx eas-cli@latest login
fi
echo "    Logged in as: $(npx eas-cli@latest whoami)"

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

echo "==> npx eas-cli@latest build --platform $PLATFORM --profile development"
echo "    When it finishes, answer Y when asked to install on the $( [ "$PLATFORM" = ios ] && echo 'iOS Simulator' || echo 'Android Emulator' )."
npx eas-cli@latest build --platform "$PLATFORM" --profile development

echo "==> npx expo start --dev-client"
npx expo start --dev-client
