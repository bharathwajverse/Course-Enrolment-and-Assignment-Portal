# Team Contribution & Viva Guide — Course Enrolment and Assignment Portal

**Project:** Course Enrolment and Assignment Portal (MERN Stack — Section 211 · S-016 · Group LG-4)

This document divides the repository equally into **4 balanced, non-overlapping vertical modules** covering **100% of tracked source, config, and documentation files** (57 non-lockfile files · 5,313 lines; average **1,328 lines/member**, spread ±5.4%).

> Replace `[Name]` and `[Roll No.]` with the final 4 team member details before submission.

---

## 1. Overview Matrix

| Member | Assigned Module | Files | Lines\* | Key Deliverable |
| --- | --- | ---: | ---: | --- |
| **Member 1** (`abhiram547` — `[Roll No.]`) | Core Server, MongoDB Atlas, Seeder, JWT Auth & App Shell | 20 | 1,279 | Express 5 bootstrap, Atlas DB connection + SRV fallback, idempotent seeder, `bcrypt` + JWT auth, live session verification, Login/Register UI & protected routes |
| **Member 2** (`srijani yerra` — `252U1R1232`) | RBAC, Error Logging, Admin Dashboard, Validation, Assignments & CSV Stream | 14 | 1,279 | Role guards, async JSONL `error.log`, Admin stats/users/faculty/logs API & dashboard, Zod validation, Assignments CRUD & streaming CSV gradebook export |
| **Member 3** (`Syalada Sai Manikanta Bharadwaj` — `[Roll No.]`) | Courses & Enrolments CRUD, Aggregation Query API, Courses UI, CI & Docs | 16 | 1,355 | Course CRUD, `$lookup`/`$facet` search/filter/sort/pagination, transactional enrolment seat-capacity check, Courses catalog UI, CI workflow & docs |
| **Member 4** (`SRIMURTHI ASHISH` — `252U1R1233`) | Submissions File Pipeline, Grades CRUD & Course Detail Workspace UI | 7 | 1,400 | 5 MB `multer` upload/replace/delete with deadline & graded-lock checks, streamed downloads, Grades CRUD (`score <= maxScore`) & tabbed Course Detail UI |

\* Exact physical line counts across all tracked non-lockfile files (excluding generated `package-lock.json` files and this `CONTRIBUTION.md`).

---

## 2. Detailed File Ownership & Viva Scope

