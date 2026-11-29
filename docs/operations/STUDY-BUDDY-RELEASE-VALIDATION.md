# Study Buddy release validation

September 27, 2026. Production remains disabled. This is the remaining validation process, not authorization to release.

## Current evidence

- Disposable MySQL migration history, repeat deployment and cross-process budget races passed.
- A real local Inngest server delivered an event through the production import function, PDF extraction, private local storage and authenticated source viewing. Canvas responses were synthetic. This does not prove school access, hosted signatures, hosted persistence or indexing in the same job run.
- Live OpenAI/Upstash semantic diagnostic: 39/40 expected passages in the top three; all ten unrelated questions returned no passages. 704 reported embedding tokens for that successful run. Temporary Vector namespace deleted.
- Inngest's authenticated app-list returned no app records in the inspected environment. Vector metadata verified 1536 dimensions and cosine similarity. Event/signing keys exist; their presence does not prove event delivery and worker registration share the same environment.
- Student/site operating budgets and model-rate configuration are absent from inspected environment settings. No private settings were changed.
- **Tutoring quality did not pass.** In fresh live runs, a follow-up quoted a prior generated answer, another emitted malformed JSON, and a worked example altered its source quotation and calculated 2.5 / 0.000008 as 312,500,000 instead of 312,500. Exact-quotation validation rejected the unsupported examples; the schema now constrains JSON shape. Neither schema validation nor exact quotations establish arithmetic or explanation accuracy. A supported explanation also failed to give the requested three practical steps.

## Reproducible checks

```sh
npm run check:study:mysql
npm run check:study:readiness -- --production-config
# Set to the absolute path of the installed Inngest CLI binary:
STUDY_INNGEST_CLI=/absolute/path/to/inngest npm run check:study:worker
npx tsx scripts/check-study-semantic.ts
npm run check:study -- --production-config --tutoring
```

Readiness is read-only and exits nonzero for missing prerequisites. Worker testing uses a temporary database, synthetic Canvas responses, private local files and a loopback Inngest server, then cleans them up. It neither registers a hosted app nor calls paid providers. Semantic/tutoring diagnostics make real provider calls using synthetic content. Do not interpret repeated attempts until one succeeds as a quality pass; retain failures and evaluate a fixed question set.

## Hosted pipeline: inputs still required

Provide an isolated staging deployment and database/storage configuration; keep the live release switch off. Apply the already locally validated migrations to staging, set explicit budget amounts and current exact-model rates, and connect an Inngest staging environment. Register its `/api/inngest` endpoint and confirm all five functions, signing checks, event handling and reconciliation schedules. App registration enables scheduled processing, so use only isolated staging data.

Connect an authorized Canvas account in staging and opt in one course. Check an accessible PDF import, page accuracy, unchanged resync, updated file, revoked/deleted file, failed download, retry and cancellation. Check the resulting index and selected-source query, plus the original PDF viewer. Capture event/run IDs and outcomes without saving credentials or signed URLs in planning documents.

No staging deployment or real course files were supplied during this batch; hosted migration/registration and real-course checks remain pending.

## Fixed real-course evaluation

Use student-provided files and assignment instructions with a human-reviewed answer key. Start with 50 questions across at least two courses: 20 factual/source-location questions, 10 multipart assignment questions, 10 follow-ups/examples and 10 unanswerable/conflicting cases. Include equations, units and diagrams that text extraction cannot interpret. Keep the source file version and actual PDF page, which may differ from printed slide numbers.

For each case record: case ID; course/assignment; selected files and hashes; question or follow-up; expected answer/status; expected source page and quotation; expected arithmetic/units if applicable; actual answer; latency; reported input/output tokens; reservation and estimated cost; citation resolution; and human pass/fail with reason. Store private course content and detailed answers outside Git (for example `.local-test/study-evaluation/`), with only aggregate results in planning documents.

Do not use another unreviewed model's judgment as the answer key. Require correct evidence, no invented assignment requirements, reliable abstention and accurate arithmetic before release. The latest failures require a deliberate solution for quantitative examples (such as verified calculations with explicit units), followed by evaluation across the fixed set. No claim of solved arithmetic verification is made here.

## Accounting boundaries

Failed/incomplete OpenAI responses and malformed embedding payloads now retain any validated token counts that were received. Partial text is never displayed or persisted by this error path. Missing/malformed usage, network timeouts and HTTP errors without usage remain unknown. Operating reservations stay held; this does not reconcile provider invoices or implement student billing/refunds.
