# ==============================================================================
# BUILD STAGE
# ==============================================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Copy dependency manifests
COPY package*.json ./
COPY prisma ./prisma/

# Install dependencies
RUN npm install

# Copy project source
COPY . .

# Generate Prisma Client and build TypeScript
RUN npx prisma generate
RUN npm run build || echo "No build script yet"

# ==============================================================================
# RUNNER STAGE
# ==============================================================================
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Copy built files and dependencies from builder
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./
COPY --from=builder /app/dist ./dist

EXPOSE 5000

# Start server
CMD ["node", "dist/index.js"]
