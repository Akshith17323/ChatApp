# Chat App Backend

NestJS + Prisma + PostgreSQL + Swagger

## Stack

| | |
|--|--|
| Framework | NestJS v11 |
| ORM | Prisma v6 |
| Database | PostgreSQL 16 (Alpine) |
| API Docs | Swagger UI → `http://localhost:3000/docs` |

---

## Quick Start (Docker)

```bash
# 1. Copy env and set POSTGRES_PASSWORD in backend/.env
cp .env.example .env

# 2. Start everything (PostgreSQL + API); keep this terminal open
npm run docker:up

# 3. In a second terminal, create the tables (first run only; the project has no migrations folder)
docker compose exec api npx prisma db push

# With FactBot simulation enabled (stop the stack first)
BOT_MODE=true npm run docker:up
```

API → `http://localhost:3000`  
Docs → `http://localhost:3000/docs`

The API binds `0.0.0.0` and Compose publishes port `3000`, so other devices on the same network can reach it at `http://<your-computer-LAN-IP>:3000`. Point the app at it from **Settings → Server URL** (or set `EXPO_PUBLIC_API_URL` at app build time).

---

## Local Dev (without Docker)

```bash
cp .env.example .env   # set DATABASE_URL to a local PostgreSQL database
npm install
npm run prisma:generate
npm run prisma:push
npm run start:dev

# With FactBots
npm run start:dev:bot
```

---

## Authentication

Accounts use short-lived JWT access tokens with rotating refresh tokens:

| Method | Path | Intent |
|--------|------|--------|
| `POST` | `/auth/register` | Create an account and return `{ user, accessToken, refreshToken }` |
| `POST` | `/auth/login` | Sign in and return `{ user, accessToken, refreshToken }` |
| `POST` | `/auth/refresh` | Rotate the refresh token and return a new token pair |
| `POST` | `/auth/logout` | Revoke the supplied refresh token |

Every protected request needs:
```
Authorization: Bearer <accessToken>
```

- Access tokens expire after 15 minutes; refresh tokens expire after 30 days.
- Legacy Basic auth is not accepted and returns `401`.

---

## FactBot Simulation (`BOT_MODE=true`)

Creates 5 bot users on startup. Every 10s, **every real user** receives a random fact — each from an independently randomly picked bot. Useful for generating test chat data without manual effort.

---

## Logging

- **Interactive Message Logs**: Real messages log sender, receiver, and conversation with deterministic user colors.
- **Bot Logs**: FactBots log a single `[BOT] 🤖 Bot is Chatting...` entry per cycle.

---

## API Endpoints

> Full request/response details at `http://localhost:3000/docs`

| Method | Path | Intent |
|--------|------|--------|
| `GET` | `/user` | List every registered user on the platform — use this to discover who exists before starting a conversation |
| `GET` | `/user/profile` | Fetch a specific user's profile; omit `user_id` to get your own |
| `POST` | `/conversation` | Create a new DM or group conversation; the caller is automatically added as a participant. Returns the existing DM if one already exists between the same two users |
| `GET` | `/conversation` | Fetch all conversations the authenticated user is part of |
| `POST` | `/message` | Send a message to a conversation — text, or an uploaded image/file via `file_id` |
| `GET` | `/message` | Fetch the message history for a given conversation |
| `POST` | `/file` | Upload an image or file as base64, or from a remote URL; returns its `id` |
| `GET` | `/file/{id}` | Get a file's metadata and contents as base64 |
| `GET` | `/file/{id}/download` | Get a file's raw bytes (for `<Image>`, viewers, saving to disk) |

---

## Image & File Upload (base64)

Files travel as **base64 inside JSON** — no multipart forms. Sending an image or a file is two calls:

**1. Upload it** — `POST /file`

```json
{
  "file_name": "holiday.jpg",
  "mime_type": "image/jpeg",
  "data": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ..."
}
```

- `data` can be plain base64 or a data URL (`data:<mime>;base64,...`).
- `mime_type` is optional when `data` is a data URL, or when the file is an image (the type is detected from its bytes).
- PNG, JPEG, GIF, WebP, BMP and HEIC/HEIF are stored with `kind: "IMAGE"`; everything else (PDF, docs, zip…) with `kind: "FILE"`.
  Data that claims to be an image but isn't one is rejected with `400`.
- Maximum size: `MAX_UPLOAD_MB` in `.env` (default **10 MB**, max 15). Larger files get `413`.

