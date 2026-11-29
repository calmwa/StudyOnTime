# Phase 12 — reviewed practice evidence contract

October 23, 2026. First backend/offline slice toward practice evidence. This document describes implemented scoring primitives and proposed integration separately. No practice UI, database persistence, authenticated submission route or verified mastery producer is delivered by this slice.

## Implemented contract

`lib/knowledge-mirror-assessment.ts` exposes the pure `assessKnowledgePractice(rubric, response, scope)` function and `reviewed-practice-v1` policy. It performs no storage, network, AI, progress-event or ability-model updates. The intended caller is a trusted server service; this function does not authenticate requests or establish ownership by itself.

A **server-resolved rubric** supplies its ID/version, item ID/version, owner/course/assignment, review state and 1–20 criteria. Each criterion has a stable ID, outcome ID, concept ID, current evidence ID, 1–100 integer points and a deterministic rule:

- Choice: 2–10 distinct option IDs and one correct option ID.
- Numeric: a finite expected value, nonnegative absolute tolerance and exact normalized unit. Numeric values and tolerance are bounded to absolute magnitude 1e12. Units are at most 40 characters; comparison trims/NFKC-normalizes but preserves case. Empty units represent dimensionless values. There is no unit conversion, expression evaluation, relative tolerance or free-text grading.

A **student response** contains exactly `requestId` (UUID v4), `rubricVersion`, `itemVersion` and `answers`. Choice answers contain only `criterionId` and an allowed option `value`. Numeric answers contain only `criterionId`, finite numeric `value` and `unit`. Strings such as `"8"` are not coerced into numbers. Unknown fields, including student-supplied score or verification, are rejected. Duplicate/unknown criteria and unsupported grading rules defer the whole response.

A **server-resolved current scope** supplies owner, course, assignment, item/version and authorized evidence-to-concept bindings. Scope/version mismatches defer the result. An empty current evidence set models source withdrawal. An API caller must resolve these facts from current canonical records, never copy them from the submission. A `reviewed` field on an arbitrary client object is not a trusted review record.

## Scoring policy

Each criterion earns its full weight when the allowed choice matches, or when the numeric value lies within the inclusive absolute tolerance and its unit matches. A valid but incorrect answer earns zero. Partial credit is the weighted sum across rubric criteria, not a guessed fraction for free text. Unanswered criteria remain in possible points and earn zero; a completely empty submission is deferred. Result score is earned/possible points in `[0,1]`. Outcomes retain their own totals and source/concept-linked criterion evidence.

Malformed and unsupported answers are deferred, not silently classified as incorrect. Results contain no answer key. All results have `verified:false`; `scored` means mechanically evaluated against the supplied reviewed key, not established understanding or an accepted assessment standard. This policy does not produce `assessed_correct`, `assessed_incorrect`, `practice_completed`, demonstrated status or review recommendations.

The actor/course/assignment/item/request identity produces a stable attempt ID. A separate canonical fingerprint binds rubric contents, version, grading rules and submitted answers. Equivalent response/criterion ordering and request UUID case preserve identity/fingerprint; changed responses or regrading change the fingerprint. This enables later conflict detection; it does not itself persist or deduplicate submissions. Result data omits occurrence time because a future server must record the actual accepted attempt time rather than fabricate it during replay.

## Research relationship

**Paper-reported:** Das and Cheng separate binary concept associations from graded outcome evidence and use partial-credit scores in later ability/prediction modeling.

**Paper underspecified:** The paper does not supply a reproducible rubric-review/adjudication standard or a fully specified Bayesian inference/fitting procedure.

**StudyOnTime adaptation:** This bounded deterministic policy, current-scope gate, provisional result, canonical fingerprints and offline synthetic fixture are implementation choices. They are not a reproduction or quality validation of the paper's RAG-LLM grader, BIRT, CPPFA or fuzzy clusters. We do not adopt the paper's learning rate or label model-generated grades verified.

## Evaluation and use

