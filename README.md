# Chat App

Real-time direct and group chat for web, Android, and iOS (Expo), backed by a NestJS + PostgreSQL server. Messages queue locally when the connection drops and resend automatically when it returns.

## Features

- **Direct and group conversations** with live message delivery over Socket.io.
- **Authentication** with short-lived JWT access tokens and rotating refresh tokens (refresh token stored in SecureStore on device).
- **Offline outbox** — pending sends persist in AsyncStorage, survive restarts, and resend on reconnect or with a retry tap.
- **Typing indicators, online presence, read receipts, and unread counts.**
- **Photos and files** shared inline (uploaded as base64 JSON and stored in PostgreSQL).
- **Light / dark / system theme** and reduced-motion preference, saved on the device.
- **Editable server URL** — point the installed app at any backend (for example `http://192.168.1.10:3000`) from **Settings → Server URL**. Changing the server signs you out of the old account first.
- **Optional FactBot simulation** (`BOT_MODE=true`) that sends messages between bot accounts to generate test traffic.

## Stack

| Part | Technology |
|---|---|
| App | Expo SDK 58, React Native 0.88, React 19, React Navigation, TanStack Query v5, Socket.io client |
| Backend | NestJS 11, Prisma 6, PostgreSQL 16, Socket.io, Swagger |
| Tests | Node's built-in test runner (`node --test`) for both app and backend |

## Repository layout

```
App.js / src/          React Native app (screens, contexts, API client, utils)
backend/               NestJS API, Prisma schema, Docker Compose, backend tests
tests/                 Frontend unit tests (node --test)
docs/architecture.md   Architecture and real-time/outbox design
docs/readme-api.md     API integration guide
site/index.html        Static landing page
RELEASE.md             Android APK release workflow guide
```

## Quick start

Prerequisites: Node.js 22+, npm, and Docker (Docker Desktop or OrbStack).

### 1. Start the backend

```bash
cd backend
cp .env.example .env
# Edit backend/.env and set POSTGRES_PASSWORD to a password you choose
npm run docker:up
```

In a second terminal, create the database tables (the project has no migrations folder, so run this once after the first start and after any schema change):

```bash
cd backend
docker compose exec api npx prisma db push
```

- API: `http://localhost:3000`
- Swagger docs: `http://localhost:3000/docs`

The API listens on `0.0.0.0:3000` and Docker publishes port `3000`, so phones on the same Wi-Fi can reach it at `http://<your-computer-LAN-IP>:3000` (find it on macOS with `ipconfig getifaddr en0`).

To enable FactBot traffic, stop the stack and run `BOT_MODE=true npm run docker:up` (or set `BOT_MODE=true` in `backend/.env`).

<details>
<summary>Run the backend without Docker</summary>

Requires a local PostgreSQL server and a database matching `DATABASE_URL` in `backend/.env`.

```bash
cd backend
cp .env.example .env   # set DATABASE_URL user/password/database
npm install
npm run prisma:generate
npm run prisma:push
npm run start:dev
```

</details>

### 2. Start the app

From the repository root:

```bash
npm install
cp .env.example .env   # optional; defaults to http://localhost:3000
npx expo start --web
```

- **Browser on the same machine:** the default `http://localhost:3000` works out of the box.
- **Phone (Expo Go or a dev build):** run `npx expo start`, open the app, go to **Settings → Server URL**, and enter `http://<your-computer-LAN-IP>:3000`. The address is saved on the device and survives restarts. You can also set `EXPO_PUBLIC_API_URL=http://<your-computer-LAN-IP>:3000` in root `.env` before starting Expo.
- If a saved server URL exists, it takes precedence over `EXPO_PUBLIC_API_URL` until you change it in Settings.
- Changing the server URL signs out the current account on that device and clears its cached data and outbox.

### 3. Try the main flows

1. Register two users (for example in a normal and a private browser window).
2. Send direct and group messages; both sides update live.
3. Check typing indicators, presence dots, read receipts, and deleting your own message.
4. Send a photo or file.
5. Stop the API with `cd backend && docker compose stop api`, send a message, then start it again with `docker compose start api`. The message queues as not sent and resends once the socket reconnects.

## Configuration

### App environment (root `.env`, optional)

| Variable | Default | Purpose |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | `http://localhost:3000` | Default backend URL baked into the app. Overridden at runtime by the saved value from Settings → Server URL. |

### Backend environment (`backend/.env`)

Copy `backend/.env.example` and fill in `POSTGRES_PASSWORD` (required by Docker Compose). Other variables: `POSTGRES_USER`, `POSTGRES_DB`, `DATABASE_URL` (for non-Docker runs), `PORT`, `BOT_MODE`, `MAX_UPLOAD_MB`, `REMOTE_FETCH_TIMEOUT_MS`, `CORS_ORIGINS`, and `TRUST_PROXY`. See `backend/.env.example` for defaults and notes.

Never commit `.env` files or secrets.

## Tests and checks

```bash
# App: 55 tests
npm test
npm run lint
npm run typecheck

# Backend: build + 51 tests
cd backend && npm test
```

One backend test (the PostgreSQL-backed inbox read-receipt test in `backend/test/inbox.test.cjs`) is skipped unless `INBOX_TEST_DATABASE_URL` is set to a PostgreSQL connection string. The other 50 backend tests run without a database.

## Docs

- [Architecture](docs/architecture.md) — real-time WebSocket infrastructure, outbox and resilience, notifications, design system.
- [API integration guide](docs/readme-api.md) — endpoints, WebSocket events, client flow.
- [Backend README](backend/README.md) — backend quick start, auth, API overview.
- [Release guide](RELEASE.md) — manual Android APK release workflow.
- [Landing page](site/index.html) — static page describing the app and how to run it.

## Current limits

- No hosted public demo or published APK yet; run locally or self-host using the steps above.
- Attachments are stored as binary in PostgreSQL (`File` table) with a default size limit of 10 MB (max 15 MB).
- Push notifications are disabled on web and require Firebase configuration for Android.
- There is no `prisma/migrations` folder yet; use `prisma db push` to create or update tables.
- CORS defaults to allowing all origins in development and none in production unless `CORS_ORIGINS` is set.
