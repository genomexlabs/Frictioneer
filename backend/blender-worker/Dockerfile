# Optimized CPU-Only Headless Blender Worker (x64 & ARM64 — Oracle Cloud Always-Free Ready)
FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive
ENV PORT=8095
ENV MAX_CONCURRENT_JOBS=2

# Install Node.js 20 + headless Blender (Ubuntu 24.04 ships Blender 4.x on both amd64 & arm64!)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    blender \
    libgl1 \
    libegl1 \
    libxi6 \
    libxkbcommon0 \
    libsm6 \
    libxrender1 \
    libfontconfig1 \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY server.mjs /app/server.mjs

EXPOSE 8095
HEALTHCHECK --interval=30s --timeout=5s CMD curl -fsS http://127.0.0.1:8095/health || exit 1

CMD ["node", "/app/server.mjs"]
