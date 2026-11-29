# StudyOnTime evaluation and release plan

Updated November 29, 2026. Targets are proposals; results require a dated dataset, method and environment. [Current progress](DEVELOPMENT_PROGRESS.md) separates controlled software, live model, human and hosted evidence. Earlier results and failures are preserved in the [evaluation snapshot](archive/2026-11/EVALUATION_PLAN-20261129.md).

## Current verified baseline

The November 29 public runtime snapshot passed 189 unit tests, 128 integrations/four explicit database-mode skips, route types/TypeScript/lint, direct Next compilation, 75 active browser cases and a separate release-off case. Separate disposable MySQL legacy/Canvas/study modes passed migration repeat/status and a synthetic study restore. Existing lint/PDF warnings remain. All four GitHub jobs passed on `db04eb48556e7322e9970b8a5bf53d8511717312`: [Checks #6](https://github.com/calmwa/StudyOnTime/actions/runs/46293216440).

Use the [publication handoff](review/GITHUB-REVIEW-HANDOFF-20261129.md), [M2 closeout](review/M2-ENGINEERING-CLOSEOUT.md#verification-record) and [commit-specific GitHub checks](https://github.com/calmwa/StudyOnTime/actions/workflows/checks.yml) for exact scope. This is local/controlled acceptance, not a new production, real-school, paid-model or independent learning result. The documentation cleanup preserves runtime/test/configuration bytes and verifies links separately.

## Evaluation layers

1. **Software correctness:** deterministic unit tests for scores, replay, source/reference validation, arithmetic, retrieval and profile rules. These cannot establish generated teaching quality.
2. **Integration:** authenticated real handlers with temporary SQLite and disposable MySQL; synthetic Canvas/provider responses; current owner/course/version checks, failure rollback, retry, export/deletion and zero paid requests.
3. **Browser:** independent local snapshot, fresh SQLite/private local files, no copied account env, controlled/offline provider. Exercise desktop/mobile/keyboard, citations, reload, explicit source choices, outages and planner confirmation. Add a targeted browser case when behavior changes at that layer.
4. **Worker transport:** real loopback Inngest with controlled services and finite replay/recovery. Separate this from direct worker-function invocation and from hosted signature/cron proof.
5. **AI quality:** fixed authorized materials/questions and independently reviewed reference labels. Compare the existing and candidate tutor using the same cases, prompt/model/source versions and explicit budgets. Retain every failed/retried call.
6. **Learning and beta:** authorized student testing, independent unassisted transfer and delayed retention, accessibility/UX review and exact-target operational evidence. Do not infer learning gains from satisfaction, immediate assisted answers or unit-test passes.

## Fixed datasets and provenance

Reuse existing public fictional cases under `tests/fixtures/` and evaluation preparation scripts. Start real-course review with the existing 50-case/two-course design: 20 factual/source-location cases, 10 multipart assignment cases, 10 follow-up/example cases and 10 unanswerable/conflicting cases. Preserve historical malformed JSON, prior-answer-as-source and the `2.5 / 0.000008` failure. Add unsupported diagrams/units, stale/withdrawn sources, off-topic follow-ups and alternative valid answers.

For adaptive tutoring add human-reviewed cases covering sufficient worked-step diagnosis, ambiguous final-answer-only mistakes, correct work, skipped parts, contradictory feedback, direct-explanation requests, assisted practice and a different reviewed follow-up item. Human labels state whether a diagnosis is supported or should abstain, acceptable teaching actions, expected evidence and scoring. LLM judges may supplement review only after agreement with human labels is evaluated; they are not the answer key.

Each case retains: public case ID; private owner/course/assignment references; authorized input and source hashes/pages; question/item/rubric/prompt/model versions; expected response/status/evidence/arithmetic; actual result and retries; every stage's reported tokens/search calls/reservation/estimated cost or explicit unknown; total client-visible latency; human decision/reason; assistance and time interval when measuring learning. Freeze evaluation sets before comparing candidates. Keep private source text, answers, signed links and account information outside Git, e.g. `.local-test/study-evaluation/`; publish only safe aggregate results.

## Proposed metrics and measurement contracts

| Metric | Proposed target | Method and denominator |
| --- | --- | --- |
| Core workflow completion | >=99% | Completed required steps / eligible started journeys on a named revision/target during a declared pilot window; report exclusions, errors and sample size. Controlled fixtures are a separate result. |
| Canvas correctness | >=99% supported cases | Cases whose saved course/assignment/instruction/deadline/grade values and success/partial/failure status match authorized reference snapshots / all supported cases. Include denied/partial/retry/unchanged/removed-selection cases; never silently exclude failures. |
| Tutor correctness | >=95% reviewed cases | Human-passed answers / all fixed cases, with source support, requirements, reasoning/calculation/units and abstention evaluated separately. Report by course and case type. |
| Citation accuracy | >=98% | Citations with valid owned source/version/page and a passage supporting the associated claim / all displayed citations. Report fabricated/missing/unsupported references separately; exact quotation alone is insufficient. |
| Authorization | Zero open critical defects | Anonymous and two-account/course/source/export/deletion/worker matrix plus exact hosted auth checks. A passing matrix is scoped evidence, not proof of no possible vulnerabilities. |
| Tutor latency | P95 <=8 seconds | Full elapsed request to complete validated visible answer, including retrieval/planning/search/verification/retries. Report quick/lesson/cache states, failures/timeouts and sample count; time to first token is a separate metric. |
| Independent learning | Positive vs baseline | Preregister a suitable comparison using different unassisted questions and a stated delay, scoring/rubric, cohort and analysis. Immediate guided performance does not establish retention or causality. |
| Operating cost | Within established budgets | Per interaction and student/time window, including planning, embeddings, search, answer, extra checks and failed calls. Retain unknown usage. Operating reservations are not invoices/refunds or validated margins. |

No target is achieved merely by listing it here. Current local counts establish software regressions, not 99% field reliability, 95% teaching correctness, an 8-second P95 or a positive learning effect. Critical permission, corrupted-score, fabricated-requirement and destructive-data failures block release independently of aggregate targets.

## Safe local execution

Use Node 22.23.2 from `.nvmrc`. Do not run paid provider diagnostics or production build hooks as ordinary tests. Test fixtures must create temporary data, disable live services and preserve existing working files.

Preferred repeatable commands now use [isolated CI modes](engineering/CI-ISOLATION-AND-TIMING.md): `npm run check:ci`, `check:ci:build`, `check:ci:browser` and `check:ci:release-off`. They work in fresh source/dependency copies without account env files. MySQL runs separately through `check:legacy:mysql`, `check:canvas:mysql` and `check:study:mysql`; never combine schema-altering opt-ins in one parallel suite. The manual commands below remain lower-level fixture reproduction, not permission to use an account database or inherited services.

```sh
# Controlled baseline (with the supported Node already first on PATH)
env -i HOME="$HOME" PATH="$PATH" NODE_ENV=test DATABASE_URL="" \
  STORAGE_PROVIDER=local AI_PROVIDER=ollama OLLAMA_BASE_URL=http://127.0.0.1:1 \
  NEXT_PUBLIC_STUDY_BUDDY_ENABLED=true KNOWLEDGE_MIRROR_ENABLED=true \
  STUDY_IMPORTS_ENABLED=false STUDY_SEMANTIC_ENABLED=false \
  INNGEST_EVENT_KEY="" INNGEST_SIGNING_KEY="" \
  AUTH_SESSION_SECRET=fixture-local-secret-longer-than-thirty-two-characters \
  node --import tsx --test tests/integration/*.test.ts

node --experimental-strip-types --test tests/*.test.ts
node node_modules/typescript/bin/tsc --noEmit --incremental false

# Generated credentials, copied migrations, random loopback port, disposable MySQL only
node scripts/check-study-mysql.cjs
node scripts/check-study-mysql.cjs --canvas
```

Run focused ESLint on affected code and `git diff --check`. The browser harness is `playwright.local.config.ts` / `scripts/local-dev.cjs --smoke`; clone source/dependencies to a temporary snapshot without `.env`, `.vercel`, uploads or local account data. Set explicit local feature flags for the cases under test. Do not symlink dependencies outside the Next snapshot root. Build only after browsers stop, with explicit dummy/local settings and `node node_modules/next/dist/bin/next build --webpack`, bypassing `npm run build`'s hosted/database hooks. A direct build still does not exercise a production database or provider.

## Acceptance for the eight owner-added workflows

These are roadmap acceptance contracts. M2 supplies current owned evidence, explicit choices and private final-synthesis context; it does not implement the full adaptive workflows. Evaluate only explicitly enabled behavior and identify omissions, abstentions, cost, latency, failures and student task completion. Independent/delayed educational claims require the protocol above.

| Planned workflow | Required acceptance evidence beyond generic chat tests |
| --- | --- |
| Assignment briefing | Correct requirements and references; useful starting choice; sparse/unassessed evidence stays unknown; no invented required reading or proficiency from time/activity. |
| Check my work/recovery | Supported diagnosis versus abstention for ambiguous answers; student-authored steps and assistance preserved; suitable teaching action; different reviewed item scored through accepted rules; independent follow-up assessed separately. |
| Review before submission | Human-labeled omissions and false alarms against actual requirements; incomplete/missing rubric handling; no official grade/submission claims; safe draft lifecycle. |
| Feedback into study | Original feedback/author/time/version and actual visibility; accurate interpretation/concept alignment; edits/revocation/denial; useful follow-up without treating a low grade as a diagnosis. |
| Exam/delayed-practice coaching | Supported scope and unknowns; date/capacity/item eligibility; assistance and actual delay; different unassisted delayed questions; no inferred access to future exam questions or guaranteed readiness. |
| Course-change impact | Code-confirmed changes and affected records; human relevance/unsupported-impact cases; current access to any compared evidence; missing previous versions and unrelated changes; no duplicate alerts or unconfirmed task writes. |
| Explicit cross-course connections | Two deliberately selected owned courses; separate attribution and assumptions; reviewed versus tentative mapping; foreign/hidden/unselected/withdrawn exclusion; ordinary single-course regressions and human semantic relevance. |
| Editable student memory | Inspectable provenance/why selected; fact/preference/hypothesis distinctions; correction/exclusion propagation, replay, export/deletion; no corruption of canonical instructor facts/grades or stale derived labels. |

## Release gates

- **M1:** independent human source/question/key review; repeated manual student workflows; exact hosted sign-in/expiry/two-account checks; private originals and source withdrawal; worker registration/signatures/events/reconciliation; budgets/load and failure recovery; manual accessibility; durable cleanup and provider/backup/identity retention acceptance. Source configuration and synthetic cascade/restore tests cannot prove these.
- **Dependencies:** SOT-M1-008 remains open for the supported SDK/schema and Google-auth paths. The publication audit records two high/five moderate propagated entries after compatible fixes. [Dependency record](review/DEPENDENCY-REVIEW-20261129.md).
- **M2/M3:** independently review evidence and teaching/diagnosis contracts before adaptive rollout. Current M2 plumbing is locally complete; a score, grade or wrong answer alone cannot establish a misconception or learning gain.
- **M4:** review assistance, difficulty, independence and delay semantics before personalization claims.
- **M5/M6:** authorized participants, measured independent outcomes, monitored rollout and rollback for the declared supported scope.

The [human/hosted action list](review/M1-M2-USER-ACTIONS.md), [lifecycle evidence](operations/ACCOUNT-LIFECYCLE-EVIDENCE.md), [content checklist](review/SHOWCASE-REVIEW-CHECKLIST.md) and [research evaluation](features/study-buddy/STUDY-BUDDY-RESEARCH-EVALUATION.md) define deeper review. No document authorizes deployment, a hosted migration/configuration change, participant recruitment or paid provider evaluation; use applicable conversation authorization for an external action.
