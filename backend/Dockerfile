FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.23.0 --activate

WORKDIR /app/backend

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY common/package.json ./common/
COPY libs/database/package.json ./libs/database/
COPY libs/messaging/package.json ./libs/messaging/
COPY services/api-gateway/package.json ./services/api-gateway/
COPY services/quote-service/package.json ./services/quote-service/
COPY services/project-service/package.json ./services/project-service/
COPY services/procurement-service/package.json ./services/procurement-service/
COPY services/delivery-service/package.json ./services/delivery-service/
COPY services/invoice-service/package.json ./services/invoice-service/

RUN pnpm install --no-frozen-lockfile

COPY . .

RUN pnpm --filter @bauplan/common build \
 && pnpm --filter @bauplan/database build \
 && pnpm --filter @bauplan/messaging build \
 && pnpm --filter @bauplan/api-gateway build \
 && pnpm --filter quote-service build \
 && pnpm --filter project-service build \
 && pnpm --filter procurement-service build \
 && pnpm --filter delivery-service build \
 && pnpm --filter invoice-service build

ENV NODE_ENV=production
EXPOSE 4000

CMD ["node", "scripts/start-test-stack.mjs"]
