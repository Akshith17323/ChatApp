# Chat App Backend API Integration Guide

This React Native Expo application integrates with the NestJS + PostgreSQL Chat Backend documented at:
**Swagger UI:** [http://10.7.1.51:3000/docs#/](http://10.7.1.51:3000/docs#/)

---

## 1. Authentication Scheme

Protected endpoints require a JWT access token:
```http
Authorization: Bearer <accessToken>
```

- **Registration:** `POST /auth/register` with `{ username, password }` creates an account and returns `{ user, accessToken, refreshToken }`.
- **Login:** `POST /auth/login` with `{ username, password }` returns `{ user, accessToken, refreshToken }`.
- **Refresh:** `POST /auth/refresh` with `{ refreshToken }` rotates the refresh token and returns fresh tokens. Access tokens expire after 15 minutes; refresh tokens expire after 30 days.
- **Logout:** `POST /auth/logout` with `{ refreshToken }` revokes the refresh token.
- Basic auth is no longer accepted; requests using it return `401`.

---

## 2. API Endpoints Reference

### 👤 User Endpoints (`/user`)
- **`GET /user`**
  - **Summary:** List every registered user on the platform.
  - **Response:** `UserResponseDto[]`
    ```json
    [
      { "id": "64b8f9e2c4a3b12d4e5f6789", "name": "Alice", "bio": "Hello world" }
    ]
    ```

- **`GET /user/profile`**
  - **Query Params:** `?user_id=<user_id>` *(optional, defaults to authenticated caller)*
  - **Response:** `UserResponseDto`
    ```json
    { "id": "64b8f9e2c4a3b12d4e5f6789", "name": "Alice", "bio": "Building cool stuff" }
    ```

---

### 💬 Conversation Endpoints (`/conversation`)
- **`GET /conversation`**
  - **Summary:** List the signed-in user's conversations by latest activity, with a last-message preview and exact incoming unread count. Empty conversations fall back to their creation time.
  - **Response:** `ConversationResponseDto[]`
    ```json
    [
      {
        "id": "64b8f9e2c4a3b12d4e5f0001",
        "name": null,
        "type": "DM",
        "createdAt": "2026-10-28T10:30:00.000Z",
        "createdBy": "64b8f9e2c4a3b12d4e5f6789",
        "participants_ids": ["64b8f9e2c4a3b12d4e5f6789", "64b8f9e2c4a3b12d4e5f6790"],
        "lastMessage": { "createdAt": "2026-10-28T10:45:00.000Z", "preview": "See you soon" },
        "unreadCount": 2
      }
    ]
    ```

- **`POST /conversation`**
  - **Summary:** Create a new DM or group conversation. Returns existing DM if one already exists between the two users.
  - **Body (DM):**
    ```json
    { "type": "DM", "recipient_id": "64b8f9e2c4a3b12d4e5f6790" }
    ```
  - **Body (Group):**
    ```json
    { "type": "GROUP", "name": "Study Group", "participants_ids": ["id1", "id2"] }
    ```
  - **Response:** `ConversationResponseDto`

---

### ✉️ Message Endpoints (`/message`)
- **`GET /message`**
  - **Query Params:**
    - `conversation_id`: Unique identifier of conversation (*required*)
    - `from_message_cursor`: ObjectId of cursor message (*optional, for pagination*)
  - **Response:** `PaginatedMessagesResponseDto`
    ```json
    {
      "data": [
        {
          "id": "64b8f9e2c4a3b12d4e5f1234",
          "content": "Hey there!",
          "createdAt": "2026-10-28T10:35:00.000Z",
          "senderId": "64b8f9e2c4a3b12d4e5f6789",
          "conversationId": "64b8f9e2c4a3b12d4e5f0001",
          "status": {
            "64b8f9e2c4a3b12d4e5f6789": { "delivered": true, "read": true },
            "64b8f9e2c4a3b12d4e5f6790": { "delivered": true, "read": false }
          }
        }
      ],
      "nextCursor": "64b8f9e2c4a3b12d4e5f1111",
      "count": 1
    }
    ```

- **`POST /message`**
  - **Body:**
    ```json
    {
      "conversation_id": "64b8f9e2c4a3b12d4e5f0001",
      "content": "Hello!"
    }
    ```
  - **Response:** `MessageResponseDto`

- **`DELETE /message/:id`**
  - **Summary:** Delete a message by ID. Only the original sender can delete their message.
  - **Response:** `{ "success": true, "id": "64b8f9e2c4a3b12d4e5f1234" }`

---

### ⚡ Real-Time WebSockets (`Socket.io`)

The backend exposes a WebSocket Gateway on the same port:
- **Connection Handshake:**
  ```js
  const socket = io(SERVER_URL, {
    auth: { token: accessToken }
  });
  ```
- **Events Emitted by Server:**
  - `connected`: `{ userId, onlineUserIds: string[] }`
  - `presence:update`: `{ userId, isOnline: boolean }`
  - `conversation:updated`: `{ conversationId, lastMessage }`
  - `message:new`: `{ conversationId, message }`
  - `message:deleted`: `{ conversationId, messageId }`
  - `typing:update`: `{ conversationId, userId, userName, isTyping: boolean }`
  - `message:read`: `{ conversationId, messageId, userId }`
- **Events Sent by Client:**
  - `room:join`: `{ conversationId }` (verifies conversation membership)
  - `room:leave`: `{ conversationId }`
  - `typing:start`: `{ conversationId }`
  - `typing:stop`: `{ conversationId }`
  - `message:read`: `{ conversationId, messageId }`

---

## 3. Client Architecture

The API module is located in `src/api/`:
- `src/api/types.ts`: Complete TypeScript interfaces for all DTOs and models.
- `src/api/config.ts`: Base URL configuration, Bearer auth header generation, and typed `apiFetch` with automatic token refresh.
- `src/api/socket.ts`: Singleton Socket.io client with reconnection logic.
- `src/api/userApi.ts`: User endpoints (`getAllUsers`, `getUserProfile`).
- `src/api/conversationApi.ts`: Conversation endpoints (`getConversations`, `createConversation`, `startDirectMessage`, `createGroup`).
- `src/api/messageApi.ts`: Message endpoints (`getMessages`, `sendMessage`, `deleteMessage`).
- `src/context/SocketContext.js`: React context managing presence, typing indicators, and room subscriptions.
- `src/api/hooks.ts`: TanStack React Query hooks with automatic caching and polling:
  - `useUsers()`
  - `useCurrentUser()`
  - `useUserProfile(userId)`
  - `useConversations()` (polls every 5s)
  - `useCreateConversation()`
  - `useMessages(conversationId)` (polls every 3s for live chat)
  - `useSendMessage()`

### Frontend sending and appearance

- Text and photo sends appear immediately with **Sending** or **Uploading photo** states.
- Failed messages keep their content and attachments, with manual **Retry** and an **Edit** action for text. Retrying a photo message reuses its uploaded file ID when the upload already succeeded.
- The outbox persists pending messages to `AsyncStorage` per account and server URL, so failed or interrupted sends survive app restarts (`sending`/`uploading` entries restore as failed) and resend automatically when the socket connects or reconnects. Signing out clears stored outbox entries.
- A confirmed send stays visible until the existing message polling returns its server ID. Fetch errors do not hide pending or failed messages in the chat room.
- Each send carries a client-generated `client_id`; the server stores it as the message ID and returns the stored message if the same `client_id` is repeated, so reconnect resends and manual retries cannot create duplicates. A timeout or server error still shows a duplicate-send warning before manual retry.
- Request timeouts cover reading the full response body, not just waiting for headers. Retry/Edit confirmations work on native devices and in the browser.
- **Settings → Appearance → System / Light / Dark** controls the entire app. The preference is saved locally; System follows device changes.
- No backend routes, payloads, or authentication contracts have changed.

Run `npm test`, `npm run lint`, and `npm run typecheck` for frontend checks. Native development builds need rebuilding after adding the appearance/storage modules.

#### Verification results (2026-11-12)

- Passed 21 automated tests, Expo lint, full frontend ESLint, TypeScript checks, and `git diff --check`.
- Production bundles completed for iOS, Android, and web; native configuration introspection succeeded. These are not native builds or device tests.
- Headless Chrome checks at 390×844 passed with local HTTP mocks: appearance persistence/system changes, optimistic sends and reconciliation, Retry/Edit, photos, navigation, sign-out during upload, and server switching. No runtime exceptions were reported; the real backend was not exercised.
- The browser checks used a temporary HTML shell because the existing web export emitted bundles but no HTML. Production web routing/deployment was not changed.
- `CI=1 npx expo install --check` still flags existing SDK patch mismatches, including Expo `58.0.22` versus `~58.0.24` and React Native `0.88.0` versus `0.88.1`. Dependency upgrades were left outside this feature change.
- Native-device verification below remains to be done with a rebuilt development app.

#### Device verification

1. Send a text message; confirm its pending state changes to Sent without a duplicate after polling.
2. Make the server unreachable, send text/photo, and confirm failure keeps the message and caption. Restore connectivity and retry; also try Edit while another draft exists.
3. Navigate away and back before retrying, and rapidly tap Send/Retry to check duplicate-tap protection.
4. Switch among System, Light, and Dark; check login, chat list, chat room, new chat, Settings, headers, keyboard, and image preview. Restart to verify the saved appearance.
5. With System selected, change the device appearance. Sign out during a photo upload and check that it does not continue as another account.

---

## 4. Testing with Local Backend

If you are not connected to the `10.7.1.51` campus/lab network, you can run the backend locally from `backend/`:

```bash
cd backend
cp .env.example .env
npm install
npm run prisma:generate
npm run prisma:push
npm run start:dev:bot   # Starts with FactBots for automated chat testing!
```
Then set the Server Base URL in the app's Settings screen to `http://localhost:3000` (iOS simulator) or `http://10.0.2.2:3000` (Android emulator).
