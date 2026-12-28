# SOT-CANVAS-001

Base 01f3aed. Add nullable participation evidence to Course in Prisma and SQLite. Update Canvas discovery and both upserts, scoped courses/tasks/announcements reads and Dashboard. Keep tenant and manual selection checks, pagination, deadlines, grade logic and academic records intact. No backfill by semester name or absence. Verify December 26 empty break, active and future terms, overrides, legacy unknown and partial sync preservation with fixed-clock tests, disposable migrations, checkpoint and responsive demo checks. No hosted operations.

## Decision and limitations

Use the existing authenticated discovery query with one more include, sections. [Canvas Courses API](https://developerdocs.instructure.com/services/canvas/resources/courses) documents date-aware enrollment filtering and section information. An active listing is neither a lifecycle record nor a complete historical inventory. Do not expand selection, fetch rosters, add per-course requests, change timeouts or reconcile by deleting omitted IDs.

Follow [Instructure participation precedence](https://community.instructure.com/en/en/kb/articles/662735-how-do-term-dates-course-dates-and-section-dates-work-in-canvas). Explicit SIS enrollment dates take priority, followed by restricted section, restricted course and student-specific or general term dates. See also [term overrides](https://developerdocs.instructure.com/services/canvas/resources/enrollment_terms). A replacement window can extend outside its parent. Evaluate start inclusive and end exclusive, using the supplied time zone. An explicit null opposite a dated boundary leaves that side open. An omitted boundary is incomplete evidence. Any current student window permits participation. Unverified dates, including conflicting section dates without a restriction flag, cannot independently establish participation. Lightweight discovery may omit enrollment dates, role overrides or section restrictions. No privileged lookup is attempted.

The nullable courses.canvas_participation column stores effective timestamp pairs or explicit completion. A missing record remains unknown. An incomplete refresh retains prior evidence, so previously known windows can expire at read time, but unseen overrides or early withdrawals require fresh evidence. No synthetic backfill. Manual hiding remains independent. Existing grade withdrawal and scoring rules still apply.

Dashboard GETs send X-Course-View set to active. Other authorized course reads retain visible history. The active response separates otherCourses for historical details and unverified dates. Existing records with no evidence move there until an informative sync. Local courses and exact SQLite demo seed IDs remain eligible. Tasks and announcements follow the active view without mutating saved rows. This is a display filter, never an entitlement check.

## Controlled verification

- Original December 26, 2026 SQLite reproducer rerun on this candidate. Break returned zero active, mixed fixture returned only the in-term course. The three-minute retry reused one discovery request. Partial 207 retained all four assignments. An empty response for the selected break course failed sync with 502 and retained the assignment.
- Manual SQLite compatibility probe opened an older synthetic courses table twice. Grade 85 and hidden flag persisted, new evidence remained null.
- Disposable MySQL 8.4 check:canvas:mysql passed two suites including existing-row migration, repeat deploy, migration status, partial sync, manual task and assignment edits. No hosted migration.
- Initial focused unit run failed on an extensionless TypeScript import. Corrected the import and ran the checkpoint.
- Full engineering checkpoint passed. Private record in .local-test/engineering-runs/run-7qre4v/summary.json. Route types, TypeScript, lint (18 warnings, zero errors), 209 unit, 130 SQLite integration (four database opt-ins skipped), Prisma generation and direct compilation passed. Browser active passed 78 with the separate product audit skipped, including winter-break layout at 390 and 1366 pixels and public demo login and exploration at both form factors. Release-off passed one. Browser break data was intercepted locally. The sync and persistence tests used real local routes with mocked Canvas.

## Review before release

Confirm the deployed revision and original CAN-05 context. Review representative sanitized institutional payload shapes for section restrictions and enrollment overrides and confirm the unverified-course workflow. Apply the additive migration before deploying code that selects the column, only under separate authorization. No production or student data used. No publication or deployment.

## Precommit review

A missing end field could replace an expired period with an open one. The importer now distinguishes omitted fields from explicit nulls and retains verified data on incomplete refresh. Missing referenced sections without individual dates are unverified. Read-time validation checks the entire stored list before returning active. Related Prisma records are filtered by tenant as well as parent identity.

The dashboard now flags unverified dates above the collapsed history list and explains how to recover. A regression in both adapters follows a legacy record through an incomplete response and a later successful dated sync. It verifies historical ownership, restored active totals, manual work, simulated scores and completion flags. Both disposable MySQL suites passed again. No grade formulas, selection rules, public demo code or sync request limits changed.

Post-review full checkpoint passed with the same counts as above, including both new dashboard widths and both public demo flows. Private record in .local-test/engineering-runs/run-HG2Q23/summary.json.
