# docker build -t driftforge-platform ./platform
# Requires DATABASE_URL, SESSION_SECRET at runtime (and CORS vars for browser apps).

FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY src/db/migrations ./dist/db/migrations
EXPOSE 8080
USER node
CMD ["node", "dist/index.js"]
