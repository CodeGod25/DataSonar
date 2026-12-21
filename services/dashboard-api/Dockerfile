# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY prisma ./prisma
COPY tsconfig.json ./
COPY src ./src
# The build script runs prisma generate, then compiles TypeScript.
RUN npm run build

FROM node:22-alpine
WORKDIR /app
RUN addgroup -g 1001 -S datasonar && \
	adduser -S datasonar -u 1001

COPY --from=builder /app/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/generated ./src/generated

USER datasonar
EXPOSE 4001 4000
CMD ["node", "dist/index.js"]
