# syntax=docker/dockerfile:1

# Stage 1: Build
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

COPY tsconfig*.json ./
COPY prisma ./prisma/
COPY src ./src/

# The build script runs prisma generate, then compiles TypeScript.
RUN npm run build

# Stage 2: Production image
FROM node:22-alpine

# Create non-root user for security
RUN addgroup -S datasonar && adduser -S datasonar -G datasonar

WORKDIR /app

# Copy only production dependencies. prisma is a production dependency so
# migrations run offline at startup.
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# Copy compiled output and Prisma artifacts from build stage
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/generated ./src/generated
COPY prisma ./prisma/

# Own files as non-root user
RUN chown -R datasonar:datasonar /app
USER datasonar

EXPOSE 3000

# Apply migrations then start
CMD ["sh", "-c", "./node_modules/.bin/prisma db execute --file prisma/prepare.sql --schema prisma/schema.prisma && ./node_modules/.bin/prisma migrate deploy && node dist/index.js"]
