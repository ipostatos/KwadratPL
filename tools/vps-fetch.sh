#!/bin/sh
# OLX + Morizon с VPS (systemd: kwadratpl-fetch.timer -> kwadratpl-fetch.service).
# Otodom режет IP VPS (403) — его собирает GitHub-фетчер (FETCH_SOURCES=otodom).
# Оба берут текущую ленту, оставляют чужие источники, дедупят и шлют целиком.
# Сбор OLX с GitHub Actions НЕ делаем: подозрение, что бан аккаунта был за скрейпинг.
set -eu
: "${INGEST_TOKEN:?INGEST_TOKEN из /opt/kwadratpl/.env}"
ROOT=/opt/kwadratpl
OUT=$(mktemp)
HDR=$(mktemp)
trap 'rm -f "$OUT" "$HDR"' EXIT
# -u: лог в journald сразу, а не в конце (зависание 02.12 было без единой строки);
# FETCH_DEADLINE_S < TimeoutStartSec юнита (10 мин), чтобы успеть отправить собранное
FETCH_SOURCES=olx,morizon MERGE_FROM="$ROOT/webapp/data/listings.json" FETCH_DEADLINE_S=360 \
  "$ROOT/.venv/bin/python" -u "$ROOT/tools/fetch-olx.py" "$OUT"
# токен через файл, а не аргументом: аргументы curl видны в ps
printf 'X-Ingest-Token: %s\n' "$INGEST_TOKEN" > "$HDR"
code=$(curl -s --max-time 60 -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:4200/api/listings \
  -H 'Content-Type: application/json' -H @"$HDR" --data-binary @"$OUT")
echo "ingest HTTP $code"
test "$code" = 200