```sh
/usr/local/bin/node --import tsx scripts/check-knowledge-assessment.ts
/usr/local/bin/node --experimental-strip-types --test tests/knowledge-mirror-assessment.test.ts
```

Package command: `check:knowledge-mirror:assessment`. The CLI runs 15 fixed fictional cases; no arguments/input file, .env loader, DB, accounts, provider or file writes. It prints aggregate counts with zero provider calls and zero mastery updates. It fails on mismatched expected outcomes. Tests additionally exercise per-outcome accounting, replay fingerprints, no mutation/key disclosure, numeric bounds, unsupported rules, malformed responses and scope limits. These fixtures verify mechanical scoring, not real-course assessment validity.

## Next complete student workflow

1. Store/retrieve an owned reviewed rubric and item mapping through a review process with versioned source evidence; keep answer keys server-side. Define who can review and what review establishes.
2. Add an authenticated, origin-checked, rate-limited practice submission route resolving canonical assignment/rubric/source context. Recheck access/version transactionally before storing a result.
3. Persist immutable attempts with a unique scoped request identity and compare fingerprints on retries; conflicting reuse returns a conflict. Preserve failed/deferred attempts separately when the retention policy calls for it. Source/account/course deletion and export must include the new data safely.
4. Add the assignment-first practice interface and source viewer; no automatic submission, hidden source replacement or graph-to-quiz context leak.
5. Evaluate rubrics on authorized human-labeled material and define the acceptance standard before emitting verified assessment evidence. Keep one-item correctness distinct from general concept mastery.
6. Only then evaluate chronological ability updates, calibrated predictions and adaptive interventions. Preserve original activity/self-report events and current release constraints.

Release state: Study Buddy and Knowledge Mirror defaults remain off. No schema change, hosted action, paid call or deployment is part of this slice.

## Phase 13 — persisted authenticated submission (October 27)

Implemented the first persistence/API slice over the Phase 12 scorer. `knowledge_practice_rubrics` stores trusted server-side definitions, explicit review state, item/rubric versions, and an owned assignment/source-evidence binding. V1 deliberately binds each rubric to one concept evidence record; several outcome criteria can reference that binding. `knowledge_practice_attempts` stores immutable response/result JSON, fingerprint and creation time with cascading account/course/assignment/rubric dependencies. Source evidence deletion cascades through rubric to attempts. The additive migration is `20261027000000_knowledge_practice`; SQLite has matching initialization.

`POST /api/knowledge-mirror/practice` accepts only `{rubricId,response}`. It authenticates the owner, enforces the existing origin and knowledge mutation budget, resolves the owned current visible course/assignment/source and reviewed rubric, and runs the deterministic scorer. New attempts return 201; identical retries return 200; conflicting request reuse returns 409; unsupported/stale responses return deferred/422; unavailable sources/rubrics return 404. The same identity across different rubric keys cannot create duplicate attempts. No answer key, client score, review claim or mastery event is accepted from the request.

Publication locks the rubric and current source scope in MySQL and uses an immediate SQLite transaction. Before inserting, it rechecks review/ownership/assignment/source state, the exact definition and the case-sensitive 1,800-character source prefix observed during scoring. A new request cannot publish from stale source content. Current quote/page/version checks use the existing evidence/run/document/chunk records. Trusted provisioning must create immutable rubric versions with new IDs for changes; a later review withdrawal hides results rather than erasing their rows.

`GET /api/knowledge-mirror/practice?assignmentId=...` returns up to 100 attempts for one currently owned visible assignment, with truncation. Account Knowledge Mirror export includes the same bounded current-source projection across assignments. History omits withdrawn/inaccessible evidence and withdrawn review state, and recomputes fingerprints to hide attempts whose rubric definition has been changed. Responses and provisional results are exported; server rubric definitions/answer keys are not. Reads perform no grading persistence, budget reservation or provider call. Account export remains unavailable for this feature while its release switch is off.

