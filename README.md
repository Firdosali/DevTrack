# DevTrack

DevTrack is a full-stack project and issue management platform built with React, Vite, Node.js, Express, and MongoDB.

## Current implementation

The repository includes:

- An npm-workspaces monorepo containing `client/` and `server/`
- A minimal Vite React application
- An Express API with MongoDB/Mongoose connection management and health endpoints
- User, Project, and ProjectMember Mongoose models
- Project CRUD APIs with project-membership authorization foundations
- Placeholder environment examples
- ESLint, Prettier, Vitest, Testing Library, Supertest, and workspace scripts

JWT authentication, login/registration, and issue management are not implemented.

## Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- A MongoDB deployment is needed to run the API; project integration tests use an isolated in-memory replica set

## Setup

```sh
npm install
cp .env.example .env
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Replace the placeholders with environment-specific values. Never commit real `.env` files or credentials.

The server reads `PORT`, `NODE_ENV`, and `MONGODB_URI` from `server/.env`. The actual `.env` file is local-only; keep credentials out of examples, source, documentation, and logs.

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

## Project API

Project endpoints are under `/api/v1/projects`:

| Method | Route | Purpose | Authorization |
| --- | --- | --- | --- |
| `POST` | `/api/v1/projects` | Create a project and its owner membership | Existing active user |
| `GET` | `/api/v1/projects` | List the actor's projects with pagination | Active user with memberships |
| `GET` | `/api/v1/projects/:projectId` | Read project details | Any project member |
| `PATCH` | `/api/v1/projects/:projectId` | Update project details | Owner or admin |
| `POST` | `/api/v1/projects/:projectId/archive` | Archive a project | Owner |
| `DELETE` | `/api/v1/projects/:projectId` | Permanently delete project and memberships | Owner; MongoDB transactions required |

Until JWT authentication is implemented, these routes accept `X-DevTrack-User-ID` only in development and test environments. This temporary header is not authentication and is disabled in production. Do not rely on it as an identity or security boundary.

## Integration tests

`npm test` starts an isolated, single-node in-memory MongoDB replica set for server integration tests. Test users are created directly in this disposable database using generated test email addresses. Collections are cleared between tests; the tests do not read `server/.env`, use Atlas credentials, or seed a live database. The replica set supports testing transactional project deletion.

You can run a workspace independently:

```sh
npm run dev -w client
npm run dev -w server
```

## Scripts

| Command          | Purpose                                                        |
| ---------------- | -------------------------------------------------------------- |
| `npm install`    | Install all workspace dependencies and update the lockfile     |
| `npm run dev`    | Start the React and Express development processes              |
| `npm run lint`   | Run ESLint and verify formatting with Prettier                 |
| `npm run format` | Format repository files                                        |
| `npm test`       | Run client and server test suites                              |
| `npm run build`  | Build the Vite client and syntax-check the server entry points |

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
  src/
    app.js
    app.test.js
    config/
    errors/
    middleware/
    models/
    modules/projects/
    server.js
    test/
  vitest.config.js
README.md
package.json
.env.example
.gitignore
eslint.config.js
```

## Important configuration

- `package.json` defines npm workspaces and shared scripts for the monorepo.
- `client/vite.config.js` configures Vite, React, the development server, and the client test environment.
- `server/src/app.js` composes the Express application and exposes it for testing.
- `server/src/server.js` is the process entry point that starts the HTTP listener.
- `server/src/config/database.js` manages MongoDB connectivity and the database health check.
- `server/src/modules/projects/` contains the project API schemas, routes, controller, service, and integration tests.
- `server/src/test/integration-database.js` starts and cleans up the isolated integration-test database and provides test-only user fixtures.
- `server/vitest.config.js` configures server tests for the Node environment.
- `eslint.config.js` applies JavaScript and JSX lint rules, browser/server globals, React hooks rules, and React refresh rules.
- `.prettierignore` keeps generated and dependency directories out of formatting checks.
- `.env.example` files document required variable names with placeholders and contain no real credentials.
