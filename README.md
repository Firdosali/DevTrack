# DevTrack — Project & Issue Management Platform

**A full-stack MERN application for managing projects, teams, tasks, and development workflows.**

[Live Application](https://devtrack-client-nu.vercel.app/) · [GitHub Repository](https://github.com/Firdosali/DevTrack)

---

## 1. Overview

DevTrack is a project and issue management platform built using the MERN stack. It allows users to create projects, manage team members, assign roles, track issues, collaborate through comments, and monitor project progress.

The application combines a React frontend with a RESTful Express API and MongoDB database. It includes authentication, role-based access control, protected operations, and automated tests.

## 2. Features

### Dashboard
- Overview of projects and issue statistics.
- Project progress and issue status visualizations.
- Recent issue activity and upcoming deadlines.
- Loading, empty, and error states.

### Authentication and User Profile
- User registration and login.
- Cookie-based JWT authentication.
- Protected routes and session management.
- User profile viewing and updating.
- CSRF protection for authenticated mutations.

### Project Management
- Create, view, update, archive, and delete projects.
- Project-specific workspaces.
- Project overview and progress information.
- Project member management.

### Team and Role Management
- Add existing users to projects.
- Assign and update project roles.
- Remove project members.
- Role-based permissions for owners, admins, members, and viewers.
- Protection against unauthorized owner changes.

### Issue Management
- Create, view, update, and delete issues.
- Track issue status and priority.
- Assign issues to eligible project members.
- Filter, sort, and paginate issue lists.
- Track due dates and overdue issues.
- Add comments and view issue activity history.

### Kanban Board
- Organize issues by workflow status.
- Move issues between status columns.
- Update status using accessible controls.
- Optimistic updates with rollback when an operation fails.

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 8, React Router |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, HTTP-only cookies, CSRF protection |
| API | REST API, OpenAPI |
| Testing | Vitest, Testing Library, Supertest, MongoMemoryReplSet |
| Code Quality | ESLint, Prettier |
| Version Control | Git, GitHub |
| Deployment | Vercel (frontend), Railway (backend) |

## 4. Architecture

DevTrack follows a client-server architecture.

```text
                 User / Browser
                       |
                       v
              React Frontend
                 (Vite)
                       |
                REST API Requests
                       |
                       v
              Express.js Backend
                       |
          +------------+------------+
          |            |            |
       Auth         Projects       Issues
       Module       Module         Module
          |            |            |
          +------------+------------+
                       |
                       v
                  Mongoose
                       |
                       v
                    MongoDB
```

**Frontend:** React components handle the user interface, routing, forms, and API communication.

**Backend:** Express routes and middleware handle authentication, validation, authorization, and application logic.

**Database:** MongoDB stores users, authentication sessions, projects, memberships, issues, comments, and activity records.

**Security:** Protected operations validate authenticated sessions and enforce project-level permissions. Mutating authenticated requests use CSRF token validation.

## 5. Project Structure

```text
DevTrack/
├── client/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── features/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   └── vite.config.js
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── errors/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── issues/
│   │   │   ├── projects/
│   │   │   └── users/
│   │   └── server.js
│   ├── openapi.yaml
│   └── test/
│
├── package.json
├── package-lock.json
├── eslint.config.js
├── .env.example
└── README.md
```

## 6. Getting Started

### Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- MongoDB deployment

A MongoDB replica set is required for transactional operations. The integration test suite uses an isolated in-memory replica set.

### Installation

Clone the repository:

```bash
git clone https://github.com/Firdosali/DevTrack.git
cd DevTrack
```

Install dependencies:

```bash
npm install
```

Create environment files:

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
Copy-Item client/.env.example client/.env
Copy-Item server/.env.example server/.env
```

**macOS / Linux:**

```bash
cp .env.example .env
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Configure the required environment variables before starting the application.

### Server Environment Variables

Configure these values in `server/.env`:

| Variable | Description |
|---|---|
| `PORT` | Express server port (default: 3001) |
| `NODE_ENV` | Application environment |
| `MONGODB_URI` | MongoDB connection URI |
| `JWT_SECRET` | High-entropy JWT signing secret (minimum 32 characters) |
| `JWT_ISSUER` | Expected JWT issuer |
| `JWT_AUDIENCE` | Expected JWT audience |
| `JWT_ACCESS_TOKEN_TTL` | Access token lifetime in seconds |
| `FRONTEND_ORIGINS` | Comma-separated allowed frontend origins |

Never commit real environment files, database credentials, or JWT secrets.

### Run the Application

Start both frontend and backend:

```bash
npm run dev
```

Default development URLs:

| Service | URL |
|---|---|
| React frontend | http://localhost:5173 |
| Express API | http://localhost:3001 |
| API health | http://localhost:3001/api/health |
| Database health | http://localhost:3001/api/health/db |

The backend waits for MongoDB to become available before accepting requests.
Application screenshots showcasing the dashboard, project workspace, issue management, and Kanban board are available in the docs/screenshots/ directory.
## 7. API Documentation

The REST API is versioned under:

```text
/api/v1
```

The complete API specification, including request and response schemas, is available in:

[`server/openapi.yaml`](server/openapi.yaml)

Main API modules:

- Authentication and user profile
- Projects and project members
- Issues, comments, and activity history

## 8. Testing and Code Quality

DevTrack includes frontend and backend automated tests.

Run the test suites:

```bash
npm test
```

Run frontend and backend tests individually:

```bash
npm run test:run -w client
npm run test:run -w server
```

Run linting:

```bash
npm run lint
```

Check formatting:

```bash
npm run format:check
```

Build the application:

```bash
npm run build
```

### Verified Test Results

The development verification run reported:

| Check | Result |
|---|---:|
| Client tests | 141 passed |
| Server tests | 121 passed |
| ESLint | Passed |
| Prettier | Passed |
| Production build | Passed |

The backend integration tests use an isolated in-memory MongoDB replica set. They do not use the production database or require production credentials.

## 9. Deployment

The application is configured for separate frontend and backend deployments.

- **Frontend:** Vercel
- **Backend:** Railway
- **Database:** MongoDB Atlas

Deployment configuration uses environment variables rather than hard-coded credentials. The frontend uses the configured API base URL and Vercel rewrite proxy for API requests.

Live links:

- Frontend: https://devtrack-client-nu.vercel.app/
- Backend: https://devtrack-production-89d5374d.up.railway.app/

## 10. Code0-Assisted Development

Code0 was used as a development assistant during selected implementation, debugging, and verification activities. The following examples describe actual work carried out during development.

### Activity 1 — Authentication and Session Security

**AI-assisted work:** Helped implement and review cookie-based JWT authentication, session persistence, and CSRF protection.

**Independent verification:** Reviewed authentication flows and ran backend integration tests covering login, logout, protected requests, and session behavior.

**Outcome:** Authentication and session handling were covered by automated integration tests.

### Activity 2 — Project and Member Authorization

**AI-assisted work:** Helped review role-based access rules and project ownership operations.

**Independent verification:** Ran authorization tests covering project roles, owner restrictions, and concurrent ownership changes.

**Outcome:** Project operations enforce role-based permissions, including protection of the final project owner.

### Activity 3 — Issue Management and Data Integrity

**AI-assisted work:** Assisted with issue workflows, comments, activity records, and transactional data handling.

**Independent verification:** Ran backend integration tests for issue creation, updates, comments, and related activity records.

**Outcome:** Issue workflows and associated records are covered by backend tests.

### Activity 4 — Deployment and Frontend Integration

**AI-assisted work:** Assisted with deployment configuration, Vite production build compatibility, and frontend API proxy configuration.

**Independent verification:** Ran production builds, checked the compiled frontend bundle, and tested the API configuration.

**Outcome:** Deployment configuration and production build behavior were validated. Live deployment workflows should be considered separately from local automated test results.

### Activity 5 — CSRF Cookie Debugging

**AI-assisted work:** Assisted in investigating a production CSRF validation failure caused by cookie path configuration.

**Independent verification:** Inspected browser network requests and response behavior, updated integration coverage, and performed a negative regression check using the previous cookie path.

**Outcome:** The CSRF cookie path was corrected and backend integration tests passed.

Code0 was used as an AI-assisted development tool throughout the development of DevTrack. It helped with code generation, architecture planning, debugging, implementation suggestions and test development. I reviewed the generated changes, ran automated tests, investigated errors and independently verified the resulting functionality before accepting changes.

## 11. Future Improvements

Potential future enhancements include:

- Email-based project invitations.
- Global search across projects and issues.
- Real-time notifications.
- More detailed project analytics.
- Expanded dashboard reporting.

---

## Author

**Firdos Ali**

B.Tech — Artificial Intelligence and Machine Learning

GitHub: [Firdosali](https://github.com/Firdosali)

---

*DevTrack was developed as a full-stack MERN application to demonstrate frontend development, backend API design, database integration, authentication, authorization, testing, and deployment workflows.*
