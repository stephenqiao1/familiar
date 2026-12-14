#!/usr/bin/env bash
# Manages the Familiar Docker stack (`familiar-m6` server + `familiar-mc-cam` headless broadcast client)
# with Easy-mode survival defaults, 2-bed starter camp provisioning, world reset, and Apple Silicon tuning.

set -euo pipefail

ACTION="${1:-status}"
shift || true

SERVER_CONTAINER="${MC_CONTAINER:-familiar-m6}"
CAM_CONTAINER="familiar-mc-cam"
CAM_IMAGE="familiar-mc-cam:latest"
MC_DIFFICULTY="${MC_DIFFICULTY:-easy}"
RESET_SEED="${MC_SEED:-}"
WIPE_BRAINS=0

while [ $# -gt 0 ]; do
  case "$1" in
    --seed)
      RESET_SEED="${2:-}"
      shift 2 || true
      ;;
    --wipe-brains)
      WIPE_BRAINS=1
      shift
      ;;
    --all)
      STOP_ALL=1
      shift
      ;;
    *)
      shift
      ;;
  esac
done

MC_HOST_DIR="${MC_HOST_DIR:-$HOME/Library/Application Support/minecraft}"
if [ ! -d "$MC_HOST_DIR" ] && [ -d "$HOME/.minecraft" ]; then
  MC_HOST_DIR="$HOME/.minecraft"
fi

VM_MEM_BYTES="$(docker info --format '{{.MemTotal}}' 2>/dev/null | head -n 1 || true)"
if [ -z "$VM_MEM_BYTES" ] || [ "$VM_MEM_BYTES" = "0" ]; then VM_MEM_BYTES=8589934592; fi
VM_CPUS="$(docker info --format '{{.NCPU}}' 2>/dev/null | head -n 1 || true)"
if [ -z "$VM_CPUS" ] || [ "$VM_CPUS" = "0" ]; then VM_CPUS=10; fi
VM_MEM_GB=$(( VM_MEM_BYTES / 1024 / 1024 / 1024 ))

if [ "$VM_MEM_GB" -ge 12 ]; then
  SERVER_MEM="${MC_SERVER_MEM:-4G}"
  CAM_MEM="${MC_CAM_HEAP:-4G}"
else
  SERVER_MEM="${MC_SERVER_MEM:-2560M}"
  CAM_MEM="${MC_CAM_HEAP:-3G}"
fi

LP_THREADS="${LP_NUM_THREADS:-$(( VM_CPUS > 4 ? VM_CPUS - 2 : 4 ))}"
CAM_CPUS=$(( VM_CPUS > 2 ? VM_CPUS - 1 : VM_CPUS ))

wait_for_rcon() {
  local max_tries=45
  local i=0
  printf "Waiting for Minecraft server RCON (%s)..." "$SERVER_CONTAINER"
  while [ "$i" -lt "$max_tries" ]; do
    if docker exec "$SERVER_CONTAINER" rcon-cli list >/dev/null 2>&1; then
      printf " ready!\n"
      return 0
    fi
    printf "."
    sleep 2
    i=$(( i + 1 ))
  done
  printf "\n"
  echo "Timed out waiting for $SERVER_CONTAINER RCON." >&2
  return 1
}