Response:

```json
{
  "id": "6720f3a1c4a3b12d4e5f9001",
  "name": "holiday.jpg",
  "mimeType": "image/jpeg",
  "size": 48213,
  "kind": "IMAGE",
  "uploadedBy": "64b8f9e2c4a3b12d4e5f6789",
  "createdAt": "2024-01-15T10:34:00.000Z",
  "downloadUrl": "/file/6720f3a1c4a3b12d4e5f9001/download"
}
```

**Or upload from a remote URL** — send `url` instead of `data`, and the server downloads the file for you:

```json
{ "url": "https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png" }
```

- Send **exactly one** of `data` or `url`.
- `file_name` is optional with `url` — it comes from the server's `Content-Disposition` header, or the end of the URL (`.../cat.png` → `cat.png`).
  `mime_type` is optional too (taken from the `Content-Type` header; images are detected from their bytes as usual).
- The file is **downloaded and stored as a copy**, so the message keeps working even if the link breaks later.
  The response has `sourceUrl` set to the link (it is `null` for base64 uploads).
- Same size limit and image checks as base64 uploads. Up to 3 redirects are followed, and the download stops
  after `REMOTE_FETCH_TIMEOUT_MS` (default 15 s).
- Only public `http://` / `https://` links work. Links to `localhost`, private networks (`10.x`, `192.168.x`, Docker's `172.x`),
  link-local / cloud-metadata addresses (`169.254.169.254`) and similar are refused with `400`, including when a public
  link redirects to one. This stops the server being used to reach internal services (SSRF).

**2. Send it in a conversation** — `POST /message` with the file's id (`content` becomes an optional caption):

```json
{ "conversation_id": "64b8f9e2c4a3b12d4e5f0001", "file_id": "6720f3a1c4a3b12d4e5f9001", "content": "Look at this!" }
```

Every message now has `type` (`TEXT` | `IMAGE` | `FILE`), `fileId` and `file` (the metadata above, or `null`).
Message lists never include file contents — fetch them when needed:

- `GET /file/{id}` → the metadata plus `data` (base64). Show an image with `data:${mimeType};base64,${data}` as its URI.
- `GET /file/{id}/download` → the raw bytes with the right `Content-Type` (images inline, other files as downloads).

Both need the usual `Authorization` header. A file can be read by its uploader and by the participants
of any conversation it was sent to; you can only send files you uploaded yourself.

**Getting base64 on the phone (Expo / React Native):**

```js
// Image from the gallery
const result = await ImagePicker.launchImageLibraryAsync({ base64: true });
const asset = result.assets[0];
await api.post('/file', { file_name: asset.fileName ?? 'photo.jpg', mime_type: asset.mimeType, data: asset.base64 });

// Any file
const doc = (await DocumentPicker.getDocumentAsync()).assets[0];
const data = await FileSystem.readAsStringAsync(doc.uri, { encoding: FileSystem.EncodingType.Base64 });
await api.post('/file', { file_name: doc.name, mime_type: doc.mimeType, data });
```

Files are stored in the `files` table in PostgreSQL as binary (`Bytes`), not as base64 text.
After pulling these changes, run `npm run prisma:generate` (Docker does this on build).

---

## Real-Time WebSockets (`Socket.io`)

The server runs a WebSocket Gateway at `ws://<host>:<port>` with CORS enabled.

- **Authentication:** Send `auth: { token: <accessToken> }` on handshake (or an `Authorization: Bearer <accessToken>` header).
- **Presence:** `presence:update` broadcasts `{ userId, isOnline }`.
- **Rooms:** `room:join` and `room:leave` with `{ conversationId }` (validates participant membership).
- **Typing:** `typing:start` and `typing:stop` broadcast `{ conversationId, userId, userName, isTyping }`.
- **Live Push:** `message:new` immediately delivers new messages; `message:deleted` delivers deleted message IDs.
- **Read Receipts:** `message:read` broadcasts `{ conversationId, messageId, userId }`.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run docker:up` | Start Docker stack |
| `npm run docker:up:bot` | Start with FactBots enabled |
| `npm run docker:down` | Stop containers |
| `npm run docker:logs` | Tail API logs |
| `npm run start:dev` | Local dev (hot-reload) |
| `npm run start:dev:bot` | Local dev + FactBots |
| `npm run prisma:generate` | Regenerate Prisma client |
| `npm run prisma:push` | Push schema to DB |
