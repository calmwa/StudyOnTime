# Study Buddy operating budgets

September 27, 2026. Local implementation; Study Buddy remains off in production. This is not student billing or a release approval.

## Behavior

Before a covered provider call, the application atomically reserves an estimated USD amount against both a per-student and a site-wide UTC-day budget. Integer microdollars avoid floating-point balance comparisons. Reservations and usage intent are committed in the same transaction. MySQL locks budget rows in a fixed order; SQLite uses the existing immediate admission transaction. An unsuccessful admission rolls back its budget changes.

Reservations use the exact configured model's input/output rates, the request's UTF-8 byte length plus 4,096 units of framing allowance, and its output limit. The workspace caps output at 1,600 tokens; legacy query/quiz routes retain their 4,096-token cap; embeddings reserve zero output. This deliberately conservative input estimate is not an exact tokenizer count. Review it against representative material before paid release.

All reservations remain counted for the admission UTC day, including successful, rejected, failed and interrupted calls. Known usage is separately priced with the snapshotted rates and stored as an estimate. Unused reservation amounts are not currently returned, even when known usage is lower. Missing usage stays null, never zero. This limits utilization conservatively; it is not a completed allowance-settlement or billing system.

The anonymous site aggregate survives account deletion, preventing deletion from erasing the site's reserved spend. Per-user budget rows and detailed usage cascade with account deletion. Old day buckets are not reused. Historical retention cleanup is still outstanding.

Covered paths: assignment Study Buddy answers and follow-ups, query/index embeddings, and legacy Study Buddy query/quiz generation when monetary controls are enabled. Legacy routes retain their deterministic fallbacks when a provider call is denied. The existing shared AI request limits and Study Buddy concurrency/day limits also apply. Assignment/announcement/policy summaries, general chat and syllabus features are unchanged and are **outside this budget**. R2, Inngest, Upstash, Vercel, database costs, taxes and other provider charges are outside it too.

## Required configuration before staging

Apply and validate the earlier Study Buddy migrations plus `20260927010000_study_cost_budgets` in isolated MySQL staging. This migration adds reservation/estimated-cost/rate-snapshot fields to usage and creates daily budget rows. It has not been applied to hosted data during this work.

- `STUDY_COST_CONTROLS_ENABLED=true` opts local development into controls. Controls are mandatory for Study Buddy provider calls in production; setting this flag false does not bypass them there.
- `STUDY_USER_DAILY_USD` and `STUDY_SITE_DAILY_USD` must be explicit positive decimal USD amounts. Up to six decimal places and $1,000 per configured budget are supported in this preview. No defaults are silently selected.
- `STUDY_MODEL_RATES_JSON` maps exact `openai:<model>` names to `input` and `output` USD prices **per one million tokens**. Every configured answer/embedding model must be present. Unknown prices, invalid budgets, or a non-OpenAI provider block the covered call when controls are active. This first price/reservation path supports OpenAI text calls only.

For illustration only, not approved operating limits:

```dotenv
STUDY_COST_CONTROLS_ENABLED=true
STUDY_USER_DAILY_USD=0.25
STUDY_SITE_DAILY_USD=5.00
STUDY_MODEL_RATES_JSON={"openai:gpt-5-nano":{"input":"0.05","output":"0.40"},"openai:text-embedding-3-small":{"input":"0.02","output":"0"}}
```

These example model rates were checked against the official [GPT-5 nano page](https://developers.openai.com/api/docs/models/gpt-5-nano) and [embedding model page](https://developers.openai.com/api/docs/models/text-embedding-3-small). Recheck [current pricing](https://developers.openai.com/api/docs/pricing) for the model, account and service tier before configuring. Cached-input discounts are not applied; reported input is estimated at the configured full input rate. No model defaults were changed.

Do not enable Study Buddy in production as part of this setup. No private environment files or live budgets were changed.

## Limits of the evidence

Tests use fictional rates, controlled provider responses and real temporary SQLite. They verify successful budgeted answers, user/site cap denial, concurrent admission, rollback, retained reservations after failure/interruption, immutable rate snapshots, Unicode input accounting, account deletion, unpriced-model rejection, legacy-route coverage, and no provider call after denial. They do not establish hosted MySQL lock behavior, real invoice totals, or safe final commercial allowances.

These are caps on configured estimated reservations, not guarantees that actual invoices stay below a number. Incorrect/stale rates, provider changes, differing tokenization, unexpected usage, service-tier changes and uncovered features can change actual costs. Known-cost settlement/refunds, provider-error usage reconciliation, overrun alerts and invoice reconciliation remain required before billing students.

## Disposable MySQL validation

Run `npm run check:study:mysql` with Docker Desktop running. This creates a new MySQL 8.4 container on a random loopback port, applies the full migration history, repeats deployment to check idempotence, checks migration status, and runs independent-process admission tests. It uses synthetic users and rates without provider calls. It accepts no application database URL, excludes inherited service credentials, and runs Prisma from a temporary directory containing only the schema/migration history so project environment files are not loaded. Cleanup removes the container and its anonymous volume; the downloaded image remains cached.

The suite checks same-student concurrency, repeated cross-student site-budget races, denied admission rollback, tenant-isolated usage recording, interrupted attempts with late token reporting, immutable rate snapshots, and anonymous site reservations surviving account deletion. This is local MySQL evidence, not proof of hosted configuration, worker execution, invoice accuracy or student-facing answer quality.

MySQL can deadlock when competing transactions reserve budget. Admission now retries at most twice after a database-confirmed rollback (`P2034` or raw MySQL deadlock 1213). Each retry rechecks limits and creates the reservation/usage record together. No AI call occurs inside these transactions. Ambiguous network failures are not retried.

## Received usage on failed outputs

September 27 update: incomplete/failed OpenAI response objects, completed responses without text, and malformed embedding payloads now carry validated reported counters into failed Study Buddy ledger records. Invalid or absent counters remain null independently. Partial generated text and provider error bodies are not copied into these errors or persisted in the ledger. HTTP errors without usage and transport timeouts remain unknown, and database write failures can still prevent capture. Full operating reservations remain held; this is not invoice reconciliation or a refund mechanism.

Response status and usage fields follow the [official OpenAI Responses API reference](https://developers.openai.com/api/reference/typescript/resources/beta/subresources/responses/methods/create).
