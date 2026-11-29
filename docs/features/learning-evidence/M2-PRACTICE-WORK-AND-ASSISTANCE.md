# Practice work and assistance — SOT-M2-003

Implementation plan, November 27, 2026. Continue bounded M2 foundations while M1's human/hosted/policy gates remain open. No deployment, paid requests, release switch, commit or push is part of this slice.

## Outcome and acceptance

After submitting reviewed practice, a student can deliberately record up to eight authored reasoning steps, report assistance as unknown/independent/assisted, and optionally identify an earlier current practice attempt in the same course as a follow-up link. These are retrospective student reports, not verified independent performance, causal evidence, scoring inputs, instructor feedback or a misconception diagnosis. Existing submitted answers/results remain immutable. Old attempts default to unknown; viewing answers never auto-labels assistance.

Corrections append a superseding revision under optimistic concurrency. The current record and revision dates are inspectable; prior text remains in a bounded account export until deletion. Explicit removal purges all saved step/assistance/link payloads for that attempt and retains a content-free revision/retry tombstone. It does not remove or rewrite the scored attempt. Account/attempt deletion cascades all new rows. Precise backup/provider retention remains an external policy gate.

## Implementation boundary

- Reuse current rubric/source/attempt validation and authenticated Knowledge Mirror APIs. Extend the practice panel with a collapsed optional work editor on saved attempts; no AI generation and no new model input.
- Add one revision table linked to the canonical attempt. No new student profile, service, dependency or provider call. SQLite creation and an additive MySQL migration must agree.
- Files: `lib/knowledge-mirror-practice.ts`, new work contract/store and authenticated work route; practice history route/panel; SQLite/Prisma schema/migration; current-evidence export; new dual-adapter integration/browser fixtures and disposable MySQL registration; relevant design/progress records.
- Code enforces owner/course/assignment identity, current source/hash/chunk quotation/review version, strict payload bounds, same-course earlier follow-up references, transaction serialization and idempotent request IDs. No raw keys or foreign/withdrawn linked text is returned. Deletion remains available to the owner after source withdrawal/hidden course. Stale tabs cannot restore deleted text.
- Keep raw work and assistance out of learner prompts in this slice. Extending the private context, teaching actions or profile policy needs a separate explicit contract and acceptance. No mastery/learning-gain claim follows from student reports.

## Verification

Controlled authenticated SQLite and separately disposable MySQL: legacy unknown, save/read/reload, immutable supersession, concurrent conflict/replay, modified-ID conflict, strict bounds, forbidden owner/course/future/self/withdrawn links, source/rubric changes, read-only GET, removal/stale replay, scoped export and cascading deletion preserving another owner. Check that scoring/profile and AI usage do not change. Browser: collapsed editor, keyboard/native controls, retry identity, correction/removal confirmation and useful mobile layout. Use maintained isolated `check:ci` modes; do not run production build hooks or use an account database. Record unavailable Docker or other failed checks without claiming MySQL passed.


## Local acceptance — November 27

Implementation is local; no migration was applied to a working account/hosted database. The one additive migration and matching SQLite initialization are covered by a generated-credential disposable MySQL deploy/repeat/status run. The fixture uses actual authenticated work/history/export/account DELETE handlers plus direct transaction races, independently of the browser's controlled responses.

- Isolated code checks: **172 units; 95 integration passes/four explicit database-mode skips; route types, TypeScript and full lint pass** (18 pre-existing warnings, zero errors).
- Disposable study MySQL: **48/48 pass**, including seven new work-producer checks, the existing M2 builder/tutor cases, full held-worker deletion/B-preservation and a separate synthetic backup/restore. Legacy/Canvas modes were not repeated this cycle. New temporary containers/volumes were removed.
- Direct isolated Next 16.3.4 compilation and generated client pass; existing PDF build warnings remain. No deployment/database build hooks invoked.
- Separate release-off browser: **1/1 pass**. Final active-browser sweep passes **62/62**, including the populated-textarea workflow and concurrent save-after-removal notice; two preceding sweeps passed all 61 existing cases and failed the new case's exact-label textarea lookup. Offline Chromium reproduced that selector mismatch with populated text; the final test uses the stable accessible textbox name, retains all save/correction/removal/value/mobile assertions and keeps unchanged deadlines/zero retries.
- Relative links across nine changed core/contract documents: **104 checked, zero missing files**; whitespace check passes.

Retained failures: unsupported default Node was rejected before checks; narrow fixture types were corrected; MySQL metadata bytes, concurrent winner ordering and inherited synthetic site-budget state were addressed in fixtures. The work application keeps the same scoring/profile/usage rules. Later code review aligned direct-attempt course/assignment checks with history and revalidated both adapters. Existing private learner-context fingerprint and provider usage remain unchanged after authored work edits/removal. [Detailed logs/failures](../../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md#november-27--sot-m2-003-retrospective-practice-work-and-assistance).

Human educational/demo review, exact hosted source/auth/worker/lifecycle/manual accessibility, provider/backup retention, identity/orphan reconciliation and broader M2/M3 acceptance remain open. Stored work/help is not yet a tutor input; no supported diagnosis, verified independence, calibrated mastery or learning gain is claimed. Next bounded local capability is explicit preferences; work-to-tutor minimization/currentness and authorized feedback should receive their own implementation contracts.


Final active sweep and compile were repeated after the removal-notice refinement. A confirmed removal that is followed by another tab's new save now shows the newly loaded record and asks the student to review it before removing again; a failed reload reports that the request was recorded without claiming the latest work is erased. The browser simulates this interleaving. Both adapters verify replay of an old removal cannot erase a newer deliberate save. Final checks use `.local-test/m2-work-checks-20261127-r6.log`, `m2-work-mysql-20261127-r5.log`, `m2-work-browser-20261127-r4.log`, `m2-work-build-20261127-r2.log` and the separately passing release-off log. Final user-facing invalid-input wording was simplified after these runs; no permission/validation/status rule changed and the full suites were not repeated for that copy-only edit.