### Member 1 — Core Server, MongoDB Atlas, Seeder, JWT Auth & App Shell (`20 files · 1,279 lines`)
- **Backend (11 files):** `backend/server.js`, `backend/app.js`, `backend/config/db.js`, `backend/config/seedMongo.js`, `backend/utils/constants.js`, `backend/utils/http.js`, `backend/middleware/auth.middleware.js`, `backend/middleware/logger.middleware.js`, `backend/models/User.js`, `backend/controllers/auth.controller.js`, `backend/routes/auth.routes.js`
- **Frontend (9 files):** `frontend/src/main.jsx`, `frontend/src/index.css`, `frontend/src/App.jsx`, `frontend/src/lib/api.js`, `frontend/src/context/AuthContext.jsx`, `frontend/src/components/Navbar.jsx`, `frontend/src/components/ProtectedRoute.jsx`, `frontend/src/pages/LoginPage.jsx`, `frontend/src/pages/RegisterPage.jsx`
- **Endpoints / Views:** `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `/login`, `/register`, `Navbar`, `ProtectedRoute`.
- **Viva Highlights:**
  1. Why `authenticate` re-queries MongoDB on every protected request (instant revocation for deleted or suspended users).
  2. Why `register` hardcodes `role: 'student'` and hides `passwordHash` via `select: false`.
  3. How Axios avoids logout loops on failed `/auth/login` attempts while clearing expired tokens on protected routes.

### Member 2 — RBAC, Error Logging, Admin Dashboard, Validation, Assignments & CSV Stream (`14 files · 1,279 lines`)
- **Backend (9 files):** `backend/middleware/rbac.middleware.js`, `backend/middleware/error.middleware.js`, `backend/controllers/admin.controller.js`, `backend/routes/admin.routes.js`, `backend/utils/validation.js`, `backend/models/Assignment.js`, `backend/controllers/assignments.controller.js`, `backend/routes/assignments.routes.js`, `backend/streams/exportGradebook.stream.js`
- **Frontend (5 files):** `frontend/src/pages/AdminDashboardPage.jsx`, `frontend/src/components/Alert.jsx`, `frontend/src/components/EmptyState.jsx`, `frontend/src/components/Modal.jsx`, `frontend/src/lib/format.js`
- **Endpoints / Views:** `/api/admin/*`, `/api/assignments/*`, `GET /api/courses/:courseId/gradebook.csv`, `/admin` dashboard, shared `Alert`/`EmptyState`/`Modal` primitives.
- **Viva Highlights:**
  1. How `errorHandler` writes async non-blocking JSONL entries (`node:fs/promises`) and redacts internal `5xx` details.
  2. How `exportCourseGradebook` streams a Mongoose `.cursor()` through a `Transform` stream via `pipeline()` with formula-injection protection (`'`).
  3. Why lowering an assignment's `maxScore` below an existing grade returns `409`.

### Member 3 — Courses & Enrolments CRUD, Aggregation Query API, Courses UI, CI & Docs (`16 files · 1,355 lines`)
- **Backend (6 files):** `backend/models/Course.js`, `backend/controllers/courses.controller.js`, `backend/routes/courses.routes.js`, `backend/models/Enrolment.js`, `backend/controllers/enrolments.controller.js`, `backend/routes/enrolments.routes.js`
- **Frontend (1 file):** `frontend/src/pages/CoursesPage.jsx`
- **Config, CI & Docs (9 files):** `.github/workflows/ci.yml`, `.gitignore`, `README.md`, `backend/.env.example`, `backend/package.json`, `frontend/.env.example`, `frontend/index.html`, `frontend/package.json`, `frontend/vite.config.js`
- **Endpoints / Views:** `/api/courses/*` (CRUD + search/filter/sort/pagination), `/api/enrolments/*`, `/courses` catalog page.
- **Viva Highlights:**
  1. How `listCourses` uses `$lookup` + `$addFields` + `$facet` to compute live `enrolmentCount`/`seatsLeft` and paginate in one pipeline.
  2. How `createEnrolment` prevents double-enrolment (`{ course: 1, student: 1 }` unique index) and last-seat overbooking (MongoDB transaction).
  3. How `escapeRegex` protects `GET /api/courses?search=...` from regex injection.

### Member 4 — Submissions File Pipeline, Grades CRUD & Course Detail Workspace UI (`7 files · 1,400 lines`)
- **Backend (6 files):** `backend/models/Submission.js`, `backend/controllers/submissions.controller.js`, `backend/routes/submissions.routes.js`, `backend/models/Grade.js`, `backend/controllers/grades.controller.js`, `backend/routes/grades.routes.js`
- **Frontend (1 file):** `frontend/src/pages/CourseDetailPage.jsx`
- **Endpoints / Views:** `/api/submissions/*` (upload, replace, streamed download, delete), `/api/grades/*`, `/courses/:id` tabbed workspace.
- **Viva Highlights:**
  1. How `createSubmission` enforces deadline, active enrolment, unique `(assignment, student)`, 5 MB limit, and cleans up orphaned disk files on DB failure.
  2. Why graded submissions return `409` on replace or delete.
  3. Why the frontend downloads protected files and gradebook CSVs via Axios `responseType: 'blob'` instead of plain `<a>` links.

---

## 3. Git Branch & PR Workflow

Each member works on their own branch, commits under their own GitHub account, and opens a PR to `main`:

- **Member 1:** `feature/m1-auth-core`
- **Member 2:** `feature/m2-admin-rbac-csv`
- **Member 3:** `feature/m3-courses-enrolments`
- **Member 4:** `feature/m4-submissions-grades`

Rules: never push directly to `main` from feature work, never commit `.env` or secrets, keep commits focused (`feat:`, `fix:`, `docs:`, `test:`).
