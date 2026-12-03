FROM node:20-bookworm-slim

# Install FFmpeg for background 720p faststart proxy & 60-frame WebP sprite generation
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Use the built-in non-root `node` user (UID 1000) included in node:20-bookworm-slim
WORKDIR /app

# Install dependencies first for Docker layer caching
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

# Copy application source
COPY --chown=node:node . .
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

# Prepare writable cache & local storage dirs for UID 1000
RUN mkdir -p /app/.clipdeck-cache /app/.local-storage \
  && chown -R node:node /app

USER node

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=10000
ENV HOSTNAME=0.0.0.0

# Build optimized Next.js production bundle
RUN npm run build

EXPOSE 10000

ENTRYPOINT ["/app/docker-entrypoint.sh"]
