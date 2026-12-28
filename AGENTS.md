# AGENTS.md

This file provides guidance to AI coding agents (Claude Code, Codex, Cursor, etc.) when working with code in this repository.

## Version Control

This repository uses **Jujutsu (jj)** as its version control system, not git. Always use `jj` commands instead of git commands.

Common commands:
```bash
jj status                    # Check status
jj diff                      # View changes
jj log                       # View commit history
jj new                       # Create new change
jj squash                    # Squash changes into parent
jj describe -m "message"     # Set change description
jj bookmark create <name>    # Create bookmark (like git branch)
```

**Important**: When the user asks to commit changes, use `jj` commands, not `git` commands.

### Conventional Commits

Always use **Conventional Commits** format for change descriptions:

```
<type>(<scope>): <subject>

<body>
```

**Types**:
- `feat`: New feature
- `fix`: Bug fix
- `refactor`: Code change that neither fixes a bug nor adds a feature
- `perf`: Performance improvement
- `style`: Code style changes (formatting, missing semi-colons, etc.)
- `docs`: Documentation only changes
- `test`: Adding or updating tests
- `chore`: Changes to build process, dependencies, or tooling

**Examples**:
```bash
jj describe -m "feat(salary): add additional component to salary calculator"
jj describe -m "fix(rupiah): allow changing format between commas and dots"
jj describe -m "refactor(api): simplify fetchAPI error handling"
```

## Development Commands

```bash
# Development
npm run dev                    # Start dev server with Turbopack
npm run build                  # Build production bundle
npm start                      # Start production server

# Code Quality
npm run lint                   # Run oxlint (config: .oxlintrc.json)
npm run format                 # Auto-fix with oxlint
npm run typecheck              # Type-check with TypeScript 7 (tsc --noEmit)

# Other
npm run generate-pwa-icons     # Generate PWA icons
npm run stub-api               # Fake VMEDIS/HRIS backends for local builds/tests
npm run check:access           # Fail if a page under app/ has no rule in lib/access.ts
```

### Building and testing without the real backends

The VMEDIS and HRIS backends are only reachable from the local network. To build
or click through the app elsewhere, run the stub API (`scripts/stub-api/server.mjs`),
which serves fake fixtures for every endpoint the app uses:

```bash
npm run stub-api   # http://127.0.0.1:4010, logs any route it has no fixture for
VMEDIS_PROXY_URL=http://127.0.0.1:4010/vmedis/api \
HRIS_PROXY_URL=http://127.0.0.1:4010/hris/api \
MCP_INTERNAL_URL=http://127.0.0.1:4010/mcp MCP_INTERNAL_SECRET=stub \
npm run build   # or npm run dev / npm start
```

Signing in still needs Google OAuth. For local testing, mint an admin session cookie
(`authjs.session-token`) with `encode()` from `next-auth/jwt`, using `AUTH_SECRET`
and `salt: "authjs.session-token"`, with `role: "admin"` in the token.

The stub decides roles from the email's local part, like the real backend
decides them per user: `admin@…`, `staff@…` and `reseller@…` get those roles,
any other email is a guest. Sign-in and `GET /v2/drugs` (which sections each
role sees) follow it, so put the matching email in minted sessions.

## Architecture Overview

This is a Next.js 16 dashboard application (apotek-dashboard) for pharmacy management with HR features, built using:

- **Next.js App Router** with React Server Components (RSC)
- **Turbopack** for faster development builds
- **NextAuth.js v5** (beta) for Google OAuth authentication
- **Role-Based Access Control** (RBAC) with four roles: ADMIN, STAFF, RESELLER, GUEST
- **Dual Backend Integration**: VMEDIS (pharmacy/sales) and HRIS (human resources) APIs
- **SWR** for client-side data fetching with caching
- **Zustand** for complex client state management with persistence
- **shadcn/ui** components built on Radix UI primitives
- **React Compiler** enabled (`reactCompiler: true` in `next.config.js`) for automatic memoization; oxlint `react/*` compiler rules flag code it cannot optimize

## Key Architectural Patterns

### Server/Client Component Split

The codebase follows a strict separation between server and client components:

**Server Components** (default):
- Fetch data directly using async functions
- Pass promises to client components (use React `use()` hook)
- Located in files like `app/[feature]/page.tsx`
- Handle authentication and initial data loading

**Client Components** (`"use client"`):
- Handle interactivity, mutations, and state
- Located in files like `app/[feature]/[feature]-page-client.tsx`
- Use SWR hooks for client-side data fetching
- Use Zustand for complex state management

Example pattern:
```typescript
// Server Component (page.tsx)
export default async function Page() {
  const session = await auth()
  const dataPromise = getDrugs(session)

  return (
    <Suspense fallback={<Fallback />}>
      <ClientPageComponent dataPromise={dataPromise} />
    </Suspense>
  )
}

// Client Component (*-page-client.tsx)
"use client"
export function ClientPageComponent({ dataPromise }) {
  const data = use(dataPromise)
  // Handle interactions, mutations, state
}
```