setup_starter_camp() {
  echo "Provisioning starter camp (difficulty=${MC_DIFFICULTY}, forested dry-land spawn with 2 beds + 1 chest)..."
  docker exec "$SERVER_CONTAINER" rcon-cli "difficulty ${MC_DIFFICULTY}" >/dev/null

  # 1. Locate the nearest forest biome so fresh resets always start on dry land beside real trees rather than ocean/barren plains.
  local locate_raw target_xz bx bz
  locate_raw="$(docker exec "$SERVER_CONTAINER" rcon-cli "locate biome #minecraft:is_forest" 2>/dev/null || true)"
  target_xz="$(python3 -c '
import re, sys
m = re.search(r"\[([-\d]+),\s*[-\d~]+,\s*([-\d]+)\]", sys.argv[1])
print(f"{m.group(1)} {m.group(2)}" if m else "0 0")
' "$locate_raw")"
  read -r bx bz <<< "$target_xz"

  # 2. Force-load a 3x3 chunk neighborhood around (bx, bz) so terrain generates before probing ground height.
  local fl_x1=$(( bx - 24 ))
  local fl_z1=$(( bz - 24 ))
  local fl_x2=$(( bx + 24 ))
  local fl_z2=$(( bz + 24 ))
  docker exec "$SERVER_CONTAINER" rcon-cli "forceload add ${fl_x1} ${fl_z1} ${fl_x2} ${fl_z2}" >/dev/null 2>&1 || true

  # 3. Pass 1: wait for chunk generation & spread marker onto dry non-water surface near (bx, bz).
  docker exec "$SERVER_CONTAINER" rcon-cli "kill @e[tag=familiar_spawn_probe]" >/dev/null 2>&1 || true
  docker exec "$SERVER_CONTAINER" rcon-cli "summon marker ${bx} 200 ${bz} {Tags:[\"familiar_spawn_probe\"]}" >/dev/null

  local attempt=0 pos_raw="" coords="" px="$bx" py="68" pz="$bz"
  while [ "$attempt" -lt 8 ]; do
    docker exec "$SERVER_CONTAINER" rcon-cli "spreadplayers ${bx} ${bz} 0 20 false @e[tag=familiar_spawn_probe]" >/dev/null 2>&1 || true
    pos_raw="$(docker exec "$SERVER_CONTAINER" rcon-cli "data get entity @e[tag=familiar_spawn_probe,limit=1] Pos" 2>/dev/null || true)"
    coords="$(python3 -c '
import math, re, sys
m = re.search(r"\[([-\d.]+)d,\s*([-\d.]+)d,\s*([-\d.]+)d\]", sys.argv[1])
if not m:
    print("")
else:
    x = math.floor(float(m.group(1)))
    y = int(round(float(m.group(2))))
    z = math.floor(float(m.group(3)))
    print("" if y >= 195 else f"{x} {y} {z}")
' "$pos_raw")"
    if [ -n "$coords" ]; then
      read -r px py pz <<< "$coords"
      break
    fi
    sleep 1
    attempt=$(( attempt + 1 ))
  done

  # 4. Pass 2: clear overhanging canopy leaves/trunks ONLY inside the 7x8 camp clearing (leaving all surrounding forest trees intact!)
  #    and re-drop the probe onto true natural ground so the camp sits on the forest floor rather than a treetop.
  docker exec "$SERVER_CONTAINER" rcon-cli "fill $(( px - 3 )) 55 $(( pz - 3 )) $(( px + 3 )) 160 $(( pz + 4 )) air replace #minecraft:leaves" >/dev/null 2>&1 || true
  docker exec "$SERVER_CONTAINER" rcon-cli "fill $(( px - 3 )) 55 $(( pz - 3 )) $(( px + 3 )) 160 $(( pz + 4 )) air replace #minecraft:logs" >/dev/null 2>&1 || true
  docker exec "$SERVER_CONTAINER" rcon-cli "spreadplayers ${px} ${pz} 0 1 false @e[tag=familiar_spawn_probe]" >/dev/null 2>&1 || true
  pos_raw="$(docker exec "$SERVER_CONTAINER" rcon-cli "data get entity @e[tag=familiar_spawn_probe,limit=1] Pos" 2>/dev/null || true)"
  docker exec "$SERVER_CONTAINER" rcon-cli "kill @e[tag=familiar_spawn_probe]" >/dev/null 2>&1 || true

  coords="$(python3 -c '
import math, re, sys
m = re.search(r"\[([-\d.]+)d,\s*([-\d.]+)d,\s*([-\d.]+)d\]", sys.argv[1])
if not m:
    print(f"{sys.argv[2]} {sys.argv[3]} {sys.argv[4]}")
else:
    x = math.floor(float(m.group(1)))
    y = int(round(float(m.group(2))))
    z = math.floor(float(m.group(3)))
    print(f"{sys.argv[2]} {sys.argv[3]} {sys.argv[4]}" if y >= 195 else f"{x} {y} {z}")
' "$pos_raw" "$px" "$py" "$pz")"

  local cx cy cz
  read -r cx cy cz <<< "$coords"

  local x_min=$(( cx - 3 ))
  local x_max=$(( cx + 3 ))
  local z_min=$(( cz - 3 ))
  local z_max=$(( cz + 4 ))
  local base_y=$(( cy - 2 ))
  local floor_y=$(( cy - 1 ))
  local clear_top=$(( cy + 3 ))
  local bed1_x=$(( cx - 1 ))
  local bed2_x=$(( cx + 1 ))
  local bed_head_z=$(( cz - 1 ))
  local bed_foot_z="$cz"
  local spawn_z=$(( cz + 1 ))
  local chest_z=$(( cz + 2 ))

  docker exec "$SERVER_CONTAINER" rcon-cli "fill ${x_min} ${base_y} ${z_min} ${x_max} ${floor_y} ${z_max} dirt" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "fill ${x_min} ${floor_y} ${z_min} ${x_max} ${floor_y} ${z_max} grass_block" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "fill ${x_min} ${cy} ${z_min} ${x_max} ${clear_top} ${z_max} air" >/dev/null

  # Place 2 starter beds (canonical head + foot blocks) and 1 shared camp chest
  docker exec "$SERVER_CONTAINER" rcon-cli "setblock ${bed1_x} ${cy} ${bed_head_z} white_bed[facing=north,part=head] strict" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "setblock ${bed1_x} ${cy} ${bed_foot_z} white_bed[facing=north,part=foot] strict" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "setblock ${bed2_x} ${cy} ${bed_head_z} white_bed[facing=north,part=head] strict" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "setblock ${bed2_x} ${cy} ${bed_foot_z} white_bed[facing=north,part=foot] strict" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "setblock ${cx} ${cy} ${chest_z} chest[facing=north]" >/dev/null

  docker exec "$SERVER_CONTAINER" rcon-cli "setworldspawn ${cx} ${cy} ${spawn_z}" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "gamerule respawn_radius 1" >/dev/null 2>&1 || true
  docker exec "$SERVER_CONTAINER" rcon-cli "time set 1000" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "weather clear" >/dev/null
  docker exec "$SERVER_CONTAINER" rcon-cli "kill @e[type=item,x=${cx},y=${cy},z=${cz},distance=..12]" >/dev/null 2>&1 || true
  docker exec "$SERVER_CONTAINER" rcon-cli "forceload remove all" >/dev/null 2>&1 || true

  echo "Starter camp ready on forest ground at (${cx}, ${cy}, ${spawn_z}): bed1=(${bed1_x},${cy},${bed_head_z}), bed2=(${bed2_x},${cy},${bed_head_z}), chest=(${cx},${cy},${chest_z})."
}

