# Course Enrolment and Assignment Portal (LG-4)

Full-stack MERN application (**Backend Development Fundamentals · Section 211 · S-016 · Group LG-4**) built with **Express 5**, **MongoDB Atlas (Mongoose)**, **Zod**, **JWT + bcryptjs**, streaming **CSV gradebook export**, and **Vite + React 19 + Tailwind CSS v4**.

**Faculty:** Mr. Yugandhar Gurjalwar  
**Team:** Srijani Yerram (`courses`) · Srimurthi Ashish (`enrolments`) · Sure Abhiram (`assignments`) · Syed Israr Hussain (`submissions`) · Syalada Sai Manikanta Bharadwaj (`grades`, auth & CSV gradebook stream)

---

## Project Structure

```text
.
├── .github/workflows/ci.yml   # GitHub Actions CI (backend syntax + frontend build)
├── .gitignore                 # Ignores node_modules, .env, logs, uploads, dist
├── README.md                  # Architecture, setup, demo accounts & API reference
├── backend/                   # Express 5 + Mongoose + MongoDB Atlas API
│   ├── .env.example           # Copy to backend/.env
│   ├── package.json
│   ├── server.js              # Entrypoint & graceful shutdown
│   ├── app.js                 # Express 5 app, headers, CORS, rate limit & routes
│   ├── config/
│   │   ├── db.js              # MongoDB Atlas connection (with SRV DNS fallback)
│   │   └── seedMongo.js       # Idempotent demo data seeder
│   ├── controllers/           # auth, admin, courses, enrolments, assignments, submissions, grades
│   ├── middleware/            # auth, rbac, logger, error (async JSONL error.log)
│   ├── models/                # User, Course, Enrolment, Assignment, Submission, Grade
│   ├── routes/                # auth, admin, courses, enrolments, assignments, submissions, grades
│   ├── streams/
│   │   └── exportGradebook.stream.js
│   └── utils/                 # constants, http, validation (Zod)
└── frontend/                  # Vite + React 19 + Tailwind CSS v4 SPA
    ├── .env.example           # Copy to frontend/.env
    ├── package.json
    ├── index.html
    ├── vite.config.js
    └── src/
        ├── main.jsx
        ├── index.css
        ├── App.jsx
        ├── context/AuthContext.jsx
        ├── lib/               # api.js, format.js
        ├── components/        # Alert, EmptyState, Modal, Navbar, ProtectedRoute
        └── pages/             # LoginPage, RegisterPage, CoursesPage, CourseDetailPage, AdminDashboardPage
```

---

## Role-Based Access Control (RBAC)

| Action | `admin` | `faculty` (course owner) | `student` | Unauthenticated |
| --- | :---: | :---: | :---: | :---: |
| `GET /api/health` | ✅ | ✅ | ✅ | ✅ |
| `POST /api/auth/register`, `POST /api/auth/login` | ✅ | ✅ | ✅ | ✅ |
| `GET /api/auth/me` | ✅ | ✅ | ✅ | ❌ `401` |
| `GET /api/admin/*`, `POST /api/admin/faculty`, `PATCH /api/admin/users/:userId/status` | ✅ | ❌ `403` | ❌ `403` | ❌ `401` |
| `GET /api/courses`, `GET /api/courses/:courseId` (search, filter, sort, paginate) | ✅ | ✅ | ✅ | ❌ `401` |
| `POST /api/courses` | ✅ (with `facultyId`) | ✅ (self) | ❌ `403` | ❌ `401` |
| `PATCH / DELETE /api/courses/:courseId` | ✅ | ✅ (own only) | ❌ `403` | ❌ `401` |
| `GET /api/courses/:courseId/gradebook.csv` (stream) | ✅ | ✅ (own only) | ❌ `403` | ❌ `401` |
| `POST / PATCH / DELETE /api/enrolments` | ✅ | ❌ `403` | ✅ (self) | ❌ `401` |
| `POST / PATCH / DELETE /api/assignments` | ✅ | ✅ (own courses) | ❌ `403` | ❌ `401` |
| `GET /api/assignments` | ✅ (all) | ✅ (own courses) | ✅ (active enrolments) | ❌ `401` |
| `POST / PUT / DELETE /api/submissions` (5 MB upload, before deadline) | ✅ | ❌ `403` | ✅ (self, ungraded) | ❌ `401` |
| `GET /api/submissions/:submissionId/file` (streamed download) | ✅ | ✅ (own courses) | ✅ (self) | ❌ `401` |
| `POST / PATCH / DELETE /api/grades` (`score <= maxScore`) | ✅ | ✅ (own courses) | ❌ `403` | ❌ `401` |