### Authentication Flow

1. User signs in with Google OAuth
2. JWT callback in `/lib/auth.ts` calls `postLogin()` to fetch user role from backend
3. Role stored in JWT token and session
4. Proxy (`proxy.ts`) enforces page and API access from `lib/access.ts`
5. Navigation menu filtered by the same page rules in `lib/navigation.ts`

**Important**: Session contains `user.role` property added via NextAuth callbacks.

### API Integration

**Two Backend Services**:
- **VMEDIS_PROXY_URL**: Pharmacy/sales/inventory (v1 and v2 APIs)
- **HRIS_PROXY_URL**: HR/employee/salary management (v1 API)

**VMEDIS OpenAPI Spec**: https://raw.githubusercontent.com/turfaa/vmedis-proxy-api/refs/heads/main/docs/openapi.yaml
- Always fetch this spec when working on VMEDIS/pharmacy-related features to check for the latest API contracts

**HRIS OpenAPI Spec**: https://raw.githubusercontent.com/turfaa/apotek-hris/refs/heads/master/docs/openapi.yaml
- Always fetch this spec when working on HRIS-related features to check for the latest API contracts

**Middleware API Rewrites** (`middleware.ts`):
- Routes like `/api/drugs`, `/api/employees`, `/api/salary` are rewritten to backend services
- Each route has `allowedRoles` array for access control
- X-Email header automatically added from session

**Client API Functions** (`/lib/api/*.ts`):
- Centralized `fetchAPI()` function in `/lib/api/base.ts`
- Feature-specific modules export typed interfaces and async functions
- SWR hooks exported from `/lib/api/hooks.ts`
- Two routing modes:
  - Server-side: Uses `VMEDIS_PROXY_URL` or `HRIS_PROXY_URL` directly
  - Client-side: Uses `/api/*` routes (rewritten by middleware)

### State Management Strategies

**Zustand + LocalStorage** (`/lib/api/procurements.ts`):
- For complex state requiring persistence (purchase orders)
- Uses `superJSON` for serialization to handle complex types
- Wrapped with `devtools()` and `persist()` middleware

**React Context**:
- Rupiah format toggle (dots vs commas)
- Global settings that affect formatting across app

**URL Search Params** (nuqs library):
- Print mode: `?print=true`
- Drug selection: `?drug-code=XYZ`
- Month/employee selection in salary calculator
- Makes UI state bookmarkable and shareable

**SWR**:
- Standard data fetching with automatic caching/revalidation
- Hooks exported from `/lib/api/hooks.ts`
- Pattern: `export function useDrugs() { return useSWR("/v1/drugs", getDrugs) }`

### Role-Based Access Control

Four roles, and access is **deny-by-default**. One access table in `lib/access.ts` drives everything:

1. **Page rules** (`pageRules`): path patterns → allowed roles. Matched per path segment
   (`*` = one segment, trailing `**` = the path and everything under it); the most specific
   rule wins. A path with no rule is denied for every role (silent redirect to `/`).
   **Every new page needs a rule** — `npm run check:access` fails otherwise (runs in the
   Docker build and the `check-access` workflow).
2. **API rules** (`apiRules`): `/api/*` prefix → backend path, with separate `read`
   (GET/HEAD) and `write` (other methods) roles. Denied → `401`, unknown `/api/*` → `404`;
   nothing is forwarded in either case. `x-email` is set from the session.
3. **Proxy** (`proxy.ts`): applies both tables to every request.
4. **Navigation** (`lib/navigation.ts`): menu items have no roles of their own; a page is
   shown only if `isPageAllowed()` allows it.
5. **Server components** that fetch sensitive data (`app/salary/**`, `app/employees/**`)
   also call `requireRole()` from `lib/require-role.ts` before fetching.

## Observability

OpenTelemetry, set up in `instrumentation.ts` / `instrumentation.node.ts` (Node.js
runtime only, and only when `OTEL_EXPORTER_OTLP_ENDPOINT` is set):

- Set up from the SDK's parts (tracer and meter providers), not `NodeSDK`,
  which loads exporters the app doesn't use; keep it that way, it's lighter.
- Traces start only with requests (`lib/otel-sampler.ts`): Next.js' spans
  outside any request, such as loading route modules, are not recorded.
- Request spans Next.js leaves named just `GET` (every request's first pass,
  which runs the proxy, and `/api/*` rewrites) are named by
  `lib/otel-span-names.ts` after the app route, API rule or page rule their
  path matches: a bounded set, since the collector makes span metrics per
  span name.

- Next.js traces requests and rendering itself; the undici instrumentation adds
  client spans to server-side `fetch` and sends `traceparent` to the backends.
- `proxy.ts` injects the trace context into `/api/*` rewrites, which Next.js
  proxies without `fetch`.
- In production, server-side `console.*` writes one JSON line per call with
  the active span's `trace_id`/`span_id` (`lib/json-console.ts`); pass one plain
  object to log fields. `onRequestError` logs uncaught errors through it.
