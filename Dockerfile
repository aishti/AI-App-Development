# Stage 1: Build the frontend app
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Production Server Runner
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package*.json ./
RUN npm ci --only=production

# Copy built frontend from builder stage
COPY --from=builder /app/dist ./dist
# Copy server files
COPY server.ts ./
COPY tsconfig.json ./
COPY firebase-applet-config.json ./

# Expose web port
EXPOSE 3000

# Start production server using tsx
CMD ["npx", "tsx", "server.ts"]
