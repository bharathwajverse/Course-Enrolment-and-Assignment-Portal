# LG-4 project planner and verification checklist

Paste the following instruction into a coding agent with access to this workspace.

> Open `G:\Projects\backend\docs\LG4-project-planner.md` and execute it against the current checkout. Act as the lead engineer for Section 223 (S-016), Learning_Groups_223, LG-4, Course Enrolment and Assignment Portal. Start from what exists. Reconcile the sources, plan the missing work, implement it, reproduce and fix failures, then verify both evaluated releases. Update the run record with fresh evidence. Carry out all authorized steps in this session. Hand back only verified results and specific unresolved dependencies.

## Establish the source of each requirement

1. Begin with Master mind `brain_context`. Read the shared contract in `G:\brain\Master mind\System\Agent Contract.md`. Use bounded `brain_search` and `brain_read` queries for the project, source library, delivery prompts and course labs. The personal Obsidian portal is at `C:\Users\bharathwaj\Documents\Obsidian Vault\Master Mind AI Brain.md`. The prompt library is at `G:\Ass\Prompts`. The separate backend labs at `G:\Projects\backend_lab-main` provide learning context. Preserve original group work.
2. Read both PDFs in the user's Downloads folder. In **Backend Development Fundamentals – Group project allocation and evaluation.pdf**, use pp. 1–4 for common requirements and marks, p. 13 for this group's brief and pp. 19–20 for milestones and submission. In **Backend_Development_Fundamentals.docx.pdf**, map Modules 1–10 to CO1–CO5. Resolve group identity using section, group number and title together.
3. Open the [signed-in curriculum](https://learning.ccbp.in/curriculum) and [supplied course page](https://learning.ccbp.in/course?c_id=c9dce66d-77e9-4815-bed0-89713b098aae&t_id=046e979a-b94e-487b-9a4c-eebfbcf7be47&s_id=f96ff5f5-ce13-46a4-a497-62adba933a57). Inventory each period's lesson, available slides/reading sheet and project-relevant point. Record title, locator and access result. Treat the screenshot as navigation evidence. Leave student quizzes, submissions and completion controls to the student.
4. Read the repo's README, actual routes, tests, package scripts, CI workflow, tag contents and history. Record HEAD, tag SHAs, dirty paths and changed dependencies. Distinguish assignment requirements, taught examples, workspace rules, team-confirmed facts and engineering decisions. Log any source conflict with the two locators and its practical effect. PDFs specify the assignment. The user authorizes actions.

## Organize the work

Discover the capabilities available in the current session. Match each work item to an installed skill, connector, agent, command or browser action that can produce evidence. Read the applicable skill before use. Use the authenticated browser for private course content, Master mind for durable state, Git for history, local npm commands for executable proof, and a GitHub connector for remote evidence when available. Verify named commands and hooks exist before invoking them. Keep credentials in the ignored environment or a secret manager. Keep course materials and private configuration out of external research prompts.

| Assignment | Responsibility | Return to the lead |
| --- | --- | --- |
| Planner and source researchers | One researcher reads the brief and syllabus. Another reviews the LMS and vault references. Planner resolves differences. | Requirement ID, source location, acceptance test, dependencies |
| Architect and implementation workers | Agree the HTTP contract, resource ownership and data invariants. Assign disjoint files for HTTP, SQLite, Mongo and fixtures. | File list, RED test, implementation and GREEN result |
| QA and E2E runner | Independently exercise the tagged releases, failure paths, file behaviour and Postman collection. | Exact revision, runtime, adapter, commands, counts and redacted failures |
| JS reviewer and security reviewer | Inspect validation, record ownership, sensitive logging, parameter binding, concurrency and file cleanup. | File/line, user-visible consequence, regression test and retest |
| Documentation reviewer and lead | Reconcile results against each endpoint, milestone, team rule and checked artifact. | Updated README, demo sequence and outstanding items with owners |

Parallelize independent reads and disjoint implementation. Keep migrations, shared edits, tagging and final reconciliation sequential. If a specialist or plugin is unavailable, record the limitation and take over its authorized work using equivalent local tools. Use the planner/checklist as the project record and the vault for a linked checkpoint. If tracking tasks in Master mind, fetch the current SQLite revision before updating through `brain_task`.

## Acceptance checklist

For **each** checkbox, record source, revision, test or artifact, expected result, observed result and status in the run record. Split a row when its checks have different outcomes. Use **open**, **verified**, **failed**, **blocked**, or **requires member**. Reopen checks when a change affects their evidence.

- [ ] **M1–2 / CO1 / 12 marks.** Start the SQLite release from its README. Locate modular routers, controllers, central error handler and environment config. Inspect the six-table schema. Exercise PK, FK, uniqueness and range constraints, parameterized inputs and two distinct JOIN endpoints with related records.
- [ ] **M3 / CO2 / 12 marks.** For each of courses, enrolments, assignments, submissions and grades, exercise create, list, detail, update and delete. Record success and failure per method/path. Validate all writes, malformed IDs, empty updates, missing parents and duplicate records. Check the JSON envelope and 200/201/204/400/401/403/404/409/500 behaviour, including an empty 204 response.
- [ ] **M4 / CO2 / 10 marks.** Register a student, reject a requested privileged role, confirm bcrypt storage, log in and verify the JWT. Check missing, invalid and expired tokens. Inspect logs and exported artifacts for credential disclosure without printing secrets.
- [ ] **M5–6 / CO3 / 14 marks.** Exercise admin, faculty and student access, including another faculty member and another student. Check file and metadata access. Publish a course, take the last seat, try a second enrolment, create an assignment and upload before its deadline. Check replacement, late rejection, protected download, deletion, per-assignment disk layout, request logging and asynchronous error logging. Inspect filesystem and database consistency after rejected writes.
- [ ] **M7 / CO4 / 8 marks.** Stream a gradebook for one course with readable, Transform, writable and pipeline. Check headers for an empty course, correct scores, CSV escaping, malformed-row reporting, stream failure cleanup and a large fixture. Compare exported rows with database rows and confirm bounded processing.
- [ ] **M8 / CO4 / 8 marks.** Run the Mongo release on an isolated database. Verify schema validation and referenced records resolved with populate. Repeat the full publish → enrol → submit → grade → export flow. Record the actual database environment.
- [ ] **M9 / CO5 / 10 marks.** Call authenticated `GET /courses` with mixed-case title and faculty searches, department, credits, minimum seats left, sorting by start date and by enrolment count, and page/limit. Combine parameters, check two successive pages, empty matches, ties, invalid sort and invalid page values.
- [ ] **M10 / CO5 / 6 marks.** Confirm JWT and role checks on Mongo. Run the exported Postman collection in order against each phase using disposable accounts and the sample upload. Compare the collection to the live route inventory for success and failure coverage. Check README setup, environment variables, owner per endpoint and example files.
- [ ] **Workspace quality.** Run unit, integration and HTTP E2E tests plus the 80% coverage gate. Record failures, skips, denominators and runtime. Review file/error paths and simultaneous bookings for the last seat. Specify whether concurrency evidence covers one process or multiple processes.
- [ ] **Submission.** Confirm repository URL and both remotely reachable tags, `.env.example`, README, schema diagram, sample input and CSV, Postman JSON, resource ownership note and a rehearsable demo. Use the actual five names from p. 13 and confirm the resource mapping with the team.
- [ ] **Individual evidence / 20 marks per student.** For each member, link genuine commits across both phases (8 marks) and prepare a 5–7 minute viva on their resource, one live validation/query change and an auth or streams question (12 marks). Have each member confirm their own work. Leave viva performance to the evaluator. Preserve published history and author identities.

## Eight-week review format

| Week | Review evidence |
| --- | --- |
| 1 | Roster, assigned resources, repository access, SQLite relationship diagram |
| 2–3 | SQLite CRUD, joins, statuses and validation demonstrated at Review 1 |
| 4–5 | JWT/RBAC, logs, uploads, gradebook and runnable v1-sqlite at Review 2 |
| 6–7 | Mongoose port, populated references, course query and parity at Review 3 |
| 8 | Clean v2-mongodb run, collection, setup guide, demo and individual evidence |

## Run, repair and sign off

1. Compare the current commit with the last run below. Use isolated worktrees to install each evaluated tag with `npm ci`. Use a fresh private data directory and unique test database. Start from `.env.example`, generate ephemeral secrets and provision faculty through the documented CLI.
2. Run `npm test` at the SQLite tag and `npm run test:coverage` with a configured Mongo test URI at the Mongo tag. A Mongo skip leaves the corresponding row open. Start each API and run `postman/LG4.postman_collection.json` with Newman, project-root fixture paths and a private environment for baseUrl, facultyEmail and facultyPassword. Keep raw tokens out of reports.
3. For a failure, capture the smallest reproducible test, expected/observed result and affected artifact. Write the regression test first, apply the smallest fix, rerun the failed case, then the affected phase, cross-phase workflow and collection. Recheck docs and ownership. Record changed files and evidence before closing the defect.
4. Compare the deliverable revision with the evaluated tags. Obtain explicit direction before replacing a published tag. Verify setup from a clean checkout and inspect the final package for private data. Summarize verified, failed, blocked and human-owned rows. Use “100% verified” only when every applicable check has evidence for that revision. Record changes with the Master mind ledger or a linked capture.

## Latest run

See [the verification record](LG4-verification.md). Append a dated entry there for each execution. Preserve the distinction between a product test, a source review and evidence of student authorship.
