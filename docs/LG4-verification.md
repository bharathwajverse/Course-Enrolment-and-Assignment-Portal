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

## Future entries

| Date and revision | Requirement and source | Owner | Command or artifact | Expected | Observed | Status and next action |
| --- | --- | --- | --- | --- | --- | --- |
