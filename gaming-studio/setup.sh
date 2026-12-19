#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
mode=${1:---preflight}
case "$mode" in --preflight|--start) ;; *) echo "Usage: bash setup.sh [--preflight|--start]" >&2; exit 2 ;; esac
export GAMING_LIBRARY="${GAMING_LIBRARY:-/mnt/d/JL-Gaming-Studio}"
export GAMING_PORT="${GAMING_PORT:-3110}"
[[ "$GAMING_PORT" =~ ^[0-9]{1,5}$ ]] && (( 10#$GAMING_PORT >= 1024 && 10#$GAMING_PORT <= 65535 )) || { echo "Invalid port"; exit 1; }
# Avoid creating a fake /mnt/d directory when the Windows drive is absent.
mountpoint -q /mnt/d || { echo "D: is not mounted in WSL; stop."; exit 1; }
[[ "$GAMING_LIBRARY" == /mnt/d/* ]] || { echo "Library must be under the mounted D: drive."; exit 1; }
library_real=$(realpath -m -- "$GAMING_LIBRARY")
[[ "$library_real" == /mnt/d/* ]] || { echo "Library resolves outside D:; stop."; exit 1; }
export GAMING_LIBRARY="$library_real"
command -v docker >/dev/null
docker compose version
docker info --format 'Docker root: {{.DockerRootDir}}'
echo "=== storage ==="
df -h / /mnt/d
echo "=== existing containers (read only) ==="
docker ps --format 'table {{.Names}}\t{{.Ports}}'
echo "=== listening ports ==="
ss -ltn
echo "=== memory ==="
free -h
echo "Proposed library: $GAMING_LIBRARY"
echo "Proposed local port: $GAMING_PORT"
if [[ "$mode" == --preflight ]]; then
  echo "Read-only preflight complete. No folders or services created."
  exit 0
fi
# New installs only. Existing stack management is a separate, explicit operation.
[[ ! -e .env ]] || { echo "Existing .env found; refusing to overwrite. Use docker compose ps to inspect."; exit 1; }
if ss -H -ltn "sport = :$GAMING_PORT" | grep -q .; then
  echo "Port already occupied; no changes made."; exit 1
fi
# Conservative initial-deployment thresholds, not a claim about future usage.
if mountpoint -q /mnt/c; then
  c_free_kb=$(df -Pk /mnt/c | awk 'NR==2 {print $4}')
  (( c_free_kb >= 20*1024*1024 )) || { echo "Less than 20 GiB free on C:; stop."; exit 1; }
fi
mem_available_kb=$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)
(( mem_available_kb >= 2*1024*1024 )) || { echo "Less than 2 GiB available WSL memory; stop."; exit 1; }
command -v openssl >/dev/null
mkdir -p -- "$GAMING_LIBRARY/roms" "$GAMING_LIBRARY/bios"
umask 077
( set -o noclobber
  printf 'DB_PASSWD=%s\nDB_ROOT_PASSWD=%s\nROMM_AUTH_SECRET_KEY=%s\nGAMING_LIBRARY=%s\nGAMING_PORT=%s\n' \
    "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$GAMING_LIBRARY" "$GAMING_PORT" > .env
)
docker compose config --quiet
docker compose up -d
docker compose ps
echo "Open http://localhost:$GAMING_PORT on the host. Complete the RomM admin setup locally."
