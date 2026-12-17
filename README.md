# DevTrack

DevTrack is a full-stack project and issue management platform built with React, Vite, Node.js, Express, and MongoDB.

## Repository status

This repository is in **Phase 1: Repository Foundation**. It currently provides:

- An npm-workspaces monorepo containing `client/` and `server/`
- A minimal Vite React application
- A minimal Express application with a health endpoint
- Mongoose as the prepared backend dependency
- Placeholder environment examples
- ESLint, Prettier, Vitest, Testing Library, Supertest, and workspace scripts

Authentication, database models, project and issue APIs, and business workflows are not implemented in this phase.

## Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- MongoDB is optional for the foundation and is not required to run the initial scaffold

## Setup

```sh
npm install
cp .env.example .env
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Replace the placeholders with environment-specific values. Never commit real `.env` files or credentials.

## Development

Start both workspace applications:

```sh
npm run dev
```

- React client: `http://localhost:5173`
- Express API: `http://localhost:3001`
- Health check: `http://localhost:3001/api/health`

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
    server.js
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
- `server/vitest.config.js` configures server tests for the Node environment.
- `eslint.config.js` applies JavaScript and JSX lint rules, browser/server globals, React hooks rules, and React refresh rules.
- `.prettierignore` keeps generated and dependency directories out of formatting checks.
- `.env.example` files document required variable names with placeholders and contain no real credentials.
