#!/usr/bin/env bash
# Connects Claude Code to the Supabase and Expo MCP servers for SnapIt.
# Usage (from the project root): ./setup-mcp.sh
set -euo pipefail

cd "$(dirname "$0")"

if [ -f bun.lock ] || [ -f bun.lockb ]; then RUN="bunx"; else RUN="npx"; fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required. Run ./setup-supabase.sh first." >&2
  exit 1
fi

# --- Supabase MCP (project-scoped, written to .mcp.json) ---------------------
echo "==> Configuring Supabase MCP in .mcp.json"
PROJECT_REF=""
if [ -f .env ]; then
  # EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
  PROJECT_REF="$(sed -n 's#^EXPO_PUBLIC_SUPABASE_URL=https://\([a-z0-9]*\)\.supabase\.co.*#\1#p' .env | head -n1)"
  [ "$PROJECT_REF" = "your" ] && PROJECT_REF=""
fi

# Only the tool groups this project needs. Add "account" to manage other projects.
FEATURES="docs%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching"
URL="https://mcp.supabase.com/mcp?features=$FEATURES"
if [ -n "$PROJECT_REF" ]; then
  URL="https://mcp.supabase.com/mcp?project_ref=$PROJECT_REF&features=$FEATURES"
  echo "    Scoped to Supabase project: $PROJECT_REF"
else
  echo "    No project URL in .env yet, so the server isn't scoped to one project."
  echo "    Fill in .env and re-run this script to scope it."
fi

# Merge into .mcp.json, keeping any other servers already there.
SUPABASE_MCP_URL="$URL" node -e '
const fs = require("fs");
const p = ".mcp.json";
const cfg = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : {};
cfg.mcpServers = cfg.mcpServers || {};
cfg.mcpServers.supabase = { type: "http", url: process.env.SUPABASE_MCP_URL };
fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n");
'

# --- Expo MCP (via the official Expo plugin for Claude Code) -----------------
echo "==> Installing the Expo plugin for Claude Code (registers the Expo MCP server)"
if command -v claude >/dev/null 2>&1; then
  claude plugin install expo@claude-plugins-official || echo "    Plugin may already be installed; continuing."
else
  echo "    Claude Code CLI not found. Install it, then run:"
  echo "      claude plugin install expo@claude-plugins-official"
fi

echo "==> Installing expo-mcp (dev-only; enables screenshots, taps and DevTools via the dev server)"
$RUN expo install expo-mcp --dev

echo "==> Adding 'npm run start:mcp' script"
node -e '
const fs = require("fs");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
pkg.scripts = pkg.scripts || {};
pkg.scripts["start:mcp"] = "EXPO_UNSTABLE_MCP_SERVER=1 expo start";
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
'

cat <<MSG
==> Done. To finish:
  1. Run 'claude' in this folder, type /mcp, and authenticate both
     'supabase' and 'expo' (each opens a browser sign-in).
  2. For Expo's local tools, start the app with: npm run start:mcp
     (reconnect via /mcp whenever the dev server restarts).
MSG
