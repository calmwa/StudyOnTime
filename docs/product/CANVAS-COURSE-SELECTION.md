# Saved Canvas course selection

Course selection is stored per user and Canvas domain in
`user_settings.canvas_course_selection_json`. Regular syncs and queued retries
reuse it; discovering a new enrollment does not automatically import it.
Changing the selection takes effect inside the ten-minute sync cache window.
The normal request budget and sync time limit still apply.

Deselected Canvas courses are hidden, not deleted. Their tasks and announcements
are excluded from dashboard lists, and the planner excludes hidden courses.
Selecting a course again restores access to its existing records.

For older accounts, the first refresh retains the visible imported courses.
The old app did not save the original selection. If unwanted courses have already
appeared, open Settings, verify the connection, select only the desired courses,
and sync once. Both course pickers remember subsequent selections.

Deploy migration `20260916000000_canvas_course_selection` with the application.
The existing Vercel production build runs `prisma migrate deploy` automatically.
For deployments outside that build flow, run `npm run db:deploy` first.
SQLite adds the nullable column on initialization. No data reset is needed.

Validation covers selection persistence, changed and empty selections, partial
failure retries, tenant isolation, hidden dashboard records, and picker behavior.
MySQL integration coverage is opt-in using the existing local test database.

## Active dashboard

Selection controls manual visibility and sync scope. Participation dates determine which visible Canvas courses contribute to the active dashboard. Other visible courses remain accessible under Other Canvas courses, including records whose dates have not been verified. See the [participation decision and validation record](../engineering/SOT-CANVAS-001.md).
