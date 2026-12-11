# syntax=docker/dockerfile:1

# ---- deps: install all dependencies (incl. dev) ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- builder: produce the standalone build ----
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# DATABASE_URL is only needed so modules importing the db client don't throw at
# build time; no connection is made during `next build`. AUTH_SECRET is read only
# at request time, so it isn't needed here.
ENV DATABASE_URL=postgres://build:build@localhost:5432/build
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---- migrator: runs drizzle-kit migrations (has devDeps + schema + drizzle/) ----
FROM builder AS migrator
CMD ["npm", "run", "db:migrate"]

# ---- runner: minimal production image ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

# Standalone output bundles a minimal server + only the node_modules it needs.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Comment attachments live here; mount a volume at this path (see compose).
ENV UPLOAD_DIR=/data/uploads
RUN mkdir -p /data/uploads && chown nextjs:nodejs /data/uploads

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
