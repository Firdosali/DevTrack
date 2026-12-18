# DevTrack

DevTrack is a full-stack project and issue management platform built with React, Vite, Node.js, Express, and MongoDB.

## Current implementation

The repository includes:

- An npm-workspaces monorepo containing `client/` and `server/`
- A minimal Vite React application scaffold
- An Express API with Helmet, credentialed CORS allowlisting, MongoDB/Mongoose lifecycle management, and health endpoints
- Cookie-based HS256 JWT authentication with revocable `AuthSession` persistence and CSRF protection
- Protected user profile APIs (`GET`/`PATCH /api/v1/users/me`)
- Project CRUD and project member management APIs with role-based authorization
- Project-scoped issue management with atomic per-project issue numbering, comments, and append-only activity history
- OpenAPI specification at `server/openapi.yaml`
- ESLint, Prettier, Vitest, Testing Library, Supertest, and isolated `MongoMemoryReplSet` integration tests

## Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- A MongoDB deployment is needed to run the API. A replica set is required for transactional project ownership changes, issue creation/update/comment activity writes, and project/issue deletion; integration tests run against an isolated in-memory replica set

## Setup

```sh
npm install
cp .env.example .env
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Replace the placeholders with environment-specific values. Never commit real `.env` files or credentials.

### Server environment variables (`server/.env`)

| Variable               | Description                                                                  |
| ---------------------- | ---------------------------------------------------------------------------- |
| `PORT`                 | HTTP port for the Express server (default `3001`)                            |
| `NODE_ENV`             | `development`, `test`, or `production`                                       |
| `MONGODB_URI`          | MongoDB connection URI (`mongodb://` or `mongodb+srv://`)                    |
| `JWT_SECRET`           | High-entropy signing secret (at least 32 characters)                         |
| `JWT_ISSUER`           | Expected JWT `iss` claim                                                     |
| `JWT_AUDIENCE`         | Expected JWT `aud` claim                                                     |
| `JWT_ACCESS_TOKEN_TTL` | Access token lifetime in seconds (`60`–`3600`, default `900`)                |
| `FRONTEND_ORIGINS`     | Comma-separated HTTP(S) origins without paths (e.g. `http://localhost:5173`) |

## Development

Start both workspace applications:

```sh
npm run dev
```

- React client: `http://localhost:5173`
- Express API: `http://localhost:3001`
- API health: `http://localhost:3001/api/health`
- Database health: `http://localhost:3001/api/health/db`

The API waits for MongoDB before listening. The database health endpoint reports connection readiness without returning connection details.

## API Overview

Full request/response schemas and error contracts are documented in [server/openapi.yaml](server/openapi.yaml).

### Authentication & User Profile

| Method  | Route                   | Purpose                                                | Auth / CSRF                   |
| ------- | ----------------------- | ------------------------------------------------------ | ----------------------------- |
| `POST`  | `/api/v1/auth/register` | Register a user (`12`–`72` byte bcrypt password)       | Public                        |
| `POST`  | `/api/v1/auth/login`    | Authenticate and create revocable `AuthSession`        | Public (sets session cookies) |
| `GET`   | `/api/v1/auth/me`       | Return authenticated user                              | `devtrack.access` cookie      |
| `POST`  | `/api/v1/auth/logout`   | Revoke current `AuthSession` and clear session cookies | Cookie + `X-CSRF-Token`       |
| `GET`   | `/api/v1/users/me`      | Retrieve authenticated user profile                    | `devtrack.access` cookie      |
| `PATCH` | `/api/v1/users/me`      | Update `name` and/or `avatarUrl` only                  | Cookie + `X-CSRF-Token`       |

### Projects & Project Members

