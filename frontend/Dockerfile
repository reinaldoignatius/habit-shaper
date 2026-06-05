FROM node:22-alpine AS build
RUN npm install -g pnpm@10.11.0
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/
RUN pnpm install --filter frontend --filter backend --frozen-lockfile
COPY frontend ./frontend
COPY backend/src ./backend/src
COPY backend/tsconfig.json ./backend/tsconfig.json
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL
RUN pnpm --filter frontend build

FROM nginx:alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