start_stack() {
  local is_reset="${1:-0}"
  echo "=== Docker VM detected: ${VM_CPUS} CPUs, ~${VM_MEM_GB} GB RAM ==="
  if [ "$VM_MEM_GB" -lt 12 ]; then
    echo "Tip: Increase Docker Desktop -> Settings -> Resources -> Memory to 14 GB for 4G+4G headroom."
  fi

  local existing_vol=""
  local world_exists=1

  if docker inspect "$SERVER_CONTAINER" >/dev/null 2>&1; then
    existing_vol="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$SERVER_CONTAINER" || true)"
    local cur_cmd has_rcon_port cur_env
    cur_cmd="$(docker top "$SERVER_CONTAINER" 2>/dev/null | grep java || true)"
    has_rcon_port="$(docker port "$SERVER_CONTAINER" 25575 2>/dev/null || true)"
    cur_env="$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$SERVER_CONTAINER" 2>/dev/null || true)"
    if echo "$cur_cmd" | grep -q -- "-Xmx1G" \
      || [ -z "$has_rcon_port" ] \
      || ! echo "$cur_env" | grep -q "^DIFFICULTY=${MC_DIFFICULTY}$" \
      || ! echo "$cur_env" | grep -q "^SPAWN_PROTECTION=0$"; then
      echo "[1/3] Updating $SERVER_CONTAINER (${SERVER_MEM} RAM, DIFFICULTY=${MC_DIFFICULTY}, SPAWN_PROTECTION=0, preserving volume ${existing_vol:-familiar-world})..."
      docker stop "$SERVER_CONTAINER" >/dev/null 2>&1 || true
      docker rm "$SERVER_CONTAINER" >/dev/null 2>&1 || true
    else
      echo "[1/3] Ensuring $SERVER_CONTAINER is running (${SERVER_MEM}, difficulty=${MC_DIFFICULTY})..."
      docker start "$SERVER_CONTAINER" >/dev/null 2>&1 || true
    fi
  fi

  local vol_name="${existing_vol:-familiar-world}"
  if ! docker volume inspect "$vol_name" >/dev/null 2>&1; then
    world_exists=0
  fi
  if [ "$is_reset" = "1" ]; then
    world_exists=0
  fi

  if ! docker inspect "$SERVER_CONTAINER" >/dev/null 2>&1; then
    local seed_args=()
    if [ -n "$RESET_SEED" ]; then
      seed_args=(-e "SEED=${RESET_SEED}")
    fi
    docker run -d \
      --name "$SERVER_CONTAINER" \
      --cpus=6 \
      -p 25565:25565 \
      -p 127.0.0.1:25575:25575 \
      -v "${vol_name}:/data" \
      -e EULA=TRUE \
      -e TYPE=VANILLA \
      -e VERSION=1.21.11 \
      -e ONLINE_MODE=false \
      -e DIFFICULTY="$MC_DIFFICULTY" \
      -e SPAWN_PROTECTION=0 \
      -e OVERRIDE_SERVER_PROPERTIES=true \
      -e MEMORY="$SERVER_MEM" \
      -e USE_AIKAR_FLAGS=true \
      -e ENABLE_RCON=true \
      -e RCON_PASSWORD=familiar \
      "${seed_args[@]+"${seed_args[@]}"}" \
      itzg/minecraft-server >/dev/null
  fi

  wait_for_rcon
  if [ "$world_exists" = "0" ]; then
    setup_starter_camp
  else
    docker exec "$SERVER_CONTAINER" rcon-cli "difficulty ${MC_DIFFICULTY}" >/dev/null 2>&1 || true
  fi

  echo "[2/3] Building $CAM_IMAGE..."
  docker build -t "$CAM_IMAGE" apps/broadcast/docker

  local server_ip target_addr
  server_ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$SERVER_CONTAINER" | tr -d '[:space:]')"
  target_addr="${server_ip:-host.docker.internal}:25565"

  echo "[3/3] Starting $CAM_CONTAINER (CPUs=${CAM_CPUS}, LP_NUM_THREADS=${LP_THREADS}, Heap=${CAM_MEM}, Target=${target_addr})..."
  docker rm -f "$CAM_CONTAINER" >/dev/null 2>&1 || true
  docker run -d --rm \
    --name "$CAM_CONTAINER" \
    --cpus="$CAM_CPUS" \
    --shm-size=1g \
    -p 127.0.0.1:4322:8090 \
    -v "${MC_HOST_DIR}:/mc-host:ro" \
    -e "MC_SERVER=${target_addr}" \
    -e "MC_HEAP=${CAM_MEM}" \
    -e "LP_NUM_THREADS=${LP_THREADS}" \
    --add-host=host.docker.internal:host-gateway \
    "$CAM_IMAGE" >/dev/null

  echo "Done! Docker stack is running smoothly (difficulty=${MC_DIFFICULTY})."
}

