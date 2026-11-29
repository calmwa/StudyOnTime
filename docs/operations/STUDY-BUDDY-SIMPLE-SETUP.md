# Study Buddy: your remaining setup

Prepared September 28, 2026. Use this for a private test deployment, not the live student website.

## October 28 update: staging needs a confirmed target

The staging target has been repaired: the new `studyontime_staging` database is reachable over verified TLS on the existing running service, and its dedicated user is restricted to that database. Production access is denied. All 21 migrations have now been applied and their stored checksums match the committed SQL files. The schema has 33 tables and no application users or practice records. Private storage upload/read/download/access checks also pass; the disposable object was removed. A protected preview is deployed in the separate Vercel project `studyontime-staging`: https://studyontime-staging-892mk45on-calmwa.vercel.app . The URL is saved privately as `STUDY_STAGING_URL`. Owner sign-in, five-course sync, owner-only review configuration and hosted Inngest registration are verified. Study Buddy, material imports and Knowledge Mirror are enabled only in this staging Preview. Two course imports completed with 55 ready PDFs/691 readable pages. Semantic indexing, course extraction automation and background Canvas sync remain off; paid extraction evaluation awaits the owner's pending decision. Production is unchanged.

Confirm the active database/service and protected staging app URL before migrations or deployment. Update the private staging file with the confirmed target and authenticated staging owner's ID; the local development identity must not be assumed to exist in staging. Set `STUDY_STAGING_URL` to the HTTPS app origin. Keep credentials out of chat and Git. Then rerun `npm run check:study:readiness -- --staging-config`. Release switches remain off.

## September 30 historical update

The staging database, Clerk fields and R2 fields are filled. The database points to a separate server/database, and storage uses a different bucket from production. All 14 migrations have been applied to staging. Hosted database accounting checks and R2 upload/private-read/signed-download/unsigned-access checks passed; synthetic user and object were removed. Clerk key format was checked, but browser sign-in still needs the preview URL.

The staging database URL was adjusted to verified TLS using the existing trusted Aiven CA. No new certificate download is needed. macOS Prisma migration TLS failed; the Linux/Docker migration path succeeded. Future staging migration commands are `npm run db:deploy:docker -- --study-staging` and `npm run db:deploy:docker -- --study-staging --status`. Set `DOCKER_BINARY` to the Docker executable path if it is not on PATH. The helper rejects targets matching the other local environment files.

At that time, the next steps were Vercel Preview and Inngest registration. Reconfirm infrastructure using the October 28 gate before following those steps. All release switches remain off and production is unchanged.

## Already done

