#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then echo "Node.js is not installed. Install the LTS version from https://nodejs.org/"; open https://nodejs.org/; read -r; exit 1; fi
[ -d node_modules/remotion ] || npm ci || { echo "Install failed. Check your internet."; read -r; exit 1; }
node server/index.js
