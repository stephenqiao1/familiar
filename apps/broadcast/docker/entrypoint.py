#!/usr/bin/env python3
"""
Headless Minecraft 1.21.11 Camera Client + Xvfb + Low-Latency MJPEG HTTP Streamer.
Mounts host's Minecraft installation at `/mc-host` (read-only) so zero Mojang assets or common JARs
need to be re-downloaded, launches `FamiliarLens` directly into multiplayer (`--quickPlayMultiplayer`),
and serves `/stream.mjpeg`, `/frame.jpg`, and `/health` on port 8090.
"""

from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import glob
import json
import os
import shutil
import subprocess
import threading
import time
import zipfile

WIDTH = int(os.environ.get("MC_WIDTH", "1024"))
HEIGHT = int(os.environ.get("MC_HEIGHT", "576"))
FPS = int(os.environ.get("MC_FPS", "32"))
MC_HEAP = os.environ.get("MC_HEAP", "3G")
MC_VERSION = os.environ.get("MC_VERSION", "1.21.11")
MC_USERNAME = os.environ.get("MC_USERNAME", "FamiliarLens")
MC_SERVER = os.environ.get("MC_SERVER", "host.docker.internal:25565")
MC_HOST_DIR = os.environ.get("MC_HOST_DIR", "/mc-host")
RUN_DIR = "/tmp/mc-run"
NATIVES_DIR = "/tmp/mc-natives"

frame_cond = threading.Condition()
latest_jpeg = b""
frame_seq = 0
mc_proc = None
mc_logs = deque(maxlen=45)


def extract_linux_natives():
    os.makedirs(NATIVES_DIR, exist_ok=True)
    for jar_path in glob.glob("/opt/mc-linux-libs/*.jar"):
        try:
            with zipfile.ZipFile(jar_path, "r") as zf:
                for member in zf.namelist():
                    if member.endswith(".so") or ".so." in member:
                        base = os.path.basename(member)
                        if base:
                            with zf.open(member) as src, open(os.path.join(NATIVES_DIR, base), "wb") as dst:
                                shutil.copyfileobj(src, dst)
        except Exception as exc:
            print(f"[natives] warn {jar_path}: {exc}")