This slice adds no authoring/review endpoint, no seeded real-account rubrics, and no student practice interface. Tests provision fictional reviewed rubrics directly in disposable databases. A real reviewed-rubric provisioning workflow and its authority/acceptance rules remain required before useful student practice. Scores retain `verified:false`; neither practice nor assessed-learning events are emitted. No BIRT, CPPFA or clustering update is introduced.

## Phase 14 — private authoring preparation and assignment practice UI (October 27)

Implemented `practice-package-v1`: a private wrapper around the existing strict rubric plus a review reference/timestamp and a complete authored presentation. `lib/knowledge-mirror-practice-package.ts` validates one prompt per criterion, labels for every allowed choice, review metadata, reviewed scoring rules and the v1 single-concept/evidence binding. It rejects unknown display fields; the public projection explicitly selects prompts/options and excludes correct choices, numeric expected values/tolerances, owner data and private review metadata. Prose itself still requires human review: schema validation cannot detect an answer accidentally written into a prompt or prove educational validity.

Private preparation command:

```sh
/usr/local/bin/node --import tsx scripts/prepare-knowledge-practice.ts \
  --input /private/reviewed-practice.json \
  --out .local-test/practice/reviewed.json
```

Input is at most 64 KB. Output must be a new JSON file beneath `.local-test`; it is created mode 0600, with no overwrite and no input/answer-key logging. The tool loads no environment, DB, account or provider. The package format is exercised by the fictional `tests/fixtures/knowledge-practice.ts` fixture. Existing immutable rubric rows can store the wrapper in their existing definition column; no migration is required. Legacy unwrapped rubrics still score but are omitted from the question catalog because they have no authored prompts.

This tool prepares a reviewable private artifact, not an authenticated review credential or database provisioning operation. An authorized operator must verify actual ownership, assignment/source bindings, rubric correctness and review authority before provisioning. Use a new immutable rubric ID/item version for changed content; never rewrite existing account rubric definitions in place. No application review role, online authoring endpoint or automatic real-account installation was introduced.

`GET /api/knowledge-mirror/practice/items?assignmentId=...` is gated, authenticated, owned/visible-assignment checked, read-only and bounded to 20 rubric candidates with truncation. Current evidence/page/quote/source permission and review state are revalidated. It returns the whitelisted student presentation with current authorized PDF citation; unknown, incomplete, legacy or withdrawn packages are omitted. It performs no paid work or submission.

The assignment panel now offers explicit **Open practice**, source quote/page links, editable choice and numeric/unit answers, submit, refresh and saved provisional attempts. Nothing submits on open/change. Failed-save retries preserve the request ID for unchanged answers; editing creates a new identity. Numeric expressions/nonfinite input are rejected before submission. Successful saves refresh persisted history; stale/unavailable state can be cleared with Refresh. It does not alter saved chat source selection or submit a chat message. The panel is hidden when Knowledge Mirror is off or the course is hidden.

The UI does not expose private review data or rubric keys and does not confer verified mastery. The browser flow is controlled, not a human-reviewed educational quality result. Human review authority/provisioning, real-course grading validity, assistive-technology checks and the verified assessment acceptance standard remain open.

### October 28 first owner review evidence

The owner accepted the first four source-cited question/key pairs from two selected courses. Their 16 generated answer-choice vectors all matched deterministic scoring. This is narrow reviewed-key/mechanical evidence, not real student performance, a mastery acceptance standard or the full tutoring dataset. Source PDFs, approval scope, citations, offline placeholder bindings and evaluation report remain private under `.local-test/study-evaluation/`. Canonical app source/assignment/concept evidence must exist before provisioning; offline placeholder IDs must never be treated as live records.

The Canvas downloader now supports the observed school → Canvas user-content → specific us-east gateway/CDN HTTPS chain with credentials restricted to the school origin, bounded redirects/bytes and fail-closed unknown hosts. Source preparation no longer establishes that the entire import/worker chain is hosted-ready. Staging remains separately subject to its documented configuration blockers.
