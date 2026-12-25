#!/usr/bin/env bash
set -euo pipefail
umask 077

repo=$(cd "$(dirname "$0")/.." && pwd)
stage=$(mktemp -d "${TMPDIR:-/tmp}/nexalearn-staging.XXXXXXXX")
printf 'Thư mục build và bằng chứng staging: %s\n' "$stage"
mkdir "$stage/frontend" "$stage/evidence"
exec > >(tee "$stage/evidence/run.log") 2>&1

# Copy build inputs explicitly so production secrets and old bundles stay outside staging.
cd "$repo/frontend"
cp -R src public tests index.html package.json package-lock.json \
  vite.config.js tailwind.config.js postcss.config.js "$stage/frontend/"
cd "$stage/frontend"
node tests/lms-qa.test.mjs
npm ci --include=dev --include=optional --no-audit --no-fund
if [[ ! -x node_modules/.bin/vite ]]; then
  echo "npm ci chưa cài được Vite. Kiểm tra kết nối npm registry và log cài đặt phía trên." >&2
  exit 1
fi
env -i PATH="$PATH" HOME="$HOME" npm run build
test -s dist/index.html

# Install the browser harness outside the app so its lockfile stays intact.
npm install --prefix "$stage" --no-save --no-package-lock --no-audit --no-fund playwright@1.56.1
export PLAYWRIGHT_BROWSERS_PATH="$stage/browsers"
"$stage/node_modules/.bin/playwright" install chromium
env -u NEXALEARN_QA_BROWSER_URL NEXALEARN_QA_BROWSER_EVIDENCE="$stage/evidence" \
  node tests/lms-browser-smoke.mjs
printf 'Build: %s/frontend/dist\nẢnh và log: %s/evidence\n' "$stage" "$stage"
