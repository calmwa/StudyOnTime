# Showcase workflow validation — November 16, 2026

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

This runbook applies to the active `canvas-coursepilot` working checkout, not the
older nested `studyontime/StudyOnTime` public checkout. No commit, push, hosted
configuration change, deployment or production release follows from these checks.

## Milestone 1 — Canvas partial-sync continuity

**Failure:** the SQLite fallback fetched assignments before saving the course and
included course metadata in the assignment transaction. A denied gradebook could
therefore hide a valid newly discovered course and return a total-failure 502.
The MySQL path already preserved the course independently.

**Changed:** `lib/canvas.ts` persists validated course metadata first, resolves its
owned canonical ID, and returns `savedCoursesCount`. The existing sync route can
then return partial-success 207. Category/assignment writes remain transactional;
failed snapshots preserve existing assignment data and do not advance the
successful-sync timestamp. Valid course metadata may update independently.

**Regression:** `tests/integration/canvas-partial-course.test.ts` covers initial
denial, owned dashboard visibility, account isolation, immediate successful retry,
stable course identity, retained grades and the unchanged success timestamp after
a later failure. Existing resilience, selection, grade and file-link cases also
run. `tests/integration/canvas-resilience.test.ts` now distinguishes valid course
metadata from a failed gradebook snapshot.

### Expanded Canvas/database milestone — selected courses omitted upstream

Both import adapters previously treated a selected course omitted from the Canvas
course listing as a successful zero-course import. The shared selection helper in
`lib/canvas.ts` now reports the omission as an actionable error without deleting
stored work or marking the run fully successful. Available courses can still
sync; the existing route returns 207 for partial results or 502 when none save.

`tests/integration/canvas-selected-course.test.ts` runs against SQLite or the
disposable MySQL harness. It checks published grades, exact deadlines/instructions,
partial status, retained scores/simulations/local completion, owner isolation and
retry. `tests/browser/canvas-partial-sync.spec.ts` also verifies that a successful
dashboard retry reloads data and clears the prior error. The gradebook browser
case explicitly opens its collapsed simulator before checking slider behavior.

With Node 22.23.2 active, the repeatable MySQL command is:

```sh
npm run check:canvas:mysql
```

This invokes `scripts/check-study-mysql.cjs --canvas`. It creates a temporary MySQL
8.4 container bound to a random loopback port, applies/reapplies/checks the copied
migration history, then runs the Canvas isolation/recovery and selected-course
suites. It accepts no database URL and reads no account environment file. The
missing-column reproduction runs only in that disposable database; cleanup removes
the container and its volumes. The default `check:study:mysql` mode retains its
existing study suites and synthetic restore drill.

## Milestone 2 — Study Buddy PDF citations

**Failure:** dashboard research class citations linked to the document text-export
route. A `#page` fragment on plain text neither opens the original PDF nor checks
the cited source version. The quiz browser case also stopped at an outdated
heading assertion before exercising fallback behavior.

**Changed:** `components/StudyBuddyPanel.tsx` uses the existing authorized PDF
source endpoint with document ID, content hash, physical page and page fragment.
`tests/browser/dashboard.spec.ts` expects the current heading.

**Regression:** `tests/browser/study-panel-source.spec.ts` uploads an actual
fictional two-page PDF, controls only the answer, checks the rendered citation,
fetches actual PDF bytes, and verifies stale-version and missing-page rejection.
The complete offline quiz case and assignment workspace citation viewer also run.

### Expanded milestone 2 — document and tutoring reliability

- `components/StudyWorkspace.tsx` preserves eligible unsaved source choices when
  refreshing metadata after an upload. Explicit reload still restores saved scope.
  A real-upload browser regression verifies both selections and saved-scope resume.
- `app/api/rag/ingest-file/route.ts` publishes document metadata and extracted
  chunks within one database transaction in both adapters. Failed chunk insertion
  no longer exposes a partial new source or renames a previously usable source.
  The database transaction does not roll back an already written storage object;
  cross-store orphan cleanup is a separate limitation, not an atomicity claim.
- `lib/document-extract.ts` exposes safe typed extraction errors. Unsupported
  formats return 415 and malformed/unreadable files return 422 through the upload
  route, rather than an indistinguishable ingestion 500. Size and extraction
  limits remain bounded; this does not add OCR or PPTX support.
- `lib/study-answer.ts` asks for bounded declared calculations and checks them
  with the existing exact rational verifier, including class-only answers outside
  the web-research path. `app/api/study/workspace/route.ts` retains those validated
  calculations for the existing arithmetic disclosure. The historic division
  `2.5 / 0.000008` is checked as `312500`; `312500000` is rejected. Formula choice,
  physical units, omitted calculations and overall teaching are not certified.