def write_mc_options():
    os.makedirs(RUN_DIR, exist_ok=True)
    options = [
        "version:4671",
        "pauseOnLostFocus:false",
        "onboardAccessibility:false",
        "skipMultiplayerWarning:true",
        "joinedFirstServer:true",
        "tutorialStep:none",
        "renderDistance:6",
        "simulationDistance:5",
        "graphicsMode:0",
        'renderClouds:"fast"',
        "particles:2",
        "maxFps:60",
        "enableVsync:false",
        "biomeBlendRadius:0",
        "mipmapLevels:0",
        "entityShadows:false",
        "ao:false",
        "fullscreen:false",
        f"overrideWidth:{WIDTH}",
        f"overrideHeight:{HEIGHT}",
        "guiScale:2",
        "chatVisibility:2",
        "subtitles:false",
        "soundCategory_master:0.0",
        "fov:0.0",
    ]
    with open(os.path.join(RUN_DIR, "options.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(options) + "\n")


def build_mc_command():
    manifest_path = os.path.join(MC_HOST_DIR, "versions", MC_VERSION, f"{MC_VERSION}.json")
    jar_path = os.path.join(MC_HOST_DIR, "versions", MC_VERSION, f"{MC_VERSION}.jar")
    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    cp = []
    for lib in manifest.get("libraries", []):
        if lib.get("rules"):
            continue
        rel = lib.get("downloads", {}).get("artifact", {}).get("path")
        if rel:
            full = os.path.join(MC_HOST_DIR, "libraries", rel)
            if os.path.exists(full):
                cp.append(full)

    cp.extend(sorted(glob.glob("/opt/mc-linux-libs/*.jar")))
    cp.append(jar_path)

    asset_index = manifest.get("assetIndex", {}).get("id", "29")
    main_class = manifest.get("mainClass", "net.minecraft.client.main.Main")

    return [
        "java",
        f"-Xmx{MC_HEAP}",
        "-Xms2G",
        "-XX:+UseZGC",
        "-XX:+ZGenerational",
        "-XX:+AlwaysPreTouch",
        f"-Djava.library.path={NATIVES_DIR}",
        f"-Dorg.lwjgl.librarypath={NATIVES_DIR}",
        f"-Djna.tmpdir={NATIVES_DIR}",
        f"-Dio.netty.native.workdir={NATIVES_DIR}",
        "-Dminecraft.launcher.brand=familiar-tv",
        "-Dminecraft.launcher.version=1.0",
        "-cp",
        ":".join(cp),
        main_class,
        "--username",
        MC_USERNAME,
        "--version",
        MC_VERSION,
        "--gameDir",
        RUN_DIR,
        "--assetsDir",
        os.path.join(MC_HOST_DIR, "assets"),
        "--assetIndex",
        asset_index,
        "--uuid",
        "00000000-0000-3000-8000-00000000ca11",
        "--accessToken",
        "0",
        "--versionType",
        "release",
        "--width",
        str(WIDTH),
        "--height",
        str(HEIGHT),
        "--quickPlayMultiplayer",
        MC_SERVER,
    ]


def minecraft_supervisor_loop():
    global mc_proc
    extract_linux_natives()
    while True:
        write_mc_options()
        cmd = build_mc_command()
        print(f"[mc] Launching Minecraft {MC_VERSION} as {MC_USERNAME} -> {MC_SERVER}")
        mc_proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        assert mc_proc.stdout is not None
        for line in mc_proc.stdout:
            clean = line.rstrip()
            if clean:
                mc_logs.append(clean)
                if any(k in clean for k in ("Setting user", "LWJGL", "Connecting to", "Exception", "ERROR", "Stopping")):
                    print(f"[mc] {clean}")
        code = mc_proc.wait()
        print(f"[mc] Minecraft exited with code {code}; restarting in 4s...")
        time.sleep(4)


def ffmpeg_capture_loop():
    global latest_jpeg, frame_seq
    cmd = [
        "ffmpeg",
        "-loglevel",
        "error",
        "-f",
        "x11grab",
        "-draw_mouse",
        "0",
        "-framerate",
        str(FPS),
        "-video_size",
        f"{WIDTH}x{HEIGHT}",
        "-i",
        ":99.0+0,0",
        "-vf",
        "format=yuvj420p",
        "-threads",
        "4",
        "-c:v",
        "mjpeg",
        "-q:v",
        "5",
        "-f",
        "image2pipe",
        "-",
    ]
    while True:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, bufsize=0)
        assert proc.stdout is not None
        buf = bytearray()
        try:
            while True:
                chunk = proc.stdout.read(32768)
                if not chunk:
                    break
                buf.extend(chunk)
                while True:
                    soi = buf.find(b"\xff\xd8")
                    if soi < 0:
                        buf.clear()
                        break
                    if soi > 0:
                        del buf[:soi]
                    eoi = buf.find(b"\xff\xd9", 2)
                    if eoi < 0:
                        break
                    jpg = bytes(buf[: eoi + 2])
                    del buf[: eoi + 2]
                    with frame_cond:
                        latest_jpeg = jpg
                        frame_seq += 1
                        frame_cond.notify_all()
        finally:
            proc.kill()
            proc.wait()
        time.sleep(1)


class StreamHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def do_GET(self):
        if self.path.startswith("/health"):
            alive = mc_proc is not None and mc_proc.poll() is None
            in_world = any("Connecting to" in ln or "Loaded" in ln for ln in mc_logs)
            body = json.dumps(
                {
                    "ok": True,
                    "mcAlive": alive,
                    "inWorld": in_world,
                    "frameSeq": frame_seq,
                    "frameBytes": len(latest_jpeg),
                    "mcServer": MC_SERVER,
                    "logs": list(mc_logs)[-12:],
                }
            ).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if self.path.startswith("/frame.jpg"):
            with frame_cond:
                jpg = latest_jpeg
            if not jpg:
                self.send_response(503)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(jpg)))
            self.end_headers()
            self.wfile.write(jpg)
            return

        if self.path.startswith("/stream.mjpeg"):
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=mcframe")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.send_header("Pragma", "no-cache")
            self.end_headers()
            seen_seq = -1
            try:
                while True:
                    with frame_cond:
                        if frame_seq == seen_seq:
                            frame_cond.wait(timeout=2.0)
                        if frame_seq == seen_seq or not latest_jpeg:
                            continue
                        seen_seq = frame_seq
                        jpg = latest_jpeg
                    header = (
                        b"--mcframe\r\n"
                        b"Content-Type: image/jpeg\r\n"
                        b"Content-Length: " + str(len(jpg)).encode("ascii") + b"\r\n\r\n"
                    )
                    self.wfile.write(header)
                    self.wfile.write(jpg)
                    self.wfile.write(b"\r\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                return

        self.send_response(404)
        self.end_headers()


def main():
    xvfb = subprocess.Popen(
        [
            "Xvfb",
            ":99",
            "-screen",
            "0",
            f"{WIDTH}x{HEIGHT}x24",
            "-ac",
            "+extension",
            "GLX",
            "+render",
            "-noreset",
            "-nocursor",
        ]
    )
    time.sleep(0.8)
    subprocess.Popen(["openbox"])
    time.sleep(0.4)

    threading.Thread(target=minecraft_supervisor_loop, daemon=True).start()
    threading.Thread(target=ffmpeg_capture_loop, daemon=True).start()

    server = ThreadingHTTPServer(("0.0.0.0", 8090), StreamHandler)
    print(f"[stream] Headless Minecraft camera server listening on :8090 ({WIDTH}x{HEIGHT}@{FPS}fps)")
    try:
        server.serve_forever()
    finally:
        xvfb.terminate()


if __name__ == "__main__":
    main()
