# Production Canvas sync repair

## Outcome

The six courses named in the incident report were successfully synced to the
production database with the corrected importer: **6 synced, 0 errors, 23.1
seconds**. An authenticated dashboard API read then returned HTTP 200, seven
courses (including the existing course), and 163 assignments. Every returned
course belonged to the affected user. This verification ran the corrected server
code against production; the code changes still need a Vercel redeployment.

Clerk authentication, Canvas token verification, token encryption, and course
selection authentication were not changed.

## Root causes and evidence

1. **Unapplied production migrations.** Production had only the first four of
   six committed migrations. `assignments.points_possible_known` did not exist.
   The generated Prisma client tried to use it during assignment upsert and
   dashboard reads, raising `P2022`, with metadata identifying that column.
   The old importer enclosed the course and all assignments in one transaction,
   so the exception rolled back the course too. Its catch block discarded the
   exception and returned “Unable to save course data; retry sync.”
   Reproducing the missing column in disposable MySQL produced the exact same
   message and zero saved courses.
2. **Too many database round trips.** Once the schema was corrected, a real retry
   saved three courses but timed out during the statistics assignment upserts
   (`P2028`). The shared 45-second sync budget then expired. Batching category
   and assignment writes fixed this: all six selected courses subsequently
   completed in 23.1 seconds, within the same application budget.
3. **Locked announcement records misclassified as corruption.** A real Canvas
   response contained two `locked_for_user: true` announcements with null
   `posted_at`. The previous completeness check rejected the entire result.
   Locked records are now excluded, without inventing publication dates or
   displaying restricted content. Accessible malformed records still fail
   validation and preserve previously stored announcements.

This was not a uniqueness conflict caused by the second student. The production
indexes already use `(user_id, canvas_id)` for courses, assignments, and
announcements. The first account had existing imported courses; this failure
affects fresh syncs and reads using the newer schema, regardless of which student
signs in. Historical deployment logs were not available to establish exactly
which earlier code version last synced the original account.

## Database changes

Already applied successfully to production using the existing migration helper:

- `20260910000000_notifications`: creates the notification tables and indexes.
- `20260911170000_assignment_points_known`: adds the missing assignment column,
  with a non-null default that preserves existing rows.

No new Prisma schema migration was needed. No constraints or ownership
relationships were removed. No database reset or deletion of student records was
performed. Counts remained 4 users, 6 courses, and 73 assignments immediately
before and after the migrations; the later authorized Canvas sync added data.
The final database check verified TLS and all six migration-history entries.

Production Vercel builds now run `prisma migrate deploy` before generating the
client and building Next.js. A migration failure stops the deployment. Local and
preview builds do not automatically migrate production.

## Import and API behavior

- Course records are saved before their gradebook snapshots. Inaccessible
  assignments no longer prevent the course itself appearing.
- Each course's complete category/assignment snapshot remains transactional.
  Parameterized batches of up to 100 rows replace per-assignment Prisma upserts.
  A failed batch rolls back the snapshot, retaining previous grades and
  simulations. Omitted submission fields preserve existing scores/statuses.
- Course/assignment/announcement upserts resolve the owner-aware Canvas key;
  legacy local IDs are retained. Resource parent checks prevent attaching an
  imported assignment or category to the wrong course.
- Full course names and cross-listed codes remain display strings. Missing/null
  codes fall back to the course name; missing/null terms use “Current Term.”
  Nullable due dates, descriptions, scores and points are handled explicitly;
  unknown points remain distinguishable from zero.
- Announcements are requested separately per course, so a 403 for one course
  does not prevent another course's announcements syncing. Each course's pages
  are fetched and validated before its returned data is written. Existing
  announcements are not cleared on incomplete results.
- Updated Canvas files reuse the existing owner-scoped Canvas-file record.
  Previously a changed content hash produced a new document ID that conflicted
  with the same user's existing `(user_id, canvas_file_id)` index.
- Partial syncs return HTTP 207 with `success: false`, `partial: true`, counts,
  and safe errors. A failure with no saved courses returns HTTP 502. The
  dashboard reloads successfully saved records even when sync reports errors.
  Failed syncs do not advance the successful-sync cache timestamp.
- The foreground route declares a 60-second platform budget; the importer
  retains its 45-second working deadline.
- Server diagnostics include the operation, user/course/resource identifiers,
  course name, allowlisted Prisma/driver metadata, and field sizes. Raw Prisma
  exception messages, SQL values, credentials, tokens and auth headers are not
  logged. Schema, conflict, size and timeout errors have safe user messages.

## Pagination and ownership audit

| Resource | Fetching and ownership |
| --- | --- |
| Courses | Shared `Link` pagination; database reads and natural import keys scoped to authenticated user. |
| Assignment groups and assignments | Group endpoint uses `include[]=assignments&include[]=submission`, follows every group page, and validates embedded assignments. Batches stay within user/course ownership. |
| Announcements | Every course's `Link` pages followed; context must match the requested course; reads and upserts scoped to user. |
| Files | Every file-list page followed; file and document IDs scoped to user, with course validation; changed content keeps the record ID. |
| Syllabi and study materials | Syllabi are included in course responses. Documents, chunks and RAG queries are owner-scoped; course access is checked. |
| Modules, module items, standalone pages/discussions | No separate import pipeline or database models currently exist. Existing module hyperlinks do not represent imported module snapshots. No pagination completeness claim is made for unimplemented importers. |