New dual-database tests are `tests/integration/study-upload.test.ts` and
`tests/integration/study-answer-reliability.test.ts`. They are included in the
existing disposable `npm run check:study:mysql` launcher. The first uses a failing
chunk-insert trigger only in isolated fixtures; the second verifies arithmetic
rejection without saving an answer, retained current-source follow-up context,
absence of prior generated teaching from source inputs, and preserved conversation
and usage outcomes during provider failure. No provider calls leave the fixtures.

Final November 16 counts and retained failures are in the check log. Browser
answers are controlled; these checks are not a live educational-quality approval.

## Milestone 3 — Shared Study Buddy / Knowledge Mirror journey

**Gap:** separate component tests and worker checks did not provide a single
repeatable test that shared the same synced course, assignment, source version,
tutor citations, concept evidence and final planner task.

**Added:** `tests/integration/showcase-workflow.test.ts` exercises real route
handlers and local storage/database records in one isolated scenario:

1. Sync one fictional Canvas course and assignment through the authenticated API.
2. Upload a two-page original PDF and resolve the assignment's current sources.
3. Ask and follow up, reload the saved conversation, and fetch its cited page.
4. Queue extraction and explicitly invoke the stored worker entry point.
5. Read the graph and every evidence citation; reject another account's access.
6. Request a concept handoff without overwriting an intentionally empty source
   selection or automatically sending a question.
7. Preview a checklist plan with zero task writes, confirm it, replay confirmation
   and verify exactly one task under the same assignment/course.
8. Withdraw the source and confirm graph, handoff, citation and old-answer access
   respect that withdrawal. No generation occurs during graph/planner reads.

Canvas and model responses are controlled. This test explicitly invokes the
worker; it does not pretend to test event transport. The existing
`scripts/check-knowledge-worker.ts` separately executes a real local Inngest chain
with controlled Canvas/model responses, finite replay/recovery behavior and
source/consent fences.

## Reproduction boundaries

### November 17 extension — visible strengths and review needs

The graph previously had no course-level projection of its separate reviewed
practice history. The graph GET now adds a provisional profile from current
source-backed practice and explicit self-reports. Students can inspect reasons,
item counts/dates and original PDF pages, then use the existing assignment
handoff. Sparse evidence and skipped answers remain visible. Activity alone never
labels a student strong or weak. The transparent three-distinct-item rule is a
local product policy, not a validated mastery threshold.

The affected implementation is `lib/knowledge-mirror-profile.ts`,
`lib/knowledge-mirror-practice.ts`, `app/api/knowledge-mirror/graph/route.ts`,
`components/KnowledgeProfilePanel.tsx` and `components/KnowledgeMirror.tsx`.
Unit, dual-database integration and browser regressions are documented in the
[profile contract](../../features/knowledge-mirror/KNOWLEDGE_MIRROR_PROFILE.md). The MySQL helper now includes
the profile integration case. Prepare sufficient reviewed questions for a real
demo; repeated answers to the same item cannot create a practice strength.

### Local commands

Use Node 22.23.2 (`.nvmrc`). These two integration cases create temporary SQLite
fixtures and set controlled providers; they do not load account environment files:

```sh
env -i HOME="$HOME" PATH="$PATH" NODE_ENV=test \
  node --import tsx --test \
  tests/integration/canvas-partial-course.test.ts \
  tests/integration/showcase-workflow.test.ts
```

For the local Inngest diagnostic, supply the absolute path of an already installed
CLI. The diagnostic strips inherited service credentials and installs controlled
responses; do not replace its fixtures with a working account:

```sh
env -i HOME="$HOME" PATH="$PATH" \
  STUDY_INNGEST_CLI=/absolute/path/to/installed/inngest \
  node --import tsx scripts/check-knowledge-worker.ts
```

The November 16 browser checks ran in a temporary source copy with independent
dependencies, no copied `.env` files, local SQLite/storage, disabled hosted
authentication and an offline model. The browser harness's generated answers and
graph fixtures are labelled controlled. Do not point browser tests at a hosted
account to simulate the same result. Passing the source test does not mean the
browser's PDF reader will interpret every diagram or equation.

## Still required for the final demonstration

- Identify the exact reviewed source revision and demonstration target. The public
  repository remains older; this work does not synchronize it automatically.
- Prepare public-safe materials and a fixed question/follow-up on the chosen
  target. Have a person review the answer, citations and demonstrated concepts.
- Run a real authorized Canvas comparison and hosted sign-in/private-source/worker
  check if using staging. Existing scope-access failures are not repaired by local
  test success.
- Preload document processing and extraction; keep a labelled saved-answer/local
  fallback. Treat AI-proposed relationships as unreviewed and practice as
  provisional. This does not close the independent two-course tutoring evaluation
  or production release gates.

Final counts, failures retained and release state are recorded in the November 16
milestone entries of [the check log](STUDY-BUDDY-LOCAL-CHECKS.md).
