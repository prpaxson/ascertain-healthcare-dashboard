#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || "$1" != /* ]] || [[ -e "$1" ]]; then
  printf 'Usage: bash scripts/package-release.sh /absolute/path/to/new-release.tar\n' >&2
  exit 2
fi

cd "$(dirname "${BASH_SOURCE[0]}")/.."
docker compose -p patient-registry-release build api migrate web
docker image save --output "$1" patient-registry-release-api patient-registry-release-migrate patient-registry-release-web
tar -tf "$1" >/dev/null
printf 'Release image archive written to %s\n' "$1"
