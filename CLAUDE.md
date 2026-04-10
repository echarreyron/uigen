# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run setup` — install deps, generate Prisma client, run migrations
- `npm run dev` — start dev server (Next.js 15 + Turbopack) on localhost:3000
- `npm run build` — production build
- `npm run lint` — ESLint
- `npm run test` — run all tests with Vitest
- `npx vitest run src/lib/__tests__/file-system.test.ts` — run a single test file
- `npx vitest run -t "test name"` — run a single test by name
- `npm run db:reset` — force-reset the SQLite database
- `npx prisma migrate dev` — apply schema changes and regenerate client
- `npx prisma generate` — regenerate Prisma client without migrating

## Architecture

UIGen is an AI-powered React component generator. Users describe a component in a chat interface, Claude generates code via tool calls that operate on a virtual file system, and the result renders in a live iframe preview.

### Core flow

1. User sends a message in the chat UI
2. `POST /api/chat` (`src/app/api/chat/route.ts`) streams a response using Vercel AI SDK's `streamText()` with two tools: `str_replace_editor` and `file_manager`
3. Tool calls mutate a `VirtualFileSystem` instance (in-memory, no disk writes)
4. On the client, `FileSystemContext` processes tool call results to update the VFS
5. `PreviewFrame` transforms files with Babel standalone, builds an import map against esm.sh, and renders in a sandboxed iframe
6. On completion, messages and file system state are serialized to JSON and persisted to the Project record in SQLite

### Key abstractions

- **VirtualFileSystem** (`src/lib/file-system.ts`) — Map-based in-memory FS with path normalization, parent auto-creation, and serialize/deserialize for DB persistence. All AI-generated code lives here; nothing writes to disk.
- **MockLanguageModel** (`src/lib/provider.ts`) — Implements `LanguageModelV1` interface. Used when `ANTHROPIC_API_KEY` is absent so the app runs without an API key (returns static Counter/Form/Card components).
- **FileSystemContext** (`src/lib/contexts/file-system-context.tsx`) — React context that owns the VFS instance, processes tool call results from the AI stream, and tracks the currently selected file for the editor.
- **ChatContext** (`src/lib/contexts/chat-context.tsx`) — Wraps Vercel AI SDK's `useAIChat()`, routes tool calls to FileSystemContext, and serializes the VFS into API requests.

### Data model

SQLite via Prisma. The database schema is defined in `prisma/schema.prisma` — reference it anytime you need to understand the structure of data stored in the database. Two models: `User` and `Project`. Projects store `messages` and `data` (the VFS) as JSON strings. Prisma client is generated to `src/generated/prisma/`. The DB file lives at `prisma/dev.db`.

### Auth

JWT-based with HTTP-only cookies (7-day expiry). Core logic in `src/lib/auth.ts`, server actions in `src/actions/index.ts`. Passwords hashed with bcrypt. Middleware (`src/middleware.ts`) protects `/api/projects` and `/api/filesystem` routes.

### UI layer

shadcn/ui components (Radix primitives) in `src/components/ui/`. The main layout (`src/app/main-content.tsx`) uses `react-resizable-panels` to split chat (left) and preview/code (right). Monaco Editor for code editing, `react-markdown` for AI message rendering.

### Preview system

`PreviewFrame` (`src/components/preview/PreviewFrame.tsx`) detects the entry point (App.jsx), transforms JSX/TS via `@babel/standalone`, resolves `@/` imports against the VFS, maps npm packages to esm.sh URLs, and renders in an iframe with `allow-scripts` and `allow-same-origin`.

## Environment variables

- `ANTHROPIC_API_KEY` — optional; without it the app uses the mock provider
- `JWT_SECRET` — optional; defaults to `"development-secret-key"` in dev

## Path alias

`@/*` maps to `./src/*` (configured in tsconfig.json). Used throughout the codebase.

## Testing

Vitest with jsdom environment and React Testing Library. Tests live in `__tests__/` directories next to the code they test. The `@/` path alias works in tests via `vite-tsconfig-paths`.
