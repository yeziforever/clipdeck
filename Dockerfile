FROM node:20-bookworm-slim

# Install FFmpeg for background 720p faststart proxy & 60-frame WebP sprite generation
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces runs containers as non-root UID 1000
RUN useradd -m -u 1000 user
WORKDIR /app

# Install dependencies first for Docker layer caching
COPY --chown=user:user package.json package-lock.json ./
RUN npm ci

# Copy application source
COPY --chown=user:user . .
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

# Prepare writable cache & local storage dirs for UID 1000
RUN mkdir -p /app/.clipdeck-cache /app/.local-storage \
  && chown -R user:user /app

USER user

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=7860
ENV HOSTNAME=0.0.0.0

# Build optimized Next.js production bundle
RUN npm run build

EXPOSE 7860

ENTRYPOINT ["/app/docker-entrypoint.sh"]