- **Trace every heavy function** on the server side: one that calls the
  network (the backends, any HTTP) or calls another heavy function gets its own
  span (`trace.getTracer(...).startActiveSpan`), named `<module>.<Class>.<method>`
  for a class method (so the class shows the layer) or `<module>.<function>`
  otherwise, with attributes explaining the
  work (inputs such as dates and IDs, results such as counts), its error
  recorded (`span.recordException`, error status) and `span.end()` in a
  `finally`. Never put secrets, cookies or request bodies in attributes.
- Request rate/error/latency metrics are derived from the spans by the
  collector. Cluster side: `docs/observability.md` in turfaa/deployments.

## Directory Structure

```
/app                    # Next.js App Router pages
├── api/auth/          # NextAuth handlers
├── [feature]/         # Feature pages (salary, employees, etc.)
│   ├── page.tsx      # Server component (data fetching)
│   └── *-client.tsx  # Client component (interactivity)
└── layout.tsx        # Root layout with auth provider

/lib
├── api/              # API client functions (21 modules)
│   ├── base.ts      # Core fetchAPI function
│   ├── auth.ts      # Login and role management
│   ├── hooks.ts     # SWR hooks
│   └── [feature].ts # Feature-specific APIs
├── auth.ts          # NextAuth configuration
├── navigation.ts    # Role-based navigation routing
├── rupiah.ts        # Currency formatting utilities
└── utils.ts         # Tailwind cn() utility

/components
├── ui/              # shadcn/ui components (Radix-based)
├── drug-selector/   # Drug selection component
├── employee-picker/ # Employee selection
├── date-picker/     # Date selection
├── month-picker/    # Month selection
└── typography/      # Text components

/cui                 # Custom Internal UI
├── types/          # Table type definitions
└── components/     # Custom table component

middleware.ts        # Auth + API rewrites
next.config.js       # output: standalone, React Compiler
components.json      # shadcn/ui configuration
```

## Important Files

- **middleware.ts**: Authentication, API rewrites, role-based access control
- **lib/auth.ts**: NextAuth configuration with Google OAuth, JWT/session callbacks
- **lib/api/base.ts**: Central `fetchAPI()` function, handles VMEDIS/HRIS routing
- **lib/navigation.ts**: Navigation structure with role-based filtering
- **app/layout.tsx**: Root layout, SessionProvider, theme provider
- **app/navbar.tsx**: Navigation menu with role filtering

## Environment Variables

Required environment variables:

```bash
# Backend APIs
VMEDIS_PROXY_URL       # Pharmacy/sales API
HRIS_PROXY_URL         # Human Resources API
MCP_INTERNAL_URL       # apotek-mcp's internal port (Asisten AI), e.g. http://apotek-mcp.apotek-mcp:8081
MCP_INTERNAL_SECRET    # Shared secret sent to apotek-mcp as X-Internal-Secret (server side only)

# NextAuth
AUTH_SECRET            # Encryption secret
AUTH_GOOGLE_ID         # OAuth client ID
AUTH_GOOGLE_SECRET     # OAuth client secret
```

## Component Conventions

**Naming**:
- Server functions: Standard async functions
- Client hooks: Prefix with `use` (useDrugs, usePrintMode)
- Components with Fallback: Export `Component` + `ComponentFallback`
- API methods: `get*` for reads, `post*`/`put*` for writes

**File Organization**:
- `page.tsx`: Server component with data fetching
- `*-page-client.tsx`: Client component with interactivity
- `layout.tsx`: Nested layouts for shared UI

**shadcn/ui Components**:
- Style: "new-york"
- Base color: "slate"
- CSS variables enabled for theming
- Path aliases configured: `@/components`, `@/lib`, `@/components/ui`

## TypeScript Configuration

- Path alias: `@/*` maps to root directory
- Strict mode enabled
- Module resolution: "bundler" (Next.js 15)
- JSX: preserve (handled by Next.js)

## PWA Configuration

- Web app manifest at `/public/manifest.json` (linked from `app/layout.tsx`)
- Icons in `/public` (192x192, 512x512, apple-icon)
- No service worker: `next-pwa` was removed because it is a webpack plugin and
  did nothing under Turbopack builds
- Output: "standalone" for Docker deployments

## Key Implementation Details

**Currency Formatting**:
- Two formats supported: Indonesian (1.000.000,00) and US (1,000,000.00)
- Format toggle component in navbar
- Context-based state persisted across pages
- Helper functions in `lib/rupiah.ts`

**Print Mode**:
- Activated via `?print=true` URL parameter
- Only allowed for ADMIN and STAFF roles
- Conditional rendering of print-specific styles
- Managed by `usePrintMode()` hook

**Drug Selection**:
- Server component fetches drugs with Suspense
- Client component handles selection state
- URL parameter sync with nuqs: `?drug-code=ABC123`

**Salary Calculator**:
- Complex state with multiple inputs
- URL params for month and employee selection
- Real-time calculation with debouncing
- Server-side snapshots for historical data

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
