# Owner-only practice review and evaluation

October 27, 2026. Owner decision in this session: **project owner only initially** may approve pilot rubrics. This is review-authority design approval, not production enablement, permission to change hosted configuration, or evidence that any rubric is educationally valid.

## October 29 staging update

The owner has authenticated in the separate protected staging project, synced selected courses, and is configured as the sole review owner there. Owner preview passes the authority gate; a synthetic non-owner is rejected with 403 before provisioning. Two approved-source PDFs now have real imported document IDs and matching hashes, recorded privately. Concept extraction/evidence creation and source-bound practice approval remain pending; accepted question/key drafts alone are not provisionable rubrics. Production owner settings are unchanged.

## November 2 current evidence

Fresh read-only hosted checks supersede the October 30 blocked snapshot for the two later explicit-window runs: both are succeeded at two attempts and still match their accessible source versions. Current graphs contain nine concept candidates, one unreviewed relationship and ten evidence records across the two authorized courses. All ten quotes match the saved original PDFs at their physical pages and original hashes; all ten authenticated source-viewer requests return 200. No verified learning events exist. The explicit private staging key also passes read-only provider metadata validation.

A private, non-overwriting current graph snapshot and owner review checklist were prepared under `.local-test/staging-validation/current-owner-review-2026-11-02T17-10-15-207Z.*`. Review the nine concept candidates, relationship direction/type and missing content. Quotation presence is a mechanical grounding check, not independent semantic labeling. The earlier failed runs remain retained; no new generation or recovery was submitted. Canonical evidence now exists, but applicability to the previously accepted practice questions still requires review before binding and approval. Independent scoring labels and the broader tutoring/accessibility/pilot gates remain open.

## November 2 source-bound practice continuation

Prepared exact drafts for the previously accepted Visualization and Communication questions. Each entire accepted supporting quotation occurs in one current concept evidence record on the original hash/physical page. Questions, option labels and answer keys are unchanged. These packages propose supplementary review under **Hw2**, with its actual current staging assignment ID. The earlier extraction diagnostic used **Survey** as a workspace target; it was not carried forward as a practice association. Hw2 is a proposed owner-confirmed context, not a claim that the instructor linked this lecture or that the questions satisfy its requirements.

Both authenticated staging owner previews and current source-viewer checks pass. Before/after catalog reads are identical; no rubric or attempt was provisioned. The complete checklist, two uploadable packages, exact preview responses and binding manifest are private under `.local-test/staging-validation/practice-packages-20261102/`. `OWNER-REVIEW.md` shows each exact question/key/source/assignment binding. Explicit approval of those two new bindings was requested; until supplied, retain drafts only. The accepted usable-data and coverage-anomaly questions stay blocked because the graph lacks exact supporting concept evidence; a generic data-wrangling definition or nearby page is insufficient.

Eight generated option-response vectors for the two bound packages agree with the original independently accepted keys. These are offline mechanical regressions from one actual course, not real student attempts or two-course educational validation. Expected points were retained from the earlier reviewed-key dataset, not copied from scorer output. New [offline binding tooling](KNOWLEDGE_MIRROR_PRACTICE_BINDING.md) makes these exact-match/ambiguity/version checks repeatable without creating evidence or spending on extraction. No production or hosted configuration change was made.

### November 2 explicit approval and staging installation

The owner answered **Approve both in staging** for those exact Visualization and Communication packages and their supplementary Hw2 context. Recomputed the prepared packages from the original binding input and compared every field, refreshed both live source/owner previews before approval, then provisioned both through the existing authenticated approval endpoint. Both approvals succeeded; each exact replay returned `replayed`. Current student catalog contains two items, each once, with unchanged prompts/options and exact source/hash/page links. Answer keys and reviewer metadata remain absent from student catalog responses. Source viewers passed; original catalog items were preserved. The protected report and `INSTALLED.md` are under the same private bundle; prior pending draft artifacts remain unchanged as historical evidence.

No practice response was submitted on the owner's behalf. Current history contains no attempts for these rubrics and the course has zero verified learning events. No paid AI, deployment, hosted configuration or production change occurred. The next student action is to open Hw2 in staging and select **Open practice**. This installation does not approve the remaining graph or close missing wrangling evidence/two-course quality gates.

### November 2 follow-up after owner use

Fresh read-only inspection now finds three saved provisional scored attempts (Visualization twice, Communication once), all 1/1. Both catalog items and original-page citations remain available. Actual staging browser rendering shows the two questions and three saved results on desktop/mobile without runtime/API failures or horizontal overflow. No answers were submitted by diagnostics. This supersedes the installation-time empty-history observation; it is evidence of the current practice persistence/display flow, not verified mastery or a two-course quality pass.

## State and configuration (original implementation record)

The service and owner screen are implemented and locally tested. `KNOWLEDGE_PRACTICE_OWNER_ID` must exactly match the authenticated application user ID; an unset value grants nobody review access. The setting is server-only and only documented as a commented example. No real owner ID, private environment file or hosted configuration has been changed.

Both Knowledge Mirror and Study Buddy release gates still apply. `/knowledge-mirror/review` returns unavailable to non-owners or while the feature is paused. The mutation API additionally authenticates, origin-checks and applies the existing knowledge request budget. A reviewer name/reference inside an uploaded JSON file grants no authority.

