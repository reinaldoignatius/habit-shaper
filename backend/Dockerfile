FROM node:22-alpine AS build
RUN npm install -g pnpm@10.11.0
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY backend/package.json ./backend/
RUN pnpm install --filter backend --frozen-lockfile
COPY backend ./backend
RUN pnpm --filter backend build

FROM node:22-alpine AS runtime
RUN npm install -g pnpm@10.11.0
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY backend/package.json ./backend/
RUN pnpm install --filter backend --prod --frozen-lockfile
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/drizzle ./backend/drizzle
COPY backend/docker-entrypoint.sh ./backend/docker-entrypoint.sh
RUN chmod +x ./backend/docker-entrypoint.sh
WORKDIR /app/backend
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