Canvas documents the group API's embedded assignments and paginated groups;
its implementation gathers visible assignments for the returned groups.
[Assignment-group API](https://developerdocs.instructure.com/services/canvas/resources/assignment_groups),
[Canvas controller](https://github.com/instructure/canvas-lms/blob/master/app/controllers/assignment_groups_controller.rb).
Canvas also requires announcement permission for all courses in a multi-course
request, which is why requests are now isolated by course.
[Announcement API](https://developerdocs.instructure.com/services/canvas/resources/announcements).

Pagination still rejects off-origin links, loops, oversized page chains and
expired deadlines. Relative next links and additional Link parameters are now
accepted. A large `per_page` value is not treated as evidence of completeness.

The current account model has one active Canvas connection per student. This
repair verifies multiple app users importing from the same Canvas installation;
it does not introduce a model for merging multiple Canvas installations under
one app account.

## Files changed

| File | Purpose |
| --- | --- |
| `lib/canvas.ts` | Course-first persistence, scoped identity lookup, normalization, pagination, locked/per-course announcements and operation diagnostics. |
| `lib/canvas-prisma-snapshot.ts` | Atomic, parameterized batch gradebook upserts with ownership checks and preservation of omitted grades. |
| `lib/canvas-sync-errors.ts` | Allowlisted diagnostic logging and safe Prisma/MySQL error messages. |
| `lib/database-errors.ts` | Safe, actionable dashboard response for missing tables/columns. |
| `app/api/canvas/sync/route.ts` | Honest partial-failure responses and 60-second platform duration. |
| `components/Dashboard.tsx` | Refresh retained course data after a partial sync failure. |
| `app/api/rag/sync-canvas/route.ts` | Reuse Canvas file identity across content changes without cross-user/course attachment. |
| `scripts/deploy-production-db.cjs` | Production-only migration deployment; stop builds on migration failure. |
| `package.json` | Run the migration step in the existing build command. |
| `scripts/check-database.cjs` | Report pending migrations instead of only confirming that a history table exists. |
| `tests/integration/canvas-mysql-isolation.test.ts` | Missing-schema reproduction, two owners sharing Canvas IDs, nullable/long metadata, pagination, locked/invalid announcements, large gradebooks, file updates and partial API responses. |
| `tests/canvas-sync-errors.test.ts` | Diagnostic usefulness and secret-redaction assertions. |
| `tests/production-migrations.test.ts` | Production-only execution and build failure on migration errors. |
| `tests/browser/canvas-partial-sync.spec.ts` | Dashboard refresh and visible failure after HTTP 207. |
| `docs/operations/CANVAS-SYNC-REPAIR.md` | Investigation evidence, audit, verification and deployment instructions. |

## Verification

- Live production: six selected courses synced with zero errors in 23.1 seconds;
  authenticated dashboard returned seven courses / 163 assignments, all owned
  by the affected student.
- Isolated MySQL: missing-column failure and recovery; users A/B both import
  Canvas course `12345`, identical assignment and announcement IDs, and identical
  file IDs while preserving distinct scores and records; legacy assignment IDs;
  1,002 assignments in one user's gradebook; another user's count stays at two;
  updated file contents; incomplete announcement pages; partial HTTP 207.
- Existing MySQL workflows: passed, including transaction rollback for oversized
  content, tenant isolation, export/deletion and jobs. Synthetic test data only.
- Unit suite: 64 passed.
- Browser suite: 26 passed, including the new partial-sync flow and existing
  mobile, onboarding, notification and assignment interactions.
- Production build and TypeScript check passed; lint has no errors (18 existing
  warnings).

## Deployment requirements

1. Commit/push this revision to the Git branch connected to Vercel, then deploy
   it. Keep the existing **Build Command: `npm run build`** and **Install Command:
   `npm ci`** from `vercel.json`.
2. Keep the existing production MySQL, Clerk and Canvas encryption variables.
   No new environment variable is required. `DATABASE_URL` must be available to
   the build, with permissions to apply the committed migrations. Vercel sets
   `VERCEL_ENV=production` for the production deployment.
3. The two missing migrations are already applied to this production database.
   The new build step will confirm that there are no pending migrations. If
   deploying to another database, run `npm run db:deploy` with that environment's
   `DATABASE_URL` before release, or let the production build step do it.
4. Optional read-only confirmation from this workspace:

   ```sh
   npm run check:database -- --production
   ```

   For manual hosted migration deployment from macOS using the existing Linux
   helper (Docker Desktop required):

   ```sh
   npm run db:deploy:docker -- --production
   ```

5. After redeployment, sign in and refresh the dashboard. The repaired student's
   imported data is already saved. Future syncs will use the batched importer and
   corrected announcement handling.
