# syntax=docker/dockerfile:1

# ----------------------------------------------------------------------------
# Builder: install all deps, generate the Prisma client, build Next.js (.next)
# ----------------------------------------------------------------------------
FROM node:22-bookworm-slim AS builder
WORKDIR /app

# Prisma needs OpenSSL present to detect the correct query engine.
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm install

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Inlined into the browser bundle at build time: "mock" uses a fake printer instead of Web Serial.
ARG NEXT_PUBLIC_PRINTER_MODE=serial
ENV NEXT_PUBLIC_PRINTER_MODE=$NEXT_PUBLIC_PRINTER_MODE
# Runs `prisma generate && next build`, plus compiles seed.ts for zero-dependency runtime seeding.
RUN npm run build && npx esbuild prisma/seed.ts --bundle --platform=node --format=cjs --external:@prisma/client --external:bcryptjs --outfile=prisma/seed.cjs

# ----------------------------------------------------------------------------
# Migrator: one-off job that applies Prisma migrations (and runs the seed).
# Keeps the Prisma CLI and dev dependencies out of the runtime image.
# ----------------------------------------------------------------------------
FROM builder AS migrator
CMD ["sh", "-c", "node prisma/deploy.mjs && node prisma/seed.cjs"]

# ----------------------------------------------------------------------------
# Studio: web UI for viewing and editing database records (Prisma Studio)
# ----------------------------------------------------------------------------
FROM node:22-bookworm-slim AS studio
WORKDIR /app
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm install
EXPOSE 5555
CMD ["npx", "prisma", "studio", "--port", "5555", "--browser", "none"]

# ----------------------------------------------------------------------------
# Runner: production-only deps + prebuilt .next + generated Prisma client
# ----------------------------------------------------------------------------
FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/.local-uploads

COPY --from=builder /app/public ./public

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Generated Prisma client, schema, and CLI (for optional AUTO_MIGRATE=true on deploy)
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/node_modules/prisma ./node_modules/prisma
COPY --from=builder /app/node_modules/.bin/prisma ./node_modules/.bin/prisma
COPY --from=builder /app/prisma ./prisma

VOLUME ["/app/.local-uploads"]

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV AUTO_MIGRATE=true
ENV AUTO_SEED=true

HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["sh", "-c", "if [ \"$AUTO_MIGRATE\" = \"true\" ]; then node prisma/deploy.mjs; fi && if [ \"$AUTO_SEED\" = \"true\" ]; then node prisma/seed.cjs; fi && exec node server.js"]
