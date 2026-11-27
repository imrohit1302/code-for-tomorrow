# Chat Backend Service

A production-oriented 1:1 and group chat backend built with **Node.js**, **TypeScript (strict mode)**, **Express.js 5**, **PostgreSQL (Prisma ORM)**, and **Firebase Firestore (`firebase-admin`)** using a **Modular Monolithic Architecture**.

---

## 1. Overview & Architecture

The service separates relational identity/membership integrity from high-throughput message storage:

- **PostgreSQL + Prisma**: Source of truth for `users`, `chats` (`DIRECT` and `GROUP`), and `chat_members` (with `ADMIN` / `MEMBER` roles). Enforces 1:1 chat uniqueness (`pair_key`) and membership authorization via ACID transactions and foreign keys.
- **Firebase Firestore**: Stores messages (`chats/{chatId}/messages/{messageId}`) and per-user last-seen watermarks (`chats/{chatId}/lastSeen/{userId}`) using server-generated timestamps and atomic transactions.

### Layer Responsibilities
- **Routes (`src/routes/index.ts`, `*.routes.ts`)**: Mounts `/chat` and `/user` routers and applies Joi `validateRequest` middleware + `asyncHandler`.
- **Controllers (`*.controller.ts`)**: Consume pre-validated data (`getValidatedParams`, `getValidatedQuery`, `getValidatedBody`) and return standardized JSON (`sendSuccess`).
- **Services (`*.service.ts`)**: Own business rules, cross-module checks, group admin authorization, and concurrency recovery (`P2002`).
- **Repositories (`*.repository.ts`)**: Encapsulate Prisma SQL queries/transactions and Firestore reads, queries, and transactions.
- **Middlewares (`src/middlewares/`)**: Joi validation, `x-request-id` correlation logging (`requestLoggerMiddleware`), `notFoundMiddleware`, and centralized `errorMiddleware`.

---

## 2. Tech Stack

- **Runtime**: Node.js 20+
- **Language**: TypeScript 6 (strict mode)
- **HTTP Framework**: Express.js 5 + Helmet
- **Validation**: Joi
- **Relational Database**: PostgreSQL + Prisma ORM
- **Document Store**: Firebase Firestore (`firebase-admin`)
- **Logging**: Pino (`pino-pretty` in development)
- **Linting**: ESLint + `typescript-eslint`

---

## 3. Project Structure

```text
.
├── prisma/
│   ├── migrations/
│   │   ├── 20261126134748_init/
│   │   ├── 20261127111000_add_group_chats/
│   │   ├── 20261127114000_add_chat_member_role/
│   │   └── migration_lock.toml
│   └── schema.prisma
├── src/
│   ├── config/
│   │   ├── database.ts
│   │   ├── env.ts
│   │   └── firebase.ts
│   ├── middlewares/
│   │   ├── error.middleware.ts
│   │   ├── not-found.middleware.ts
│   │   ├── request-logger.middleware.ts
│   │   └── validate.middleware.ts
│   ├── modules/
│   │   ├── chat/
│   │   │   ├── chat.controller.ts
│   │   │   ├── chat.repository.ts
│   │   │   ├── chat.routes.ts
│   │   │   ├── chat.service.ts
│   │   │   ├── chat.types.ts
│   │   │   └── chat.validation.ts
│   │   ├── message/
│   │   │   ├── message.controller.ts
│   │   │   ├── message.repository.ts
│   │   │   ├── message.routes.ts
│   │   │   ├── message.service.ts
│   │   │   ├── message.types.ts
│   │   │   └── message.validation.ts
│   │   └── user/
│   │       ├── user.controller.ts
│   │       ├── user.repository.ts
│   │       ├── user.routes.ts
│   │       ├── user.service.ts
│   │       ├── user.types.ts
│   │       └── user.validation.ts
│   ├── routes/
│   │   └── index.ts
│   ├── shared/
│   │   ├── errors/AppError.ts
│   │   ├── logger/logger.ts
│   │   └── utils/
│   │       ├── asyncHandler.ts
│   │       ├── response.ts
│   │       └── validation.ts
│   ├── app.ts
│   └── server.ts
├── Chat Backend APIs.postman_collection.json
├── .env.example
├── eslint.config.mjs
├── package.json
├── tsconfig.build.json
└── tsconfig.json
```

---

## 4. Getting Started (Step-by-Step)

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Environment Variables
Create a `.env` file in the project root:

```env
NODE_ENV=development
PORT=3000
LOG_LEVEL=debug
DATABASE_URL=postgres://<user>:<password>@<host>:<port>/defaultdb?sslmode=require
FIREBASE_SERVICE_ACCOUNT_PATH=./service-account.json
```

### Step 3: Add Firebase Service Account
Place your Firebase Admin SDK JSON file at `./service-account.json` (and ensure **Cloud Firestore API** is enabled and the `(default)` Firestore database is created in your Firebase project).

### Step 4: Generate Prisma Client & Apply Migrations
```bash
npm run prisma:generate
npm run prisma:deploy
```

### Step 5: Run the Server
```bash
# Development (hot reload)
npm run dev

# Production build & start
npm run build
npm start
```

