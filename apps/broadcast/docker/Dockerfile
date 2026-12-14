# Headless Invisible Minecraft 1.21.11 Camera Client (`familiar-mc-cam`)
# Runs official Mojang 1.21.11 inside an off-screen Xvfb 1280x720 virtual display with Mesa llvmpipe
# and streams low-latency MJPEG frames over HTTP :8090 to `@familiar/broadcast`.

FROM eclipse-temurin:21-jre-noble

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    xvfb \
    openbox \
    ffmpeg \
    python3 \
    curl \
    ca-certificates \
    libgl1 \
    libgl1-mesa-dri \
    libegl1 \
    libx11-6 \
    libxext6 \
    libxcursor1 \
    libxrandr2 \
    libxi6 \
    libxinerama1 \
    libxxf86vm1 \
    libxrender1 \
    libxtst6 \
    libfreetype6 \
    libfontconfig1 \
    libopenal1 \
    && rm -rf /var/lib/apt/lists/*

# Download Linux-specific LWJGL 3.3.3 & Netty epoll native JARs matching container CPU arch (`aarch64` vs `x86_64`)
RUN set -eux; \
    mkdir -p /opt/mc-linux-libs; \
    ARCH="$(uname -m)"; \
    LWJGL_MODS="lwjgl lwjgl-freetype lwjgl-glfw lwjgl-jemalloc lwjgl-openal lwjgl-opengl lwjgl-stb lwjgl-tinyfd"; \
    if [ "$ARCH" = "aarch64" ] || [ "$ARCH" = "arm64" ]; then \
      for mod in $LWJGL_MODS; do \
        curl -fsSL "https://repo1.maven.org/maven2/org/lwjgl/${mod}/3.3.3/${mod}-3.3.3-natives-linux-arm64.jar" \
          -o "/opt/mc-linux-libs/${mod}-3.3.3-natives-linux-arm64.jar"; \
      done; \
      curl -fsSL "https://libraries.minecraft.net/io/netty/netty-transport-native-epoll/4.2.7.Final/netty-transport-native-epoll-4.2.7.Final-linux-aarch_64.jar" \
        -o "/opt/mc-linux-libs/netty-epoll-linux-aarch_64.jar"; \
    else \
      for mod in $LWJGL_MODS; do \
        curl -fsSL "https://libraries.minecraft.net/org/lwjgl/${mod}/3.3.3/${mod}-3.3.3-natives-linux.jar" \
          -o "/opt/mc-linux-libs/${mod}-3.3.3-natives-linux.jar"; \
      done; \
      curl -fsSL "https://libraries.minecraft.net/io/netty/netty-transport-native-epoll/4.2.7.Final/netty-transport-native-epoll-4.2.7.Final-linux-x86_64.jar" \
        -o "/opt/mc-linux-libs/netty-epoll-linux-x86_64.jar"; \
      curl -fsSL "https://libraries.minecraft.net/com/mojang/jtracy/1.0.37/jtracy-1.0.37-natives-linux.jar" \
        -o "/opt/mc-linux-libs/jtracy-1.0.37-natives-linux.jar"; \
    fi

# Silent OpenAL backend + 10-core Apple Silicon Mesa llvmpipe OpenGL 4.5
ENV DISPLAY=:99
ENV ALSOFT_DRIVERS=null
ENV LIBGL_ALWAYS_SOFTWARE=1
ENV GALLIUM_DRIVER=llvmpipe
ENV LP_NUM_THREADS=10

# Borderless full-viewport Openbox window rule so Minecraft fills exact 1280x720 without titlebars
RUN mkdir -p /root/.config/openbox && cat <<'EOF' > /root/.config/openbox/rc.xml
<?xml version="1.0" encoding="UTF-8"?>
<openbox_config xmlns="http://openbox.org/3.4/rc" xmlns:xi="http://www.w3.org/2001/XInclude">
  <applications>
    <application class="*">
      <decor>no</decor>
      <maximized>true</maximized>
      <position force="yes"><x>0</x><y>0</y></position>
    </application>
  </applications>
</openbox_config>
EOF

COPY entrypoint.py /opt/entrypoint.py
EXPOSE 8090
CMD ["python3", "-u", "/opt/entrypoint.py"]
