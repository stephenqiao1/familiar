// Disposable Minecraft worlds. Only staged trials build a platform.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

const stop = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop.abort());
export const wait = ms => sleep(ms, undefined, { signal: stop.signal });
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", timeout: 60000 }).trim();

export function stagedWorld(i, seed, sweep) {
  return trialWorld(i, seed, sweep, { platform: true });
}

export async function trialWorld(i, seed, sweep, { platform = false, longitudinal = false } = {}) {
  assert.ok(Number.isSafeInteger(seed));
  docker("volume", "inspect", "familiar-world");
  const id = docker("run", "--pull=never", "--rm", "-d", "--cpus=3.5", "--memory=1920m",
    "-p", "127.0.0.1::25565", "--mount", "type=volume,source=familiar-world,target=/snapshot,readonly",
    "--entrypoint", "sh", "itzg/minecraft-server", "-ec", "mkdir /tmp/test; exec sleep 7200");
  const sh = command => docker("exec", id, "sh", "-ec", "cd /tmp/test && " + command);
  function cmd(lines) {
    const out = execFileSync("docker", ["exec", "-i", id, "sh", "-ec",
      'cd /tmp/test; export RCON_PASSWORD=$(sed -n "s/^rcon.password=//p" server.properties); exec rcon-cli'],
      { input: lines.join("\n") + "\n", encoding: "utf8", timeout: 20000 });
    assert.doesNotMatch(out, /Unknown or incomplete|Incorrect argument|Failed to execute|No player was found/);
    return out;
  }
  try {
    const port = docker("port", id, "25565/tcp").split(":").at(-1);
    sh(`cp /snapshot/eula.txt /snapshot/minecraft_server.1.21.11.jar .
cp -r /snapshot/libraries /snapshot/versions .
cat > server.properties <<EOF_SETUP
level-seed=${seed}
online-mode=false
allow-flight=${longitudinal}
spawn-protection=0
enable-rcon=true
rcon.password=$(cat /proc/sys/kernel/random/uuid)
difficulty=easy
view-distance=6
simulation-distance=4
pause-when-empty-seconds=0
EOF_SETUP`);
    docker("exec", "-d", id, "sh", "-ec", "cd /tmp/test && exec java -XX:ActiveProcessorCount=3 -Xms512M -Xmx1190M -jar minecraft_server.1.21.11.jar nogui >server.log 2>&1");
    for (let n = 0; !sh("tail -30 server.log || true").includes("Done ("); n++) {
      assert.ok(n < 130, "Server startup timed out");
      await wait(1000);
    }
    await wait(1000);
    cmd(["gamerule spawn_mobs false", "gamerule advance_time false", "gamerule advance_weather false",
      "time set 1000", "gamerule respawn_radius 0", "gamerule natural_health_regeneration false",
      "weather clear 3600s"]);
    if (longitudinal) {
      assert.ok(cmd(["seed"]).includes("Seed: [" + seed + "]"));
      cmd(["forceload add -16 -16 16 16"]);
      await wait(1000);
      const stats = () => {
        const files = JSON.parse(sh("cat usercache.json"));
        return Object.fromEntries(files.map(({ name, uuid }) => {
          assert.match(uuid, /^[0-9a-f-]{36}$/i);
          return [name, JSON.parse(sh("cat world/stats/" + uuid + ".json")).stats];
        }));
      };
      return await sweep({ i, seed, port, cmd, stats });
    }
    if (!platform) {
      assert.ok(cmd(["seed"]).includes("Seed: [" + seed + "]"));
      return await sweep({ i, seed, port });
    }
    cmd(["forceload add -32 -32 32 32"]);
    await wait(1000);
    assert.match(cmd(["fill -22 205 -22 22 205 22 stone", "setworldspawn 0 206 0"]), /Successfully filled 2025/);
    await sweep({ i, seed, port, cmd });
  } finally {
    // Other worlds can still be measuring their last few seconds.
    await promisify(execFile)("docker", ["stop", "-t", "2", id], { timeout: 60000 });
  }
}