### Available Scripts
| Script | Description |
| --- | --- |
| `npm run dev` | Start development server with `tsx watch` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled server (`node dist/server.js`) |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint on `src/` |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate` | Create/apply migrations in development |
| `npm run prisma:deploy` | Apply pending migrations |

---

## 5. Database & Firestore Design

### PostgreSQL (`prisma/schema.prisma`)
- **`users`**: `id` (UUID), `name`, `email` (unique), `created_at`, `updated_at`
- **`chats`**: `id` (UUID), `type` (`DIRECT` | `GROUP`), `name` (nullable, for groups), `pair_key` (nullable unique `minUuid:maxUuid` for 1:1 chats), `created_at`, `updated_at`
- **`chat_members`**: `id` (UUID), `chat_id` (FK), `user_id` (FK), `role` (`ADMIN` | `MEMBER`), `created_at`, unique `(chat_id, user_id)`

### Firebase Firestore
- **Messages**: `chats/{chatId}/messages/{messageId}`
  - Fields: `id`, `senderId`, `text`, `createdAt`, `updatedAt`, `editedAt?`, `deletedAt?`, `readBy: { [userId]: Timestamp }`
- **Last Seen**: `chats/{chatId}/lastSeen/{userId}`
  - Fields: `userId`, `messageId`, `lastSeenAt`

---

## 6. API Reference

Import [Chat Backend APIs.postman_collection.json](file:///Users/rohitkumar/Documents/codes-for-tomorrow/Chat%20Backend%20APIs.postman_collection.json) into Postman to run all endpoints in sequence (IDs are auto-saved into collection variables).

### User Setup

#### Create User — `POST /user/create`
Creates a user in PostgreSQL so you have valid `userId` UUIDs.
```json
// Request
{
  "name": "Alice",
  "email": "alice@example.com"
}

// Response (201 Created)
{
  "success": true,
  "message": "User created successfully",
  "data": {
    "id": "uuid",
    "name": "Alice",
    "email": "alice@example.com",
    "createdAt": "2026-11-27T10:00:00.000Z",
    "updatedAt": "2026-11-27T10:00:00.000Z"
  }
}
```

---

### Core APIs

#### 1. Create or Get 1:1 Chat — `POST /chat/create`
```json
// Request
{
  "userAId": "uuid",
  "userBId": "uuid"
}

// Response (201 Created / 200 OK if existing)
{
  "success": true,
  "message": "Chat created successfully",
  "data": {
    "chatId": "uuid"
  }
}
```

#### 2. Send Message — `POST /chat/:chatId/message/send`
```json
// Request
{
  "senderId": "uuid",
  "text": "Hello!"
}

// Response (201 Created)
{
  "success": true,
  "message": "Message sent successfully",
  "data": {
    "id": "message-id",
    "senderId": "uuid",
    "text": "Hello!",
    "createdAt": "2026-11-27T10:01:00.000Z",
    "updatedAt": "2026-11-27T10:01:00.000Z",
    "readBy": {}
  }
}
```

#### 3. Get Messages — `GET /chat/:chatId/messages?limit=50`
- Query params: `limit` (optional, default `50`, max `100`), `userId` (optional UUID for membership check; also supported via `x-user-id` header).
- Returns latest messages in chronological order (`createdAt` ascending).

#### 4. Mark Message Read — `POST /chat/:chatId/message/:messageId/read`
```json
// Request
{
  "userId": "uuid"
}

// Response (200 OK)
{
  "success": true,
  "message": "Message marked as read",
  "data": {
    "chatId": "uuid",
    "messageId": "message-id",
    "userId": "uuid",
    "readAt": "2026-11-27T10:02:00.000Z"
  }
}
```
- Idempotent: preserves the original first-read timestamp.

#### 5. Update Last Seen Message — `POST /chat/:chatId/lastseen`
```json
// Request
{
  "userId": "uuid",
  "messageId": "message-id"
}

// Response (200 OK)
{
  "success": true,
  "message": "Last seen updated successfully",
  "data": {
    "userId": "uuid",
    "messageId": "message-id",
    "lastSeenAt": "2026-11-27T10:02:30.000Z"
  }
}
```
- Prevents moving the last-seen position backwards (`409 Conflict`).

#### 6. List User Chats — `GET /user/:userId/chats`
```json
// Response (200 OK)
{
  "success": true,
  "message": "User chats retrieved successfully",
  "data": [
    {
      "chatId": "uuid",
      "type": "DIRECT",
      "name": null,
      "memberIds": ["uuidA", "uuidB"],
      "createdAt": "2026-11-27T10:00:00.000Z",
      "updatedAt": "2026-11-27T10:01:00.000Z"
    }
  ]
}
```

---

### Bonus APIs (Group Chats & Message Edit/Delete)

#### 7. Edit Message — `PATCH /chat/:chatId/message/:messageId`
- Only the original sender (`userId === senderId`) can edit, and deleted messages cannot be edited.
```json
// Request
{
  "userId": "uuid",
  "text": "Hello (edited)!"
}
```

#### 8. Delete Message — `DELETE /chat/:chatId/message/:messageId`
- Only the original sender (`userId === senderId`) can soft-delete a message (idempotent; sets `deletedAt` and clears `text`).
```json
// Request
{
  "userId": "uuid"
}
```

#### 9. Create Group Chat — `POST /chat/group/create`
- Requires at least 2 unique `memberIds`. `adminId` is optional (defaults to the first member in `memberIds`) and is assigned the `ADMIN` role.
```json
// Request
{
  "name": "Backend Team",
  "adminId": "uuidA",
  "memberIds": ["uuidA", "uuidB"]
}
```

#### 10. Add Group Members — `POST /chat/:chatId/members`
- Only a group **`ADMIN`** (`requesterId`) can add members (`403 Forbidden` otherwise). Rejects `DIRECT` chats.
```json
// Request
{
  "requesterId": "uuidA",
  "memberIds": ["uuidC"]
}
```

#### 11. Remove Group Member — `DELETE /chat/:chatId/members/:userId`
- Only a group **`ADMIN`** (`requesterId`) can remove members, and the last remaining admin cannot be removed.
```json
// Request
{
  "requesterId": "uuidA"
}
```
