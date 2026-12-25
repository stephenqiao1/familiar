// Disposable, larger-than-default staged world. Async RCON leaves the worker
// queue and group clock responsive while commands are running.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { connect } from "@familiar/minecraft";

function docker(args, input = "") {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", args, { timeout: 60000 });
    let output = "";
    child.stdout.on("data", chunk => { output += chunk; });
    child.stderr.resume();
    child.stdin.on("error", reject);
    child.on("error", reject);
    child.on("close", code => code ? reject(new Error("Docker " + args[0] + " failed (" + code + ")")) : resolve(output.trim()));
    child.stdin.end(input);
  });
}

export function positions(n, camps = false) {
  const width = Math.min(n, 10);
  return Array.from({ length: n }, (_, i) => ({
    name: "Camp" + String(i + 1).padStart(2, "0"),
    x: (i % width) * 12 - Math.floor(width / 2) * 12,
    z: (camps ? 96 : 16) * (Math.floor(i / width) - Math.floor((n - 1) / (2 * width))),
  }));
}

export const home = ({ name, x, z }) => "tp " + name + " " + (x + .5) + " 206 " + (z + .5) + " 0 0";

export async function scaleWorld(seed, roster, sweep) {
  const id = await docker(["run", "--pull=never", "--rm", "-d", "--cpus=3.5", "--memory=1920m",
    "-p", "127.0.0.1::25565", "--mount", "type=volume,source=familiar-world,target=/snapshot,readonly",
    "--entrypoint", "sh", "itzg/minecraft-server", "-ec", "mkdir /tmp/test; exec sleep 7200"]);
  const sh = command => docker(["exec", id, "sh", "-ec", "cd /tmp/test && " + command]);
  async function cmd(lines) {
    const result = await docker(["exec", "-i", id, "sh", "-ec",
      'cd /tmp/test; export RCON_PASSWORD=$(sed -n "s/^rcon.password=//p" server.properties); exec rcon-cli'],
      lines.join("\n") + "\n");
    assert.doesNotMatch(result, /Unknown or incomplete|Incorrect argument|Failed to execute|No player was found|too many blocks/);
    return result;
  }
  const empty = async () => {
    for (let tries = 0; !(await cmd(["list"])).includes("0 of a max"); tries++) {
      assert.ok(tries < 30, "Previous players still connected");
      await wait(100);
    }
  };
  const resources = async () => {
    const [us, bytes] = (await sh("awk '/^usage_usec /{print $2}' /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current")).split("\n").map(Number);
    assert.ok(us > 0 && bytes > 0);
    return { at: Date.now(), cpu: us / 1000, bytes };
  };
  try {
    const port = Number((await docker(["port", id, "25565/tcp"])).split(":").at(-1));
    await sh(`cp /snapshot/eula.txt /snapshot/minecraft_server.1.21.11.jar .
cp -r /snapshot/libraries /snapshot/versions .
cat > server.properties <<EOF_SETUP
level-seed=${seed}
online-mode=false
max-players=60
spawn-protection=0
enable-rcon=true
rcon.password=$(cat /proc/sys/kernel/random/uuid)
difficulty=easy
view-distance=3
simulation-distance=3
pause-when-empty-seconds=0
EOF_SETUP`);
    await docker(["exec", "-d", id, "sh", "-ec", "cd /tmp/test && exec java -XX:ActiveProcessorCount=3 -Xms512M -Xmx1190M -jar minecraft_server.1.21.11.jar nogui >server.log 2>&1"]);
    for (let n = 0; !(await sh("tail -30 server.log || true")).includes("Done ("); n++) {
      assert.ok(n < 130, "Server startup timed out");
      await wait(1000);
    }
    const initial = await cmd(["seed", "gamerule spawn_mobs false", "gamerule advance_time false",
      "gamerule advance_weather false", "gamerule natural_health_regeneration false", "gamerule respawn_radius 0",
      "weather clear 3600s", "time set 1000",
      ...(roster.some(b => Math.abs(b.z)>48) ? [...new Set(roster.map(b => b.z))].map(z =>
        `forceload add -80 ${z-8} 64 ${z+8}`) : ["forceload add -80 -48 64 48"])]);
    assert.ok(initial.includes("Seed: [" + seed + "]"));
    await wait(1000);
    // Transparent partitions separate harvest sources while keeping neighbours in range.
    await cmd(roster.map(({ x, z }) =>
      `fill ${x-6} 204 ${z-8} ${x+6} 215 ${z+8} barrier hollow`));
    const reset = () => cmd(["kill @e[type=!player]", "time set 1000",
      ...roster.flatMap(({ x, z }) => [
        `fill ${x-5} 206 ${z-7} ${x+5} 214 ${z+7} air`,
        `fill ${x-5} 205 ${z-7} ${x+5} 205 ${z+7} stone`,
        `fill ${x-2} 206 ${z+seed-43000+2} ${x+2} 206 ${z+seed-43000+2} spruce_log`])]);
    await reset();
    await cmd(["setworldspawn 0 206 0"]);
    // Prepare one private vanilla save per offline name. Restore it between arms
    // only while all players are disconnected. Each bot also gets a fresh app directory.
    for (let j = 0; j < roster.length; j += 5) {
      const group = roster.slice(j, j+5);
      const bodies = [];
      try {
        for (const { name } of group) bodies.push(await connect({ host: "127.0.0.1", port, username: name }));
        await cmd([...group.map(home), "clear @a", "effect give @a instant_health 1 4 true",
          "effect give @a saturation 1 10 true", "give @a iron_axe", "give @a spruce_log 7", "give @a bread 16"]);
        await wait(250);
      } finally { for (const body of bodies) body.quit(); }
      await empty();
    }
    await sh("cp -r world/playerdata initial");
    await sweep({ port, cmd, resources, restore: async () => {
      await empty();
      await sh("cp initial/*.dat world/playerdata/");
      await reset();
    } });
  } finally { await docker(["stop", "-t", "2", id]); }
}
