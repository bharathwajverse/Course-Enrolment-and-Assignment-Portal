# LG-4 verification record

## Baseline · 25 December 2026, local date

Repository [Course Enrolment and Assignment Portal](https://github.com/bharathwajverse/Course-Enrolment-and-Assignment-Portal). The following results concern the application at the stated revisions. The [planner](LG4-project-planner.md) can be rerun after any change.

| Status | Check | Observation |
| --- | --- | --- |
| Verified | Remote phase refs | `git ls-remote --tags origin v1-sqlite v2-mongodb` returned `691755d` and `b90faac`. Both matched local refs. |
| Verified | Phase 1 clean install and test | Detached SQLite tag, Node 20.20.2, npm 10.8.2. `npm ci` succeeded. `npm test` passed 12/12, zero skips. |
| Verified | Phase 2 integration and coverage | At the Mongo tag, `npm run test:coverage` ran both database adapters, including live Mongo schema, repository and HTTP cases. 20/20 passed, zero skips. c8 reported 97.12% lines and 86.30% branches for the files in its report. |
| Verified | SQLite Postman collection on current checkout | Disposable database and faculty account. Newman ran 65 requests and 131 assertions with zero failures. Relative multipart fixture loaded from the project. |
| Verified by inspection | Documentation and fixtures | README lists the five members, 29 method/path entries, roles, owners, setup and environment configuration. The collection and both sample files are present. `.env` is Git-ignored. |
| Verified by inspection | Source review | Read both supplied PDFs, inventoried session titles and inspected the reading sheets across all ten LMS topics. The allocation PDF supplies the roster. The local materials checked contained no separate slide deck. Video recordings were not individually reviewed. |
| Verified | Tagged releases and Postman | Both detached phase tags installed with `npm ci`. Newman passed 65 requests and 131 assertions against each tagged implementation. Mongo used a uniquely named temporary database. The collection covers 29 distinct method/path pairs, each with a successful and a failure status assertion. |
| Verified | Expiry and large CSV transform | A signed token with a past expiry returned 401 before account lookup. A generated stream of 100,000 grades produced 100,001 CSV lines including the header. This volume check exercised the transform directly. |
| Open | Concurrency scope | The Mongo store serializes writes with an in-process queue. The observed results cover one application process. Shared capacity across separate server processes needs a separate test and database-level coordination before making a multi-instance claim. |
| Requires member | Individual 20-mark component | Reachable Git history shows one author name, Bharatwajverse. README assigns five resource owners. Each member must confirm ownership and supply their genuine contributions across both phases and perform their viva. |

## Data model for the week-one review

### Periods and project evidence

| Module | Periods and reading topics | Where to demonstrate the learning |
| --- | --- | --- |
| 1 | Backend introduction, Cloud IDE walkthrough, Express introduction and Cloud IDE exercise | Start the HTTP server and trace a request from the app to a resource router. |
| 2 | Express Parts 2 and 3, database access and SQLite methods | Open the SQLite schema, then inspect the joined enrolment and course results. |
| 3 | REST APIs and Debugging Common Errors Parts 1 and 2 | Compare status and response bodies for a valid create, a bad update and a missing row. |
| 4 | Authentication Parts 1 and 2, password hashing and JWTs | Register, log in and send a bearer token to a protected route. |
| 5 | Authentication Part 3, middleware and logging | Show the role guard and a rejected operation in the error log. |
| 6 | File Systems Parts 1 and 2, file operations and asynchronous methods | Upload a file and locate it under its assignment. Try a late upload. |
| 7 | Streams, duplex and Transform streams, pipe and pipeline | Trace a grade row through the CSV transform and download the export. |
| 8 | Connecting MongoDB, MVC and Mongoose models, CRUD Part 1 | Show the Mongo connection, a validated schema and a populated reference. |
| 9 | CRUD Part 2, filtering, sorting and pagination | Search by faculty, filter by department and available seats, then change sort order and page. |
| 10 | Protected routes with JWT and role-based authorization | Repeat an allowed faculty operation and a rejected student operation on Mongo. |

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

The SQLite schema enforces one enrolment per student/course, one submission per student/assignment and at most one grade per submission. The upload bytes live on disk. The submission row records the file key and its assignment.

## Demo sequence

1. Show the two tags and six-table schema. Start the desired release using the README and provision a faculty account.
2. Run collection folders 1 and 2 in order. Show the faculty login, course creation, student enrolment, assignment deadline, multipart submission and grade. Compare an authorized operation with its rejected counterpart.
3. Run folder 3. Show the combined course query, downloaded submission and CSV gradebook. Compare the CSV score and maximum to the grade and assignment.
4. Run folder 4 to remove dependent demo records. Show a rejected request, its status and the corresponding redacted error log entry.
5. For the individual viva, each member traces their assigned route from validation to persistence and its tests, makes one small change on a disposable branch, and explains an authentication or stream decision.

## Individual member evidence and viva matrix (20 marks per member)

Evaluation splits individual marks into **12 marks for viva on own module** (5–7 minutes: explain resource code, live validation/query change, auth or stream question) and **8 marks for genuine Git contribution evidence** across both phases. Preserving actual Git history (`git shortlog -sn --all`: `Bharatwajverse`, `Codex`):

| Member | Assigned Resource (End-to-End) | 5–7 Min Viva Scope | Sample Live Validation / Query Change | Auth or Stream Explanation | Genuine Git History Status (8 Marks) |
| --- | --- | --- | --- | --- | --- |
| **Srijani Yerram** | `courses` | [src/routes/courses.js](../src/routes/courses.js), [src/controllers/resources.js](../src/controllers/resources.js), `course` & `courseQuery` in [src/validation.js](../src/validation.js), `queryCourses` in `sqlite.js` & `mongo.js` | Add `minCredits`/`maxCredits` filter or enforce `capacity <= 500` in `course` schema | How `allow('admin', 'faculty')` + `canAccess` enforce course ownership on `PATCH`/`DELETE` | `requires member` — 0 commits authored under member's Git account yet |
| **Srimurthi Ashish** | `enrolments` | [src/routes/enrolments.js](../src/routes/enrolments.js), `withOwner` & `canAccess`, seat-capacity invariants in [src/stores/common.js](../src/stores/common.js), JOIN / `populate` metadata | Block withdrawal (`status: 'withdrawn'`) if a submission already exists for the student | How `authenticate` attaches `req.user` and prevents one student reading/updating another's enrolment | `requires member` — 0 commits authored under member's Git account yet |
| **Sure Abhiram** | `assignments` | [src/routes/assignments.js](../src/routes/assignments.js), `assignment` Zod schema, `hasScoreAbove` invariant in `common.js`, course lineage check | Reject creating an assignment with `dueAt` in the past inside `assignment` validation | How `canAccess` restricts `GET /assignments` to course faculty, admin, and actively enrolled students | `requires member` — 0 commits authored under member's Git account yet |
| **Syed Israr Hussain** | `submissions` | [src/routes/submissions.js](../src/routes/submissions.js), `multer` limits, [src/controllers/files.js](../src/controllers/files.js) (`data/submissions/<assignmentId>/<fileKey>`), deadline & cleanup logic | Restrict uploaded filenames to `.txt`/`.pdf` or adjust `fileSize` limit in `submissions.js` | How `download` uses `fs.open` + `createReadStream()` + `pipeline`, and how `save` cleans up files on error | `requires member` — 0 commits authored under member's Git account yet |
| **Syalada Sai Manikanta Bharadwaj** | `grades`, Auth & Gradebook Stream | [src/auth.js](../src/auth.js), [src/routes/grades.js](../src/routes/grades.js), [src/controllers/gradebook.js](../src/controllers/gradebook.js) (`csvTransform`, `csvCell`, `pipeline`) | Add a percentage or pass/fail column to `csvTransform` and update CSV header | How `bcryptjs` + HS256 JWT (`1h` expiry) work, and why `pipeline` + object-mode `Transform` bounds memory | Commits authored by `Bharatwajverse` across `main`; confirm identity mapping & ensure phase tags reflect genuine authorship |

## Verification entries

| Date and revision | Requirement and source | Owner | Command or artifact | Expected | Observed | Status and next action |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-25 (`v1-sqlite` @ `691755d`, detached worktree) | Phase 1 clean install, unit/HTTP/SQLite tests & Postman (`LG4-project-planner.md`) | Syalada Sai Manikanta Bharadwaj / QA | `npm ci`, `npm test`, `node src/provision.js`, `node src/server.js`, `newman run postman/LG4.postman_collection.json` (Node `v20.20.2`, npm `10.8.2`, SQLite) | `npm ci` succeeds; `12/12` tests pass; Newman `65/65` requests & `131/131` assertions pass | `12/12` tests passed (`0` failed, `0` skipped); Newman `65` requests, `131` assertions, `0` failures in `6.5s` | **Verified** — `v1-sqlite` tag preserved untouched |
| 2026-12-25 (`main` after `dc4d5f8`, Node `v20.20.2`) | M1–M10 regression tests (expired JWT, malformed JSON/UUID, empty PATCH, missing parent, log redaction, rejected-upload disk cleanup, 10,000-row CSV transform & temp cleanup) + coverage (`src/**`) | All 5 owners / QA | `npm run test:coverage` (SQLite `:memory:` + isolated MongoDB Atlas DB `lg4_t_*`) | All tests pass with `>= 80%` line coverage and zero skips | `22/22` tests passed (`0` failed, `0` skipped) in `39.2s`; `c8`: `97.12%` stmts/lines, `87.26%` branches, `97.05%` funcs (`gradebook.js` 100%, `models/` 100%, `routes/` 100%) | **Verified** — push regression tests & updated docs to `main` |
| 2026-12-25 (`main` after `dc4d5f8`, MongoDB Atlas) | Phase 2 Postman E2E parity against isolated MongoDB Atlas DB (`lg4_nm_*`, dropped after run) | QA | `newman run postman/LG4.postman_collection.json` against `openMongo` (`MongoDB Atlas`) | `65/65` requests & `131/131` assertions pass | `65` requests, `131` assertions, `0` failures in `29.4s` | **Verified** — isolated test DB dropped cleanly |
| 2026-12-25 (`dc4d5f8`) | GitHub CI & Deployment check (`LG4-project-planner.md` Deployment) | Lead / Deployment | GitHub Actions (`runs/51813585724`, `runs/51813614877`); local check for `vercel.json` & `vercel` CLI | CI green on Node 20 & 22; check Vercel deployability without redesign | GitHub Actions `test (20)` & `test (22)` **completed success** on `main` & `v2-mongodb`. Vercel: no `vercel.json` or `api/` handler, no `vercel` CLI installed, app uses local disk storage (`data/`) and `app.listen` | **Verified (GitHub) / Blocked (Vercel)** — keep local diskless redesign out of scope; push final `main` commit without force-moving published tags |
| 2026-12-25 (`main`) | Concurrency & multi-instance scope + Individual 20-mark member requirement | All 5 members | `src/stores/common.js`, `src/stores/mongo.js`, `git shortlog -sn --all` | Explicit single-process scope note; 5 distinct member Git histories & vivas | `serial` queue serializes concurrent writes within **one Node process** (no multi-process DB lock claimed). Git shows `Bharatwajverse` (7) & `Codex` (1); 4 teammates have 0 commits yet | **Open (multi-process concurrency) / Requires member** (4 teammates' Git commits + 5 vivas) |