| Method   | Route                                         | Purpose                                                      | Required Project Role     |
| -------- | --------------------------------------------- | ------------------------------------------------------------ | ------------------------- |
| `POST`   | `/api/v1/projects`                            | Create a project and its owner membership                    | Active authenticated user |
| `GET`    | `/api/v1/projects`                            | List the actor's projects with pagination                    | Active authenticated user |
| `GET`    | `/api/v1/projects/:projectId`                 | Read project details                                         | Any member (`read`)       |
| `PATCH`  | `/api/v1/projects/:projectId`                 | Update project details                                       | `owner` or `admin`        |
| `POST`   | `/api/v1/projects/:projectId/archive`         | Archive a project                                            | `owner`                   |
| `DELETE` | `/api/v1/projects/:projectId`                 | Delete project, members, issues, comments, activity, counter | `owner` (transactional)   |
| `GET`    | `/api/v1/projects/:projectId/members`         | List project members with role filter/pagination             | Any member (`read`)       |
| `POST`   | `/api/v1/projects/:projectId/members`         | Add an existing active user by normalized email              | `owner` or `admin`\*      |
| `PATCH`  | `/api/v1/projects/:projectId/members/:userId` | Update a member's role                                       | `owner` or `admin`\*\*    |
| `DELETE` | `/api/v1/projects/:projectId/members/:userId` | Remove a project member                                      | `owner` or `admin`\*\*    |

\* Admins cannot assign the `owner` role.

\*\* Admins cannot modify or remove an `owner`; the final `owner` cannot be demoted or removed (`409 FINAL_OWNER_REQUIRED`).

### Issues, Comments & Activity

| Method   | Route                                                  | Purpose                                              | Required Project Role         |
| -------- | ------------------------------------------------------ | ---------------------------------------------------- | ----------------------------- |
| `POST`   | `/api/v1/projects/:projectId/issues`                   | Create issue with atomic project-local number        | `owner`, `admin`, or `member` |
| `GET`    | `/api/v1/projects/:projectId/issues`                   | List issues (filter/sort/paginate)                   | Any member (`read`)           |
| `GET`    | `/api/v1/projects/:projectId/issues/:issueId`          | Read issue details                                   | Any member (`read`)           |
| `PATCH`  | `/api/v1/projects/:projectId/issues/:issueId`          | Update issue and append change activity event        | `owner`, `admin`, or `member` |
| `DELETE` | `/api/v1/projects/:projectId/issues/:issueId`          | Delete issue, comments, and activity transactionally | `owner` or `admin`            |
| `POST`   | `/api/v1/projects/:projectId/issues/:issueId/comments` | Add issue comment and `comment_added` activity       | `owner`, `admin`, or `member` |
| `GET`    | `/api/v1/projects/:projectId/issues/:issueId/comments` | List issue comments chronologically                  | Any member (`read`)           |
| `GET`    | `/api/v1/projects/:projectId/issues/:issueId/activity` | List append-only issue activity chronologically      | Any member (`read`)           |

## Security Notes

- `devtrack.access` is an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when `NODE_ENV=production`) scoped to `/api/v1`.
- Every protected request validates the JWT signature (`HS256`), `iss`, `aud`, `exp`, active `AuthSession` (`revokedAt: null`, `expiresAt > now`), and active `User`, and updates `AuthSession.lastUsedAt`.
- Mutating authenticated requests (`POST`, `PUT`, `PATCH`, `DELETE`) require matching `devtrack.csrf` cookie and `X-CSRF-Token` header values verified against the session's SHA-256 `csrfTokenHash`.
- Assignees on issues must be active, non-viewer members of the same project.
- `X-DevTrack-User-ID` is disabled on all API routes and is never accepted as an authentication fallback.

## Integration tests

`npm test` starts an isolated, single-node in-memory MongoDB replica set (`MongoMemoryReplSet`) for server integration tests. Collections are cleared between tests; tests never read `server/.env`, connect to Atlas, or seed a live database.

## Scripts

| Command                | Purpose                                                        |
| ---------------------- | -------------------------------------------------------------- |
| `npm install`          | Install all workspace dependencies and update the lockfile     |
| `npm run dev`          | Start the React and Express development processes              |
| `npm run lint`         | Run ESLint across the repository (`--max-warnings=0`)          |
| `npm run format`       | Format repository files                                        |
| `npm run format:check` | Check Prettier formatting                                      |
| `npm test`             | Run client and server test suites                              |
| `npm run build`        | Build the Vite client and syntax-check the server entry points |

## Project layout

```text
client/
  src/
    App.jsx
    App.test.jsx
    main.jsx
    styles.css
  vite.config.js
server/
  openapi.yaml
  src/
    app.js
    app.test.js
    config/
    errors/
    middleware/
    models/
    modules/
      auth/
      issues/
      projects/
      users/
    server.js
    test/
  vitest.config.js
README.md
package.json
.env.example
.gitignore
eslint.config.js
```
