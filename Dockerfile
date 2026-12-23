# ============================================================================
# Jobaton OSS - Single-container Docker build
# Serves both API + static frontend from one Node.js process
# ============================================================================

# --- Stage 1: Install + Build ---
FROM node:22-slim AS build
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*
# Pinned pnpm (matches lockfileVersion 9.0); npm avoids corepack signature-key failures
RUN npm install -g pnpm@9.15.9
WORKDIR /app

# Copy workspace config
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY api/package.json api/package.json
COPY web/package.json web/package.json

# Install deps (better-sqlite3 needs native compilation)
RUN pnpm install --frozen-lockfile
RUN npx --yes esbuild@0.21.5 --version || true

# Copy source
COPY api/ api/
COPY web/ web/

# Build frontend (Vite → web/dist/)
RUN pnpm --filter web build

# Build API (tsup → api/dist/)
RUN pnpm --filter api build

# --- Stage 2: Native module compilation ---
FROM node:22-slim AS deps
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/api/package.json ./package.json
RUN npm install --omit=dev

# --- Stage 3: Production runtime (no build tools) ---
FROM node:22-slim AS runtime
WORKDIR /app

COPY --from=build /app/api/dist ./dist
COPY --from=build /app/api/package.json ./package.json
COPY --from=build /app/web/dist ./public
COPY --from=deps /app/node_modules ./node_modules

RUN mkdir -p /app/data && \
    addgroup --system appgroup && adduser --system --ingroup appgroup appuser && \
    chown -R appuser:appgroup /app/data

USER appuser

EXPOSE 3001

ENV NODE_ENV=production
ENV API_PORT=3001
# Must listen on all interfaces inside the container; exposure is controlled by the published port.
ENV HOST=0.0.0.0
ENV DATA_DIR=/app/data

CMD ["node", "dist/index.js"]
