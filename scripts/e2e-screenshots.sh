#!/usr/bin/env bash
# Runs the screenshot tests (e2e/screenshots.config.ts) with the browser of the Playwright container image of the pinned Playwright version, the one place the images are rendered (decision 7 of the
# design-system plan). The tests and the dev servers run on this machine; the browser in the container reaches them through the Playwright connection. The backends must be running (AGENTS.md).
#   pnpm e2e:screenshots            compare with the committed images
#   pnpm e2e:screenshots:update     write the images again (review the change before committing it)
# Further arguments go to `playwright test` (e.g. `-g invoices`). E2E_SCREENSHOTS_PORT changes the port of the browser server (default 3123); E2E_SCREENSHOTS_CONFIG another configuration (the web
# project's screenshots: e2e/web-screenshots.config.ts, run by the browser proof of eolent-dotnet, see AGENTS.md).
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p 'require("./package.json").devDependencies["@playwright/test"]')
image="mcr.microsoft.com/playwright:v${version}-noble"
port="${E2E_SCREENSHOTS_PORT:-3123}"
name="eolent-screenshots-$$"
. "$(dirname "$0")/retry.sh"
pull_image "$image"
docker run -d --rm --init --name "$name" -p "127.0.0.1:${port}:3000" --user pwuser --workdir /home/pwuser "$image" \
  /bin/sh -c "npx -y playwright@${version} run-server --port 3000 --host 0.0.0.0" > /dev/null
trap 'docker stop "$name" > /dev/null 2>&1 || true' EXIT
for _ in $(seq 1 120); do
  if docker logs "$name" 2>&1 | grep -q "Listening on"; then
    break
  fi
  if ! docker inspect "$name" > /dev/null 2>&1; then
    echo "The Playwright container stopped while starting." >&2
    exit 1
  fi
  sleep 1
done
if ! docker logs "$name" 2>&1 | grep -q "Listening on"; then
  echo "The Playwright browser server did not start within 120 seconds:" >&2
  docker logs "$name" >&2
  exit 1
fi
E2E_SCREENSHOTS_WS="ws://127.0.0.1:${port}/" pnpm exec playwright test --config "${E2E_SCREENSHOTS_CONFIG:-e2e/screenshots.config.ts}" "$@"
