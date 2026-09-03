# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=24.18.0

FROM node:${NODE_VERSION}-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates gnupg openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS dependencies
COPY package.json package-lock.json ./
COPY prisma.config.ts ./
COPY prisma/schema.prisma prisma/schema.prisma
RUN npm ci

FROM dependencies AS production-dependencies
RUN npm prune --omit=dev

FROM dependencies AS quality
COPY . .

FROM dependencies AS builder
COPY . .
ARG NEXT_PUBLIC_API_BASE_URL=""
ARG NEXT_PUBLIC_AVL_WS_URL="wss://api.aviation-lounge.com/ws"
ARG NEXT_PUBLIC_EMAIL_FLOWS_ENABLED="false"
ARG NEXT_PUBLIC_RADAR_WEATHER_ENABLED="false"
ARG NEXT_PUBLIC_PILOT_CLIENT_DOWNLOAD_URL=""
ARG NEXT_PUBLIC_RADAR_SECTOR_DATA_BASE_URL="/radar/sectors"
ARG NEXT_PUBLIC_RADAR_ATC_SECTORS_ENABLED="false"
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}
ENV NEXT_PUBLIC_AVL_WS_URL=${NEXT_PUBLIC_AVL_WS_URL}
ENV NEXT_PUBLIC_EMAIL_FLOWS_ENABLED=${NEXT_PUBLIC_EMAIL_FLOWS_ENABLED}
ENV NEXT_PUBLIC_RADAR_WEATHER_ENABLED=${NEXT_PUBLIC_RADAR_WEATHER_ENABLED}
ENV NEXT_PUBLIC_PILOT_CLIENT_DOWNLOAD_URL=${NEXT_PUBLIC_PILOT_CLIENT_DOWNLOAD_URL}
ENV NEXT_PUBLIC_RADAR_SECTOR_DATA_BASE_URL=${NEXT_PUBLIC_RADAR_SECTOR_DATA_BASE_URL}
ENV NEXT_PUBLIC_RADAR_ATC_SECTORS_ENABLED=${NEXT_PUBLIC_RADAR_ATC_SECTORS_ENABLED}
RUN npm run build

FROM base AS runtime-base
RUN rm -rf /usr/local/lib/node_modules \
    && rm -f \
      /usr/local/bin/corepack \
      /usr/local/bin/npm \
      /usr/local/bin/npx \
      /usr/local/bin/pnpm \
      /usr/local/bin/pnpx \
      /usr/local/bin/yarn \
      /usr/local/bin/yarnpkg

FROM runtime-base AS app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/node_modules/@swc/helpers ./node_modules/@swc/helpers
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --chown=node:node docker/load-secrets.sh /usr/local/bin/load-secrets
RUN chmod 0555 /usr/local/bin/load-secrets && mkdir -p .next/cache && chown node:node .next/cache
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/load-secrets"]
CMD ["node", "server.js"]

FROM runtime-base AS realtime
ENV NODE_ENV=production
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=production-dependencies --chown=node:node /app/src/generated ./src/generated
COPY --chown=node:node package.json tsconfig.json ./
COPY --chown=node:node src/domain ./src/domain
COPY --chown=node:node src/operations ./src/operations
COPY --chown=node:node src/realtime ./src/realtime
COPY --chown=node:node \
    src/server/active-flight-plan-invalidation.ts \
    src/server/airport-directory.ts \
    src/server/client-ip.ts \
    src/server/flight-lifecycle.ts \
    ./src/server/
COPY --chown=node:node src/types ./src/types
COPY --chown=node:node docker/load-secrets.sh /usr/local/bin/load-secrets
RUN chmod 0555 /usr/local/bin/load-secrets
EXPOSE 3001
ENTRYPOINT ["/usr/local/bin/load-secrets"]
CMD ["node", "--import", "tsx", "src/realtime/server.ts"]

FROM runtime-base AS voice-control
ENV NODE_ENV=production
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=production-dependencies --chown=node:node /app/src/generated ./src/generated
COPY --chown=node:node package.json tsconfig.json ./
COPY --chown=node:node src/domain ./src/domain
COPY --chown=node:node src/operations ./src/operations
COPY --chown=node:node src/realtime ./src/realtime
COPY --chown=node:node src/voice ./src/voice
COPY --chown=node:node src/server ./src/server
COPY --chown=node:node src/contracts ./src/contracts
COPY --chown=node:node src/lib ./src/lib
COPY --chown=node:node src/types ./src/types
COPY --chown=node:node docker/server-only-shim ./node_modules/server-only
COPY --chown=node:node docker/load-secrets.sh /usr/local/bin/load-secrets
RUN chmod 0555 /usr/local/bin/load-secrets
EXPOSE 3002
ENTRYPOINT ["/usr/local/bin/load-secrets"]
CMD ["node", "--import", "tsx", "src/voice/server.ts"]

FROM runtime-base AS migration
ENV NODE_ENV=production
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node prisma.config.ts package.json tsconfig.json ./
COPY --chown=node:node scripts/database.ts scripts/bootstrap-live-content.ts scripts/grant-admin.ts scripts/set-client-policy.ts scripts/publish-client-release.ts scripts/account-security-maintenance.ts scripts/operations-maintenance.ts scripts/record-deployment.ts ./scripts/
COPY --chown=node:node src/server ./src/server
COPY --chown=node:node src/generated ./src/generated
COPY --chown=node:node src/realtime ./src/realtime
COPY --chown=node:node src/contracts ./src/contracts
COPY --chown=node:node src/domain ./src/domain
COPY --chown=node:node src/lib ./src/lib
COPY --chown=node:node src/operations ./src/operations
COPY --chown=node:node docker/server-only-shim ./node_modules/server-only
COPY --chown=node:node docker/load-secrets.sh /usr/local/bin/load-secrets
RUN chmod 0555 /usr/local/bin/load-secrets
ENTRYPOINT ["/usr/local/bin/load-secrets"]
CMD ["./node_modules/.bin/prisma", "migrate", "status"]
