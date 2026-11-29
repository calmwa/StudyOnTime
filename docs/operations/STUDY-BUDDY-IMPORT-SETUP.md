# Study Buddy background import setup

September 24, 2026. Local preview only; Study Buddy remains disabled in production. This guide does not authorize deployment or hosted migrations.

## What is working locally

Opt-in course discovery, bounded text-PDF processing, exact page extraction, source statuses, unchanged-file skipping, retryable steps and stale-run recovery. A queued run can be replaced after one hour; an abandoned running job after six hours. Superseded workers cannot write after a replacement run or opt-out. Failed imports require an explicit retry.

Access checks cover the workspace, PDF viewer, legacy retrieval, document downloads, policy sources and raw-document exports. Disabling imports, disconnecting Canvas, changing schools or detecting revoked access excludes imported sources. Temporary listing failures preserve previously usable sources; a successful empty listing withdraws them.

## Local setup

Use two terminals, following the [Inngest local development guide](https://www.inngest.com/docs/local-development):

```sh
# Application, isolated local SQLite/storage/authentication (port 3001)
NEXT_PUBLIC_STUDY_BUDDY_ENABLED=true STUDY_IMPORTS_ENABLED=true INNGEST_DEV=1 npm run dev:local
```

```sh
# Local job server; connect only to this local application
npx --ignore-scripts=false inngest-cli@latest dev --no-discovery -u http://127.0.0.1:3001/api/inngest
```

Use Settings to connect your own Canvas account and sync courses before enabling imports for a course in Study Buddy. The local launcher uses optional local Ollama for answers, not hosted OpenAI credentials. Import processing itself does not call an LLM. Do not put Canvas credentials in job events; workers read the current encrypted connection on the server.

The local Inngest server does not require cloud keys. Keep development services local and stop both when finished.

## Hosted prerequisites — not yet enabled

- `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`: now configured in the inspected production environment files. Signing-key authentication and synthetic event delivery passed, but the authenticated environment has no registered apps. Register the app's `/api/inngest` endpoint in an isolated staging environment when ready. Never use `INNGEST_DEV=1` for hosted production.
- Database settings exist, but the two Study Buddy migrations have not been applied to hosted MySQL in this work. Validate them in an isolated staging database first.
- Storage settings exist. The live service check passed upload, signed download, content comparison, rejection of unsigned access and deletion of its disposable object. This does not validate every R2 bucket/public-domain setting.
- OpenAI settings exist and a small live response passed. This does not validate all course questions or establish a cost allowance.
- A connected Canvas account needs permission to list and download course files. Tests using controlled Canvas responses do not prove school-specific access.

Keep `NEXT_PUBLIC_STUDY_BUDDY_ENABLED` and `STUDY_IMPORTS_ENABLED` off on the live site pending release checks.

## Remaining limitations

The preview imports at most 100 relevant files per course listing and text PDFs up to 4 MB each. PPTX conversion, OCR, diagram interpretation, large decks and assignment/module reference discovery are unfinished. Semantic indexing now has an optional tested preview, described below. External download hosts and redirects are rejected; real Canvas download behavior needs compatibility testing before broad availability.

A complete usage/storage allowance, cleanup reconciliation for crash-orphaned objects, hosted MySQL import tests, and a real Canvas → Inngest → storage → viewer check remain required. Previous versions are inaccessible to retrieval but retained in storage until account deletion; a bounded retention policy remains to be implemented.

## Optional semantic preview

`STUDY_SEMANTIC_ENABLED=true` enables background embedding and hybrid retrieval when Study Buddy, OpenAI and Upstash credentials are configured. Keep it off in production. Use a dedicated staging index with cosine similarity and 1,536 dimensions; the application generates `text-embedding-3-small` vectors explicitly. The local demo launcher intentionally clears OpenAI credentials, so it exercises lexical/offline behavior. The standalone `npx tsx scripts/check-study-semantic.ts` diagnostic loads production provider settings but uses only disposable synthetic records and a temporary SQLite database, then deletes its unique Vector namespace.

Imports and uploads enqueue `study/document.index.requested`; reconciliation finds eligible unindexed documents every five minutes. Per-document concurrency, deterministic IDs and content manifests avoid re-embedding successful unchanged sources. After worker retries are exhausted, a failed marker stops automatic reconciliation for that document; a deliberate new document-index event retries it. Students can now open **PDF search preparation** in Sources, inspect status, and retry a failed PDF. The retry endpoint claims the failed document once and sends a unique event. Delivery outages remain queued for reconciliation; keyword search stays available.

Queries embed only the bounded question, filter by user namespace, course and selected source versions, and hydrate IDs from authorized database chunks. Provider errors fall back to lexical retrieval. Account deletion attempts namespace deletion before removing database records; a provider failure leaves deletion retryable. Obsolete versions are excluded from search but still require a retention/cleanup job. See the [latest check log](../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md) for evidence and unresolved release work.

## Usage ledger prerequisite

The additional `20260925000000_study_usage` migration must be applied and validated in isolated MySQL staging before enabling the new provider-attempt ledger. Local SQLite initializes it automatically. The workspace and semantic embedding paths persist an attempt before generation/embedding; a ledger database failure prevents starting that call. This records metadata and reported tokens, not student charges or a dollar-denominated allowance. Existing workspace/import migrations are still required. No hosted migrations were applied during implementation.

## Preview admission and cleanup

Before staging the September 27 changes, also apply `20260927000000_study_usage_reconciliation` (status/time index). Preview limits are two active provider attempts per student, 60 answer attempts and 200 embedding calls per UTC day. Index/query embeddings share that allowance; successful, failed and interrupted attempts all count. These limits are not billing credits or a dollar budget.

The signed Inngest endpoint now includes `study-usage-reconciliation`, scheduled every five minutes. Each run marks up to 100 attempts older than ten minutes interrupted, preserving usage and never replaying calls. Per-student admission also performs lazy recovery, so a missing cron does not leave the student indefinitely blocked by old attempts. Validate tenant-row locking and cron behavior in isolated MySQL/Inngest staging before release.

## Monetary budget prerequisite

The latest worker/workspace paths also require the additive `20260927010000_study_cost_budgets` migration and explicit operating budgets/model rates before production Study Buddy can make provider calls. Follow [cost-control setup](STUDY-BUDDY-COST-CONTROLS.md) in isolated staging; do not enable the live release switch. Local controls remain opt-in, and ordinary local demo/provider diagnostics do not automatically validate monetary admission.

## September 27 validation update

The full migration history now passes on disposable local MySQL, including repeat deployment and independent-process admission races. A real local Inngest execution also passes event → synthetic Canvas PDF → extraction → authenticated source access. Hosted execution remains unverified: the latest authenticated app-list returned no app records, and no staging URL was supplied. Required operating budget/rate settings are absent from inspected configuration. See [release validation](STUDY-BUDDY-RELEASE-VALIDATION.md) for reproducible checks, current model-quality failures and the remaining real-course/hosted gates.
