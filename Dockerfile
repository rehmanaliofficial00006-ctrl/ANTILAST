# Abdul MD v7.2.1 — Railway Production Dockerfile
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 make g++ git curl ca-certificates fontconfig fonts-dejavu-core fonts-noto-color-emoji libvips42 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --include=optional --no-audit --no-fund --legacy-peer-deps
# sharp native binary (libvips) pakka karein; fail ho to bhi build na ruke (runtime mein jimp fallback hai)
RUN (npm install --no-save --no-audit --no-fund --legacy-peer-deps --include=optional --os=linux --cpu=x64 --libc=glibc sharp@0.35.6 @img/sharp-linux-x64@0.35.6 @img/sharp-libvips-linux-x64@1.3.5 \
      && node -e "require('sharp'); console.log('sharp OK')") || echo "WARN: sharp native install skipped, jimp fallback will be used"

COPY . .
ARG YTDLP_VERSION=2026.12.06
RUN mkdir -p bin tmp media /app/data \
 && curl -fsSL "https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp_linux" -o bin/yt-dlp \
 && curl -fsSL "https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/SHA2-256SUMS" -o /tmp/SHA2-256SUMS \
 && grep "  yt-dlp_linux$" /tmp/SHA2-256SUMS | sed 's/  yt-dlp_linux$/  bin\/yt-dlp/' | sha256sum -c - \
 && rm -f /tmp/SHA2-256SUMS \
 && chmod +x bin/yt-dlp
# Starting data alag rakhein; boot par Railway Volume (/app/data) mein copy/link hota hai (lib/datadir.js)
RUN mv database database.seed && cp -r database.seed database

ENV NODE_ENV=production NO_BANNER=1 TZ=Asia/Karachi DATA_DIR=/app/data YTDLP_AUTO_INSTALL=0
CMD ["node", "start.js"]
