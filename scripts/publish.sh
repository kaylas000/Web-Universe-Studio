#!/usr/bin/env bash
# scripts/publish.sh — кнопка «Опубликовать» для терминала (К-15, git flow)
# Делает всё, что не может сделать браузерная страница: проверяет приёмку,
# коммитит и пушит main в GitHub. Запуск: bash scripts/publish.sh [сообщение]
set -euo pipefail
cd "$(dirname "$0")/.."

MSG="${1:-chore: publish $(date -u +%Y-%m-%dT%H:%M:%SZ)}"
REMOTE_URL="https://github.com/kaylas000/Web-Universe-Studio.git"

echo "[publish] 1/4 гигиена + тесты движка…"
node scripts/ci-gate.mjs >/dev/null
npm test --silent >/dev/null 2>&1 || { echo "[publish] ✗ тесты красные — публикация отменена"; exit 1; }

echo "[publish] 2/4 приёмка DoD…"
bash scripts/acceptance_test.sh >/dev/null 2>&1 || { echo "[publish] ✗ приёмка не пройдена — публикация отменена"; exit 1; }

echo "[publish] 3/4 коммит…"
git add -A
if ! git diff --cached --quiet; then
  git commit -q -m "feat: $MSG"
fi

echo "[publish] 4/4 push main → GitHub…"
git push "$REMOTE_URL" main:main
echo "[publish] ✓ опубликовано: $(git rev-parse --short HEAD) в https://github.com/kaylas000/Web-Universe-Studio"
