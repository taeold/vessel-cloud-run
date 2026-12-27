# Cloud Run Dockerfile for Vessel regular server (Blood HTTP engine + Node.js renderer).
# To run with the pure Node engine instead, override container args with: ["--engine", "node"]
FROM node:22.24.0-bookworm-slim AS base
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci --include=dev --include=optional --ignore-scripts --no-fund --no-audit
COPY . .
RUN npm run build && npm prune --omit=dev --include=optional --ignore-scripts --no-fund --no-audit

FROM base AS runtime
ENV NODE_ENV=production \
    PORT=8080 \
    VESSEL_ACCESS_LOG=json \
    DEPLOY_MODE=blood-node \
    RUNTIME_LABEL=node-22.24-blood

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules/ ./node_modules/

# Vessel pins a private view of .vessel/build and opens a Unix socket inside .vessel at startup.
RUN mkdir .vessel && chown 65532:65532 .vessel
COPY --from=build --chown=65532:65532 /app/.vessel/build/ ./.vessel/build/

USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["node", "node_modules/.bin/vessel", "start", "--host", "0.0.0.0"]
