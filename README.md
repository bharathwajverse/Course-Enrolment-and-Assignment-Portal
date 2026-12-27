# LG-4 — Course Enrolment and Assignment Portal

**Course:** Backend Development Fundamentals (Modules 1–10, CO1–CO5)  
**Faculty:** Mr Yugandhar Gurjalwar  
**Section:** 223 (S-016) — Learning Group 4 (`LG-4`)  
**Repository:** [bharathwajverse/Course-Enrolment-and-Assignment-Portal](https://github.com/bharathwajverse/Course-Enrolment-and-Assignment-Portal) (`v1-sqlite`, `v2-mongodb`)  
**Team Members:** Srijani Yerram, Srimurthi Ashish, Sure Abhiram, Syed Israr Hussain, Syalada Sai Manikanta Bharadwaj

A learning API where faculty publish courses and assignments, students enrol and submit files, and faculty grade submissions and export CSV gradebooks.

---

## Architecture & Phases

- **Phase 1 (`v1-sqlite`):** Node.js + Express 5 + SQLite (`sqlite` + `sqlite3`, 6 relational tables in `src/stores/schema.sql` with primary keys, foreign keys, constraints, parameterized queries, and JOINs), JWT authentication (`HS256` + `bcryptjs`), 3-role RBAC (`admin`, `faculty`, `student`), request/error file logging (`data/logs/requests.log`, `data/logs/errors.log`), async `fs/promises` per-assignment file uploads, and `pipeline` + `Transform` CSV gradebook streaming.
- **Phase 2 (`v2-mongodb`):** Mongoose schemas (`src/models/`) with schema validation, indexes, and `ref` + `.populate()` relationships (`src/stores/mongo.js`), MongoDB Atlas / local MongoDB support, case-insensitive course search (`title` or `facultyName`), filtering, sorting, and pagination via MongoDB aggregation, cursor-based CSV gradebook streaming, and full automated + Postman/Newman verification.

---

## Prerequisites

- **Node.js `>= 20.0.0`**
- **Phase 2:** MongoDB Atlas connection string (`MONGODB_URI`) or a local MongoDB instance.

---

## Setup Steps

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```
   - For **Phase 1 (SQLite):** set `DB_DRIVER=sqlite`
   - For **Phase 2 (MongoDB):** set `DB_DRIVER=mongodb` and `MONGODB_URI=<your-mongodb-uri>`
   - Set `JWT_SECRET` to a random secret of at least 32 bytes.

3. **Provision `faculty` or `admin` accounts:**
   Public registration (`POST /auth/register`) creates `student` accounts only. Provision privileged roles via CLI:
   ```powershell
   # Windows PowerShell
   $env:PORTAL_PASSWORD="StrongPassword123!"
   npm run provision -- faculty "Dr Rao" faculty@example.org
   ```
   ```bash
   # macOS / Linux
   PORTAL_PASSWORD="StrongPassword123!" npm run provision -- faculty "Dr Rao" faculty@example.org
   ```

4. **Start the server:**
   ```bash
   npm start
   ```
   Default URL: `http://localhost:3000`

5. **Run automated tests & coverage:**
   ```bash
   npm test
   npm run test:coverage
   ```
   *(If `.env` or `TEST_MONGODB_URI` has `MONGODB_URI`, MongoDB integration tests run against an isolated temporary database and clean up automatically; otherwise they skip cleanly.)*

6. **Run the Postman collection via Newman or Postman:**
   Start the server (`npm start`), provision a faculty account, and run with the provided environment file:
   ```bash
   npx newman run postman/LG4.postman_collection.json -e postman/LG4.postman_environment.json
   ```
   *(Or override variables inline with `--env-var baseUrl=http://localhost:3000 --env-var facultyEmail=faculty@example.org --env-var facultyPassword=StrongPassword123!`.)*
   If importing into **Postman Desktop** or **Postman for VS Code**, import both `postman/LG4.postman_collection.json` and `postman/LG4.postman_environment.json`, select the **`LG-4 Local`** environment, and ensure `samples/submission.txt` resolves in Postman's working directory (repo root, or `~/Postman/files` in Postman for VS Code).

---

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `3000` | HTTP server port |
| `DB_DRIVER` | No | `sqlite` | Database backend (`sqlite` or `mongodb`) |
| `DATA_DIR` | No | `data` | Directory for logs (`logs/`), uploads (`submissions/`), and SQLite file |
| `SQLITE_PATH` | No | `data/portal.sqlite` | SQLite database file path (or `:memory:`) |
| `MONGODB_URI` | Phase 2 | — | MongoDB Atlas or local MongoDB connection URI |
| `MONGODB_DB` | No | `lg4_course_portal` | MongoDB database name |
| `JWT_SECRET` | Yes | — | HMAC-SHA256 signing secret (minimum 32 bytes) |
| `PORTAL_PASSWORD` | Provisioning | — | Password used by `npm run provision` |

---

## Project Structure

```text
src/
  app.js                  Express app, security headers, rate limiting, logging, routing, error handler
  auth.js                 Registration, login, bcrypt hashing, JWT verify & role guard middleware
  config.js               Environment and database configuration
  http.js                 Uniform JSON envelope helpers, request/error file loggers, central error handler
  provision.js            CLI to provision admin/faculty/student accounts
  server.js               HTTP server entrypoint and graceful shutdown
  validation.js           Strict Zod schemas for payloads, params, uploads, and course query params
  controllers/
    access.js             Role and record-lineage ownership checks
    files.js              Async fs/promises per-assignment upload, replacement, download & deletion
    gradebook.js          Readable + Transform + Writable pipeline CSV gradebook stream
    resources.js          Generic CRUD & GET /courses query controller
  models/                 Mongoose schemas with validation, indexes, and refs (Phase 2)
    User.js, Course.js, Enrolment.js, Assignment.js, Submission.js, Grade.js, index.js
  routes/                 Modular Express routers per resource
    courses.js, enrolments.js, assignments.js, submissions.js, grades.js, resource.js
  stores/
    common.js             Shared repository invariants and transaction wrapper
    index.js              Store factory selecting sqlite or mongodb
    schema.sql            SQLite relational schema (6 tables + indexes)
    sqlite.js             SQLite repository with parameterized queries, JOINs, and row iterator
    mongo.js              Mongoose repository with populate(), aggregation search, and cursor stream
postman/
  LG4.postman_collection.json
  LG4.postman_environment.json
samples/
  submission.txt
  sample-gradebook.csv
tests/
  auth-validation.test.js
  stores.test.js
  http.test.js
  mongo.test.js
  streams-config.test.js
```

---

## Member Resource Ownership

| Member | Owned Resource(s) & Responsibilities |
| --- | --- |
| **Srijani Yerram** | `courses` — Course CRUD, faculty ownership, capacity rules, `GET /courses` search/filter/sort/pagination |
| **Srimurthi Ashish** | `enrolments` — Enrolment CRUD, seat-limit enforcement, withdrawal/reactivation, JOINed / populated course & student metadata |
| **Sure Abhiram** | `assignments` — Assignment CRUD, course lineage checks, deadline & max-score invariants |
| **Syed Israr Hussain** | `submissions` — Multipart file uploads (`multer` + `fs/promises`) into per-assignment folders, late-upload rejection, protected file streaming download |
| **Syalada Sai Manikanta Bharadwaj** | `grades`, Auth & Gradebook Stream — Authentication (`/auth/register`, `/auth/login`), JWT/RBAC middleware, `grades` CRUD, `GET /courses/:id/gradebook.csv` (`pipeline` + `Transform`) |

---

## API Endpoints

All endpoints (except `/auth/*`) require `Authorization: Bearer <token>`. Responses use a uniform JSON envelope:
`{ "success": true|false, "data": ..., "error": null|"..." }` (plus `"pagination"` on `GET /courses`).

| Method | Endpoint | Allowed Roles | Description | Owner |
| --- | --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Register a `student` account (bcrypt hash, rejects role escalation) | Syalada Sai Manikanta Bharadwaj |
| `POST` | `/auth/login` | Public | Authenticate and issue 1-hour JWT (`HS256`) | Syalada Sai Manikanta Bharadwaj |
| `GET` | `/courses` | `admin`, `faculty`, `student` | Query courses (`search`, `department`, `credits`, `seatsLeft`, `sort`, `order`, `page`, `limit`) | Srijani Yerram |
| `POST` | `/courses` | `admin`, `faculty` | Create a course | Srijani Yerram |
| `GET` | `/courses/:id` | `admin`, `faculty`, `student` | Get course details with `facultyName`, `enrolmentCount`, `seatsLeft` | Srijani Yerram |
| `PATCH` | `/courses/:id` | `admin`, owning `faculty` | Update course details (capacity cannot drop below active enrolments) | Srijani Yerram |
| `DELETE` | `/courses/:id` | `admin`, owning `faculty` | Delete course (blocked if dependent enrolments/assignments exist) | Srijani Yerram |
| `GET` | `/courses/:id/gradebook.csv` | `admin`, owning `faculty` | Stream course grades to CSV via `Readable` -> `Transform` -> file -> response | Syalada Sai Manikanta Bharadwaj |
| `GET` | `/enrolments` | `admin`, `faculty`, `student` | List enrolments scoped by role (with `courseTitle` & `studentName`) | Srimurthi Ashish |
| `POST` | `/enrolments` | `admin`, `student` | Enrol in a course (atomic seat-capacity check) | Srimurthi Ashish |
| `GET` | `/enrolments/:id` | `admin`, course `faculty`, owning `student` | Get a single enrolment | Srimurthi Ashish |
| `PATCH` | `/enrolments/:id` | `admin`, owning `student` | Update status (`active` / `withdrawn`) with seat check on reactivation | Srimurthi Ashish |
| `DELETE` | `/enrolments/:id` | `admin`, owning `student` | Delete enrolment (if no dependent records) | Srimurthi Ashish |
| `GET` | `/assignments` | `admin`, `faculty`, enrolled `student` | List accessible assignments | Sure Abhiram |
| `POST` | `/assignments` | `admin`, owning `faculty` | Create assignment for a course | Sure Abhiram |
| `GET` | `/assignments/:id` | `admin`, course `faculty`, enrolled `student` | Get assignment details | Sure Abhiram |
| `PATCH` | `/assignments/:id` | `admin`, owning `faculty` | Update assignment (prevents lowering `maxScore` below existing grades) | Sure Abhiram |
| `DELETE` | `/assignments/:id` | `admin`, owning `faculty` | Delete assignment (blocked if submissions exist) | Sure Abhiram |
| `GET` | `/submissions` | `admin`, course `faculty`, owning `student` | List submissions scoped by role | Syed Israr Hussain |
| `POST` | `/submissions` | `admin`, enrolled `student` | Upload submission file (`multipart/form-data`, rejects late uploads with `409`) | Syed Israr Hussain |
| `GET` | `/submissions/:id` | `admin`, course `faculty`, owning `student` | Get submission metadata | Syed Israr Hussain |
| `GET` | `/submissions/:id/file` | `admin`, course `faculty`, owning `student` | Stream submission file download from disk | Syed Israr Hussain |
| `PATCH` | `/submissions/:id` | `admin`, owning `student` | Replace ungraded submission file before deadline | Syed Israr Hussain |
| `DELETE` | `/submissions/:id` | `admin`, owning `student` | Delete ungraded submission and remove file from disk | Syed Israr Hussain |
| `GET` | `/grades` | `admin`, course `faculty`, owning `student` | List grades scoped by role | Syalada Sai Manikanta Bharadwaj |
| `POST` | `/grades` | `admin`, owning `faculty` | Grade a submission (`score <= assignment.maxScore`) | Syalada Sai Manikanta Bharadwaj |
| `GET` | `/grades/:id` | `admin`, course `faculty`, owning `student` | Get a grade | Syalada Sai Manikanta Bharadwaj |
| `PATCH` | `/grades/:id` | `admin`, owning `faculty` | Update score/feedback | Syalada Sai Manikanta Bharadwaj |
| `DELETE` | `/grades/:id` | `admin`, owning `faculty` | Delete a grade | Syalada Sai Manikanta Bharadwaj |

---

## Sample Files, Schema ERD & Documentation

- Sample submission upload file: [`samples/submission.txt`](samples/submission.txt)
- Sample gradebook CSV output: [`samples/sample-gradebook.csv`](samples/sample-gradebook.csv)
- Postman collection (covering success and failure cases across all endpoints): [`postman/LG4.postman_collection.json`](postman/LG4.postman_collection.json)
- Postman environment (`baseUrl`, `facultyEmail`, `facultyPassword`): [`postman/LG4.postman_environment.json`](postman/LG4.postman_environment.json)
- Project planner, verification record, report & demo deck: [`docs/LG4-project-planner.md`](docs/LG4-project-planner.md), [`docs/LG4-verification.md`](docs/LG4-verification.md), [`docs/LG4-project-report.pdf`](docs/LG4-project-report.pdf), [`docs/LG4-demo.pptx`](docs/LG4-demo.pptx)

```mermaid
erDiagram
    USERS ||--o{ COURSES : teaches
    USERS ||--o{ ENROLMENTS : holds
    COURSES ||--o{ ENROLMENTS : accepts
    COURSES ||--o{ ASSIGNMENTS : publishes
    ASSIGNMENTS ||--o{ SUBMISSIONS : receives
    USERS ||--o{ SUBMISSIONS : submits
    SUBMISSIONS ||--o| GRADES : earns
```

## Eight-Week Milestones

| Week | Milestone | Evidence |
| --- | --- | --- |
| 1 | Kick-off | Roster, resource ownership, repo setup, 6-table ERD/schema |
| 3 | Review 1: SQLite API | CRUD across all 5 resources, JOINs, validation, status codes |
| 5 | Review 2: Secure Phase 1 (`v1-sqlite`) | Register/login, JWT, 3-role RBAC, file logs, disk uploads, CSV gradebook stream |
| 7 | Review 3: MongoDB Port | Mongoose schemas with refs/populate, `GET /courses` search/filter/sort/pagination |
| 8 | Final Submission (`v2-mongodb`) | Postman/Newman verification, README, demo, individual viva & member Git history |
