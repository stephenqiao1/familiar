// Records the macOS screen with ffmpeg (avfoundation) while `pnpm region-demo --record <file.mp4>` runs,
// and finalises the MP4 cleanly when the tour finishes.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";

export interface Recorder {
  file: string;
  stop(): Promise<void>;
}

/** Finds the first "Capture screen" device index reported by ffmpeg avfoundation on macOS. */
export function detectScreenIndex(): string {
  let stderr = "";
  try {
    execFileSync("ffmpeg", ["-f", "avfoundation", "-list_devices", "true", "-i", ""], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    stderr = (err as { stderr?: string }).stderr ?? "";
  }
  const match = /\[(\d+)\]\s+Capture screen 0/i.exec(stderr) ?? /\[(\d+)\]\s+Capture screen/i.exec(stderr);
  return match?.[1] ?? "1";
}

/** Brings the Minecraft Java game window to the foreground on macOS using its exact JVM PID. */
export function focusMinecraftWindow(): void {
  try {
    const psOut = execFileSync("ps", ["-axo", "pid=,args="], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const line = psOut.split("\n").find((l) => l.includes("net.minecraft.client.main.Main"));
    const pid = line?.trim().split(/\s+/)[0];
    if (pid && /^\d+$/.test(pid)) {
      execFileSync(
        "osascript",
        ["-e", `tell application "System Events" to set frontmost of (first process whose unix id is ${pid}) to true`],
        { stdio: "ignore" },
      );
      return;
    }
    execFileSync(
      "osascript",
      [
        "-e",
        'tell application "System Events" to set frontmost of (first process whose name is "java" or displayed name contains "Minecraft" and name is not "launcher") to true',
      ],
      { stdio: "ignore" },
    );
  } catch {
    // Non-fatal if Minecraft is on a separate Space or uses another process name
  }
}

export function startRecording(outputFile: string, screenIndex?: string, focusWindow = false): Recorder {
  mkdirSync(dirname(outputFile), { recursive: true });
  if (focusWindow) focusMinecraftWindow();
  const device = screenIndex ?? detectScreenIndex();
  console.log(`Recording screen device [${device}] to ${outputFile}...`);
  const child = spawn(
    "ffmpeg",
    [
      "-y",
      "-f",
      "avfoundation",
      "-pixel_format",
      "uyvy422",
      "-framerate",
      "30",
      "-i",
      `${device}:none`,
      "-vf",
      "scale=min(1920\\,iw):-2",
      "-r",
      "30",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "21",
      "-pix_fmt",
      "yuv420p",
      outputFile,
    ],
    { stdio: ["pipe", "ignore", "pipe"] },
  );

  let errTail = "";
  let exited = false;
  child.stderr.on("data", (chunk: Buffer) => {
    errTail = (errTail + chunk.toString("utf8")).slice(-1200);
  });
  child.once("exit", () => {
    exited = true;
  });

  return {
    file: outputFile,
    async stop() {
      if (!exited) {
        try {
          child.stdin.write("q\n");
          child.stdin.end();
        } catch {
          // ignore broken pipe
        }
        const tInt = setTimeout(() => {
          if (!exited) child.kill("SIGINT");
        }, 1200);
        const tKill = setTimeout(() => {
          if (!exited) child.kill("SIGKILL");
        }, 5000);
        await new Promise<void>((resolve) => child.once("exit", () => resolve()));
        clearTimeout(tInt);
        clearTimeout(tKill);
      }
      if (existsSync(outputFile) && statSync(outputFile).size > 0) {
        const mb = (statSync(outputFile).size / (1024 * 1024)).toFixed(1);
        console.log(`Saved demo video: ${outputFile} (${mb} MB)`);
      } else {
        console.warn(`Warning: ${outputFile} was not created. Last ffmpeg output:\n${errTail.trim()}`);
      }
    },
  };
}