case "$ACTION" in
  up)
    start_stack 0
    ;;

  reset)
    echo "=== Resetting Minecraft World ($SERVER_CONTAINER) ==="
    docker rm -f "$CAM_CONTAINER" >/dev/null 2>&1 || true

    VOL_NAME="familiar-world"
    if docker inspect "$SERVER_CONTAINER" >/dev/null 2>&1; then
      DETECTED_VOL="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$SERVER_CONTAINER" || true)"
      if [ -n "$DETECTED_VOL" ]; then VOL_NAME="$DETECTED_VOL"; fi
      docker stop "$SERVER_CONTAINER" >/dev/null 2>&1 || true
      docker rm "$SERVER_CONTAINER" >/dev/null 2>&1 || true
    fi

    if docker volume inspect "$VOL_NAME" >/dev/null 2>&1; then
      echo "Wiping world save in volume '$VOL_NAME' (keeping cached Minecraft 1.21.11 server jar)..."
      docker run --rm --entrypoint sh -v "${VOL_NAME}:/data" itzg/minecraft-server \
        -c 'rm -rf /data/world /data/world_nether /data/world_the_end /data/usercache.json'
    fi

    if [ "$WIPE_BRAINS" = "1" ]; then
      echo "Wiping persisted bot data in data/ (--wipe-brains)..."
      rm -rf data/Alpha data/Beta
      rm -f data/base.json data/chests.json
    else
      echo "Clearing world-specific coordinates from data/ (preserving learned skills, recipes, & scorebooks)..."
      rm -f data/base.json data/chests.json
      for bot_dir in data/*/; do
        [ -d "$bot_dir" ] || continue
        rm -f "${bot_dir}base.json" "${bot_dir}chests.json" "${bot_dir}map.json" \
              "${bot_dir}memories.json" "${bot_dir}notes.json" "${bot_dir}sites.json" "${bot_dir}body.json"
      done
    fi

    start_stack 1
    ;;

  stop)
    echo "Stopping headless camera ($CAM_CONTAINER)..."
    docker rm -f "$CAM_CONTAINER" >/dev/null 2>&1 || true
    if [ "${STOP_ALL:-0}" = "1" ]; then
      echo "Stopping Minecraft server ($SERVER_CONTAINER)..."
      docker stop "$SERVER_CONTAINER" >/dev/null 2>&1 || true
    fi
    ;;

  status|*)
    echo "=== Docker VM: ${VM_CPUS} CPUs, ~${VM_MEM_GB} GB RAM ==="
    docker stats --no-stream "$SERVER_CONTAINER" "$CAM_CONTAINER" 2>/dev/null || docker ps
    echo ""
    echo "=== Headless Camera Health ==="
    curl -s http://127.0.0.1:4322/health || echo '{"ok":false,"note":"familiar-mc-cam not running"}'
    echo ""
    ;;
esac
