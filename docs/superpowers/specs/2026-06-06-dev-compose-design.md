# Dev Docker Compose — Design Spec

## Goal

Allow local development with MySQL running in Docker and backend + frontend running natively on the host, giving full HMR and debugger access.

## Workflow

```
docker compose -f compose.dev.yml up -d   # start MySQL only
pnpm dev                                   # start backend (tsx watch) + frontend (vite) concurrently
```

## Changes

### `compose.dev.yml` (new)

MySQL-only compose file. Identical config to the `db` service in `compose.yml` but using a separate named volume (`db_data_dev`) so dev and prod data don't collide.

```yaml
services:
  db:
    image: mysql:8
    restart: unless-stopped
    env_file: .env
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: ${DB_NAME}
      MYSQL_USER: ${DB_USER}
      MYSQL_PASSWORD: ${DB_PASSWORD}
    ports:
      - "3306:3306"
    volumes:
      - db_data_dev:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost", "-u", "root", "-p${MYSQL_ROOT_PASSWORD}"]
      interval: 5s
      timeout: 5s
      retries: 20

volumes:
  db_data_dev:
```

### `.env` — `DB_HOST` change

`DB_HOST=db` → `DB_HOST=localhost`

The prod `compose.yml` overrides with `environment: DB_HOST: db` in the backend service block, so this only affects local processes. MySQL is published on `localhost:3306`.

### Root `package.json` — add `dev` script

Install `concurrently` at the root workspace and add:

```json
"dev": "concurrently -n backend,frontend -c cyan,magenta \"pnpm --filter backend dev\" \"pnpm --filter frontend dev\""
```

Backend `dev` = `tsx watch src/index.ts` (already defined).  
Frontend `dev` = `vite` (already defined).

Migration must be run once after starting the DB: `pnpm --filter backend db:migrate`.

### `README.md` — add Local Development section

```
## Local development

1. Copy `.env.example` to `.env` and fill in values (defaults work for local dev).
2. Start MySQL: `docker compose -f compose.dev.yml up -d`
3. Run migrations (first time or after schema changes): `pnpm --filter backend db:migrate`
4. Start dev servers: `pnpm dev`

Backend: http://localhost:3000  
Frontend: http://localhost:5173
```

## Out of scope

- Debugging configuration files (launch.json etc.) — handled per-editor
- Test database setup — covered by existing `TEST_DB_URL` env var pattern