---

## Setup & Run (PowerShell)

```powershell
# 1. Install dependencies
cd backend; npm install; cd ..
cd frontend; npm install; cd ..

# 2. Configure environment files
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
# Edit backend\.env with your MONGODB_URI, MONGODB_DB=lg4_course_portal, and 32+ char JWT_SECRET.

# 3. Seed MongoDB Atlas cluster (idempotent)
cd backend
npm run seed

# 4. Terminal 1 — Start backend API (http://localhost:5000)
cd backend
npm run dev

# 5. Terminal 2 — Start frontend UI (http://localhost:5173)
cd frontend
npm run dev
```

### Demo Seed Accounts (Development Only)

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| `admin` | Campus Office Admin | `admin@lg4portal.dev` | `DevAdmin!Login1` |
| `faculty` | Dr. Anita Rao | `faculty@example.org` | `DevFaculty!Login1` |
| `faculty` | Mr. Yugandhar Gurjalwar | `yugandhar@lg4portal.dev` | `DevFaculty!Login2` |
| `student` | Srijani Yerram | `srijani@lg4portal.dev` | `DevStudent!Login1` |
| `student` | Srimurthi Ashish | `ashish@lg4portal.dev` | `DevStudent!Login2` |
| `student` | Sure Abhiram | `abhiram@lg4portal.dev` | `DevStudent!Login3` |
| `student` | Syed Israr Hussain | `israr@lg4portal.dev` | `DevStudent!Login4` |
| `student` | Syalada Sai Manikanta Bharadwaj | `bharadwaj@lg4portal.dev` | `DevStudent!Login5` |

---

## Key Endpoint Reference

- **Auth (`/api/auth`):** `POST /register` (creates `student` only), `POST /login` (blocks `suspended` with `403`), `GET /me`
- **Admin (`/api/admin`):** `GET /stats`, `GET /users`, `POST /faculty`, `PATCH /users/:userId/status`, `GET /logs`
- **Courses (`/api/courses`):** `GET /` (`search`, `department`, `credits`, `seatsLeft`, `sort`, `order`, `page`, `limit`), `GET /:courseId`, `POST /`, `PUT`/`PATCH /:courseId`, `DELETE /:courseId`, `GET /:courseId/gradebook.csv`, plus nested `/:courseId/{enrolments,assignments,submissions,grades}`
- **Enrolments (`/api/enrolments`):** `GET /`, `GET /:enrolmentId`, `POST /` (transactional seat capacity check), `PUT`/`PATCH /:enrolmentId`, `DELETE /:enrolmentId` (`204`)
- **Assignments (`/api/assignments`):** `GET /`, `GET /:assignmentId`, `GET /:assignmentId/submissions`, `POST /`, `PUT`/`PATCH /:assignmentId` (blocks `maxScore` below existing grades), `DELETE /:assignmentId` (`204`)
- **Submissions (`/api/submissions`):** `GET /`, `GET /:submissionId`, `GET /:submissionId/file`, `POST /` (multipart `file`, ≤ 5 MB), `PUT`/`PATCH /:submissionId`, `DELETE /:submissionId` (`204`)
- **Grades (`/api/grades`):** `GET /`, `GET /:gradeId`, `POST /` (`score <= maxScore`), `PUT`/`PATCH /:gradeId`, `DELETE /:gradeId` (`204`)

> Legacy SQLite & Phase 2 snapshots remain preserved in git history under tags `v1-sqlite` and `v2-mongodb`.
