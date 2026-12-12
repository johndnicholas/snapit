#!/usr/bin/env bash
# Installs and checks the Supabase setup for SnapIt.
# Usage (from the project root): ./setup-supabase.sh
set -euo pipefail

cd "$(dirname "$0")"

# Expo SDK 58 needs Node.js 22.13 or newer.
REQUIRED_NODE="22.13.0"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Install Node $REQUIRED_NODE+ (e.g. 'nvm install' in this folder)." >&2
  exit 1
fi
CURRENT_NODE="$(node -p 'process.versions.node')"
if [ "$(printf '%s\n%s\n' "$REQUIRED_NODE" "$CURRENT_NODE" | sort -V | head -n1)" != "$REQUIRED_NODE" ]; then
  echo "Node.js $CURRENT_NODE is too old; Expo SDK 58 needs $REQUIRED_NODE or newer." >&2
  echo "With nvm: run 'nvm install && nvm use' in this folder (reads .nvmrc)." >&2
  echo "With Homebrew: 'brew install node@22' and follow its PATH instructions." >&2
  exit 1
fi

# Use bunx if the project uses bun, otherwise npx (see AGENTS.md).
if [ -f bun.lock ] || [ -f bun.lockb ]; then RUN="bunx"; else RUN="npx"; fi

echo "==> Installing Supabase packages (SDK-compatible versions)"
$RUN expo install @supabase/supabase-js expo-sqlite

echo "==> Checking .env"
if [ ! -f .env ]; then
  cp .env.example .env
  echo "    Created .env from .env.example."
  echo "    Fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
  echo "    (Supabase dashboard -> Project Settings -> API Keys)."
elif grep -q "your-project-ref\|sb_publishable_xxx" .env; then
  echo "    .env still has placeholder values. Update it before running the app."
else
  echo "    .env found."
fi

echo "==> Typechecking"
$RUN tsc --noEmit

echo "==> Linting"
if ls eslint.config.* .eslintrc* >/dev/null 2>&1; then
  $RUN expo lint
else
  echo "    No ESLint config yet. Run '$RUN expo lint' once to set it up (it asks a question)."
fi

echo "==> Done. Start the app with: $RUN expo start"