Before configuring a real environment, obtain the owner's actual application user ID and the explicit local/staging target. Do not infer ownership from a demo identity, email address, rubric payload or the first account in a database. Production remains a separate release decision.

## Concrete reviewer workflow

1. Prepare a private `practice-package-v1` file using the existing authoring tool. Verify the exact target user/course/assignment, question wording, scoring key, point weights, source quote and physical page. Create new rubric/item versions for changes.
2. Once an authorized target environment has the owner ID configured, sign in as that account and open `/knowledge-mirror/review`.
3. Upload the private JSON package. The file is read into reviewer browser memory; selecting it does not upload, approve or provision it. Expand the private rubric/answer-key view for inspection.
4. Click **Preview approval**. The server validates the package and current canonical assignment/evidence scope. The preview performs no write and returns a token bound to the owner, exact rubric/presentation/review reference and current source snapshot.
5. Inspect the target IDs and source quote/page, then click **Approve this exact package**. The server rechecks source access and content under transaction locks. New approval stores the server's actual reviewer ID, timestamp and unique approval ID. Identical repeats replay; conflicting reuse of a rubric ID is rejected. No generated quiz key is silently approved.
6. Practice becomes available through the existing student assignment catalog. It still yields provisional scores, not verified learning events.
7. To revoke review, enter the rubric ID and click **Withdraw review**. The original approval metadata remains and server withdrawal actor/time are recorded. Repeating withdrawal does not rewrite its timestamp. Current-source practice/history/export hide the withdrawn record. Reapproval requires a new rubric ID; the old history is not overwritten.

The owner is privileged to review a package targeting another owned student assignment; this capability must remain restricted to the configured project-owner identity. There is no public rubric creation or student self-approval route. The review UI does not replace actual content review or an assessment acceptance standard.

## Review API contract

`POST /api/knowledge-mirror/practice/review` accepts exactly one of:

- `{action:"preview", packet}`
- `{action:"approve", packet, previewToken}`
- `{action:"withdraw", rubricId}`

No endpoint accepts client reviewer authority, verified mastery, arbitrary SQL or a request to enable a release switch. Invalid/missing owner configuration returns 403. Stale preview or immutable-ID conflict returns 409. Source unavailability returns 404; malformed package returns 422. Response bodies contain a summary rather than rubric answer rules. The normal source and account/course/assignment/evidence deletion rules remain intact; no new database migration is required.

## Human-reviewed evaluation workflow

`lib/knowledge-mirror-practice-evaluation.ts` and `scripts/check-knowledge-practice-evaluation.ts` compare deterministic scoring against independent criterion-point or expected-deferral labels. Input format:

- `format`: `practice-evaluation-v1`.
- `provenance`: `synthetic` or `human_reviewed` (a declared provenance, not a verified credential).
- `reviewReference`, `authorizationReference`: opaque identifiers, not course text, credentials or signed links.
- `cases`: 1–200 unique cases, each with `id`, opaque `courseKey`, validated private `packet`, student-format `response`, and either all `expectedCriterionPoints` or one `expectedDeferredReason`.

Every criterion needs an independent expected point value between zero and its weight; fractional human labels are permitted even if the current deterministic policy would disagree. Do not generate expected labels by copying the scorer output. Two-course coverage counts actual rubric course IDs, not merely two aliases. Source authorization and review authority remain explicitly unverified by this offline tool.

Run the fictional fixture without reading accounts or making provider calls:

```sh
/usr/local/bin/node --import tsx scripts/check-knowledge-practice-evaluation.ts
```

After authorization and human labeling, keep private inputs outside Git and run:

```sh
/usr/local/bin/node --import tsx scripts/check-knowledge-practice-evaluation.ts \
  --input .local-test/study-evaluation/practice-labels.json \
  --out .local-test/study-evaluation/practice-report-001.json
```

Inputs are bounded to 2 MB. A new report is written mode 0600 without overwriting an earlier result. Output excludes raw questions, answers, user/course IDs and review references. It reports case/criterion agreement, normalized score error where all scored labels have predictions, retained opaque failed-case hashes, provenance, course coverage and input fingerprint. Unexpected deferrals stay in the criterion-agreement denominator. Disagreements cause a nonzero exit while preserving the report; malformed data fails with redacted diagnostics. No environment, database or provider loader is used. `releaseApproved`, review-authority verification and source-authorization verification remain false.

The default synthetic fixture has two fictional courses and three cases. Its perfect agreement tests mechanics only. It does not satisfy the real-course quality gate, establish grading reliability, calibrate mastery, or validate adaptive intervention benefit.

## Remaining owner input

The staging owner identity, target environment, selected courses and authorized original source sets are already confirmed. Do not request those setup steps again.

- Try the two installed Hw2 practice items when ready; actual student responses remain distinct from controlled answer-vector checks. Their exact new bindings have now been explicitly approved and installed, so do not request that approval again.
- Review the remaining concept/relationship candidates and supply independent evaluation labels. The two missing question-evidence bindings remain unresolved.
- Agree an explicit assessment acceptance standard before any verified mastery producer is implemented.

Keep release flags unchanged. Missing semantic evidence and the independent assessment acceptance standard must not be invented to cross later gates; the two explicitly approved staging rubrics are now provisioned.