- Checked the credentials in `.env.production.local`: Inngest authentication works; Upstash is a 1536-dimensional cosine index and currently reports zero vectors.
- Created **`.env.study-staging.local`** in the project root. It is private, Git-ignored and readable only by your local user.
- Copied your OpenAI, Inngest and Upstash settings into that file. Generated separate session/encryption secrets.
- Added test reservation budgets: $0.25 per student per day and $5 total per day. These are conservative operating limits, not subscription prices or exact invoice caps.
- Added rates for your existing `gpt-5-nano` and `text-embedding-3-small` models. Verified against [OpenAI GPT-5 nano pricing](https://developers.openai.com/api/docs/models/gpt-5-nano) and [embedding pricing](https://developers.openai.com/api/docs/models/text-embedding-3-small). Recheck rates when changing models.
- Kept Study Buddy switches off. Your production file and live deployment were not changed.

## Do these three things first

Open `.env.study-staging.local` in your editor. Fill only its blank database, Clerk and storage values; keep secrets out of chat and Git.

### 1. Aiven: add a test database

Create a new database such as `academic_copilot_staging` in your MySQL service. Use a database user restricted to that database if your service permits it. A separate database can use the existing service; you do not necessarily need a second paid service.

Put its connection URL into `DATABASE_URL`. The database name at the end must be the new staging database. Keep verified TLS (`sslaccept=strict`) and the required CA certificate settings. Do not copy the live database URL unchanged.

### 2. Cloudflare R2: add a private test bucket

Create a bucket such as `academic-copilot-staging`, with public access disabled. Create S3-compatible credentials scoped to that bucket, with object read/write permission.

Fill these fields:

```text
S3_ENDPOINT
S3_BUCKET
S3_ACCESS_KEY_ID
S3_SECRET_ACCESS_KEY
```

`S3_REGION=auto` and `STORAGE_PROVIDER=s3` are already set.

### 3. Clerk: add test sign-in keys

Use a development/test Clerk instance for staging. Fill its matching keys:

```text
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
CLERK_SECRET_KEY
```

Configure that instance for the eventual preview hostname as needed. Do not replace the live site's Clerk keys.

**Once those blanks are filled, tell me “staging file is ready.”** I can check the configuration, verify database separation, and apply/test the migrations against that staging database. Do not run the normal production deployment as a shortcut.

## Then connect the hosted preview

### 4. Vercel: configure a branch-specific preview

Use the existing Vercel project's **Preview** environment, scoped to the Study Buddy development branch. Add the variables from `.env.study-staging.local` there. Keep Production variables unchanged. The private file is not loaded automatically by Vercel, and `NODE_ENV=staging` should not be used.

The staging database must be migrated before testing. The project's normal Preview build deliberately skips automatic migrations. The current Study Buddy changes must also be included in the deployed branch; a deployment of an older commit will not include them.

After staging infrastructure and migrations are verified, set these **only in that preview** and rebuild:

```text
NEXT_PUBLIC_STUDY_BUDDY_ENABLED=true
STUDY_IMPORTS_ENABLED=true
STUDY_SEMANTIC_ENABLED=true
```

Leave `INNGEST_DEV` and `AUTH_DEV_USER_ID` empty. Keep the preview protected and share its URL with me. Branch-scoped variables and preview deployments are described in [Vercel's environment guide](https://vercel.com/docs/environment-variables/manage-across-environments).

### 5. Inngest: connect the preview URL

The current credentials authenticate, but the environment returned no registered apps. You do not need to recreate keys if this is the environment you want to reserve for staging. If these keys belong to an environment used by other live applications, create/use a separate staging environment and replace both keys together in the staging file and Vercel Preview.

In Inngest, select the matching environment and sync an app with:

```text
https://YOUR-PREVIEW-HOST/api/inngest
```

Expected app ID: `academic-copilot-study`. Verify these five functions are registered (the SDK may also list failure handlers):

- `study-course-materials`
- `study-import-reconciliation`
- `study-document-index`
- `study-index-reconciliation`
- `study-usage-reconciliation`

If Vercel protection blocks Inngest, configure **Protection Bypass for Automation** and add its secret to the Inngest Vercel integration's deployment-protection settings. Keep that secret private. Follow [Inngest's Vercel setup](https://www.inngest.com/docs/deploy/vercel) and [Vercel's automation bypass instructions](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation).

### 6. Connect one real course

Sign into the preview, connect your Canvas account in Settings and sync one course. In Study Buddy, enable its material imports. Start with an assignment and a small text-based PDF under 4 MB. Keep a few questions with known answers ready so we can compare citations, units and calculations.

The existing empty Upstash index can be reserved for staging; no additional index is required now. If it is already allocated to another live app, use a separate 1536-dimensional cosine index and replace the two staging Vector settings.

## Quick check

From the project folder:

```sh
npm run check:study:readiness -- --staging-config
```

This reads the staging file explicitly, checks database separation, strict TLS configuration and DNS, requires a distinct HTTPS app origin and owner identity, validates operating budget/model-rate settings and performs read-only Inngest/Vector metadata requests. It never applies migrations, registers apps or calls an AI model. Missing fields or an unregistered app produce a nonzero exit code; that is expected before setup is complete. DNS resolution does not prove database access, and a configured URL or owner ID does not prove deployment health or authenticated ownership. Bucket permissions and deployed worker execution need separate validation.

This workspace is now linked to the separate `studyontime-staging` Vercel project, with 35 Preview variables and no Production variables. The live `canvas-update` project remains separate. Vercel CLI is authenticated and its MCP connection has OAuth; newly installed plugin tools may require a session reload. Clerk sign-in and hosted Inngest registration/execution still need validation.

**Release remains blocked by answer-quality issues.** Staging lets us fix and evaluate them; creating the preview is not approval to enable Study Buddy on the live site.
