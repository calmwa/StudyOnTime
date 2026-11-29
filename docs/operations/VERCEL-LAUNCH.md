# Canvas CoursePilot — Vercel launch guide

Reviewed September 14, 2026 against this repository and official provider documentation. This guide does not publish the app or change your external accounts.

## 1. Choose the production identity

Use **Canvas CoursePilot** as the product name and `canvas-coursepilot` as the Vercel project name. Your GitHub repository can keep its current name. Choose a domain you own; `canvascoursepilot.com` is only an example and its availability has not been checked.

Vercel supplies a generated `.vercel.app` address, but this app's production Clerk setup requires a domain you control. Register through Vercel or another registrar. You can use the apex domain or a subdomain such as `app.yourdomain.com`; use the same hostname in Clerk and Vercel.

Sources: [Vercel domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain), [Clerk on Vercel](https://clerk.com/docs/guides/development/deployment/vercel).

## 2. Prepare the accounts and services

You need GitHub, Vercel, Clerk, hosted MySQL, private S3-compatible storage, and an OpenAI API key. The project already has Aiven MySQL and Cloudflare R2 integration code. Existing service accounts may be reused; a separate database/bucket for production keeps test records out of real accounts.

Use a Vercel plan suitable for the app's use: Hobby is restricted to personal, non-commercial use. Check current plans if operating commercially. Configure spending/usage alerts for Vercel, the database, storage, Clerk, and OpenAI as appropriate.

Sources: [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Vercel pricing](https://vercel.com/pricing).

## 3. Configure MySQL

Use the intended production MySQL database. Record the hostname, port, database name, username, password, and CA certificate. The repository uses MySQL; a PostgreSQL URL is not interchangeable.

For the existing Aiven CA:

```text
mysql://USER:URL_ENCODED_PASSWORD@HOST:PORT/DATABASE?sslcert=certs/aiven-ca.pem&sslaccept=strict
```

Replace every placeholder. URL-encode special characters in the username/password. Keep `prisma/certs/aiven-ca.pem` in Git; it is a public CA certificate, not a private key. Replace it with your service's public CA if changing services, and adjust `sslcert` accordingly. The application bundles these certificates through next.config.js.

Confirm the service is running, configure provider networking so Vercel can connect, and enable database backups. Do not replace the production database with the local demo SQLite file.

## 4. Configure private R2 storage

In Cloudflare, open R2, create/select a production bucket, then create S3 credentials with **Object Read & Write**, restricted to that bucket. Record the Access Key ID and Secret Access Key. Use the S3 endpoint shown by Cloudflare, usually `https://ACCOUNT_ID.r2.cloudflarestorage.com`, and `S3_REGION=auto`.

Keep bucket public access, public development URLs, and public custom domains disabled. The app provides authorized downloads. The R2 S3 Secret Access Key is different from a general Cloudflare API token. No browser CORS configuration is required for the current server-mediated upload flow.

Source: [Cloudflare R2 S3 setup](https://developers.cloudflare.com/r2/get-started/s3/).

## 5. Configure production Clerk

In Clerk, create/select this app's production instance and set the chosen application domain. Configure the sign-in methods you intend students to use. If enabling social sign-in, finish the provider credentials and redirect settings requested by Clerk.

Add the exact DNS records Clerk provides through the domain's authoritative DNS provider. Wait for verification and complete the Clerk production checklist. Copy `pk_live_...` and `sk_live_...` from the same production instance.

Development users do not automatically become production users. You will need to sign up/sign in to the production instance and reconnect your personal Canvas account there. Each student must connect their own Canvas token through the app; do not configure your personal Canvas token as a shared Vercel environment variable.

Source: [Clerk deployment guide for Vercel](https://clerk.com/docs/guides/development/deployment/vercel).

## 6. Configure OpenAI and application secrets

Create a project API key in the OpenAI platform and enable the project's required API billing/quota. Set `AI_PROVIDER=openai`, `OPENAI_API_KEY` to your private key, and optionally `OPENAI_MODEL` (default: `gpt-4.1-mini`). The key stays on the server; never put it in a `NEXT_PUBLIC_` variable. The app calls the Responses API with `store: false`, a 4,096 output-token ceiling, and a 30-second provider timeout inside a 60-second AI route execution budget. It does not upload documents to an OpenAI file/vector store; relevant text is sent with each AI request.

Set these values in `.env.production.local` for checks and in Vercel's **Production** environment for deployment. Run `npm run check:ai -- --production` to send a short synthetic test prompt. For normal development, use `.env.local` and `npm run dev`; `npm run dev:local` intentionally uses isolated local Ollama and disables hosted keys. Existing Gemini variables are not needed for OpenAI and do not enable a fallback to Gemini.

For a brand-new production installation, generate two different secrets locally, running this command twice:

```sh
openssl rand -hex 32
```

Use one for `AUTH_SESSION_SECRET` and the other for `ENCRYPTION_SECRET`, and store them securely. If reusing a database that already contains encrypted Canvas tokens, preserve its existing encryption secret. Randomly replacing that secret makes those tokens unreadable.

Sources: [OpenAI text generation](https://developers.openai.com/api/docs/guides/text), [GPT-4.1 Mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini).

## 7. Push the finished code to GitHub

Review `git status --short` and your changes. Commit the renamed app, notification routes/library/tests, and all required Prisma migrations, then push the branch you intend Vercel to deploy. GitHub Desktop's Changes → Commit → Push origin flow is sufficient.

Do not commit `.env` files, `.local-test`, SQLite databases, database backups, uploaded course documents, tokens, or private keys. A private repository works with Vercel; grant its GitHub integration access to that repository.

## 8. Import into Vercel

In Vercel, select Add New → Project → Import Git Repository. Connect GitHub, select the repository, and use:

| Setting | Value |
|---|---|
| Project name | `canvas-coursepilot` |
| Framework | Next.js |
| Root directory | Directory containing package.json; repository root if the app is there |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | Leave Next.js default; do not select `out` |
| Node.js | 22.x |
| Production branch | The branch containing the finished code |

The repository's vercel.json already sets the framework/install/build commands. Do not use `npm run dev:local`, SQLite, or a custom long-running localhost command for deployment. Select a function region near the database if available in your project settings.

Sources: [Git deployments](https://vercel.com/docs/git), [Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

## 9. Set Vercel environment variables before deploying

Add each key separately in the import form or Project → Settings → Environment Variables. Select **Production**. Enter raw values without surrounding quotes.

| Variable | Production value |
|---|---|
| `DATABASE_URL` | Verified-TLS MySQL URL from step 3 |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `pk_live_...` |
| `CLERK_SECRET_KEY` | Matching `sk_live_...` |
| `AUTH_SESSION_SECRET` | Unique secret of at least 32 characters |
| `ENCRYPTION_SECRET` | Different persistent secret of at least 32 characters |
| `STORAGE_PROVIDER` | `s3` |
| `S3_ENDPOINT` | Your R2/S3 HTTPS endpoint |
| `S3_BUCKET` | Exact production bucket name |
| `S3_ACCESS_KEY_ID` | Bucket-scoped S3 Access Key ID |
| `S3_SECRET_ACCESS_KEY` | Matching S3 Secret Access Key |
| `S3_REGION` | `auto` for R2; your region for AWS S3 |
| `AI_PROVIDER` | `openai` |
| `OPENAI_API_KEY` | Your private OpenAI project API key |
| `OPENAI_MODEL` | `gpt-4.1-mini`, or an optional Responses-compatible text model |
| `BACKGROUND_SYNC_ENABLED` | `false` |

Leave `AUTH_DEV_USER_ID`, `LOCAL_DEV_MODE`, and `SQLITE_PATH` unset. Vercel manages `NODE_ENV` and `VERCEL_ENV`; do not override them. CRON_SECRET/JOB_WORKER_SECRET are unnecessary while background sync is disabled. Only Clerk's publishable key belongs under NEXT_PUBLIC_; do not make server secrets public.

Use separate Preview credentials/database/storage for preview deployments. Development Clerk keys can work on preview `.vercel.app` URLs; do not point previews at the production database. Environment changes apply to subsequent deployments, so redeploy after changing a value.

Source: [Vercel environment variables](https://vercel.com/docs/environment-variables).

## 10. Apply database migrations and run checks

For the existing Mac workflow, put the intended production variables in the ignored `.env.production.local` file at the project root. Explicit shell environment variables override that file, so use a clean terminal and ensure old DATABASE_URL values are not exported.

Open Terminal in the repository. On this Mac, if npm resolves to the broken Python wrapper, run `export PATH="/usr/local/bin:$PATH"` first. Use Node 22 and run:

```sh
npm ci
npm run check:deployment
npm run check:database -- --production
```

Start Docker Desktop. This repository documents a native macOS Prisma/Aiven certificate issue; its Linux migration helper is the established workaround:

```sh
npm run db:deploy:docker -- --production --status
npm run db:deploy:docker -- --production
npm run db:deploy:docker -- --production --status
```

These commands use `.env.production.local` and apply the committed migrations to that database. If using a Linux release runner with the correct DATABASE_URL already supplied, `npm run db:deploy` is the standard alternative. Never use `migrate dev`, `migrate reset`, or a database reset against production.

Then run:

```sh
npm run check:database -- --production
npm run check:clerk -- --production
npm run check:services -- --production
npm run typecheck
npm test
npm run test:integration
npm run test:browser:local
npm run lint
npm run build
```

The service check uploads/deletes a disposable storage object and makes an AI request. The normal build invokes `scripts/deploy-production-db.cjs`; `VERCEL_ENV=production` runs committed Prisma migrations before compilation and stops on failure, while previews skip that migration hook. For source review, use `npm run check:ci:build` to compile in isolation without hosted hooks. The production guard rejects missing/insecure deployment configuration on Vercel. A conditional hosted integration test may report SKIP; that is not a successful hosted workflow check.

Source: [Prisma migrate deploy](https://docs.prisma.io/docs/cli/migrate/deploy).

## 11. Deploy and connect the domain

Click Deploy in Vercel. If an earlier attempt failed while you were configuring services, redeploy after fixing the environment. Check build logs until the deployment reaches Ready.

Open Project → Settings → Domains, add the hostname chosen for Clerk, and configure the exact DNS records Vercel displays at the authoritative DNS provider. Choose your canonical hostname and redirect the other variant if using both apex and www. Wait for domain verification and HTTPS certificate readiness. Keep Clerk's separate records in place.

If Vercel's import flow requires an initial deployment before you can finish the domain setup, use the created project to finish DNS/environment configuration and then redeploy; a failed initial build does not require recreating the repository.

For public student access, make sure Vercel Deployment Protection does not require Vercel team membership on the production domain. Keep preview protection if desired. Clerk should still require students to authenticate for their personal data.

Sources: [Vercel domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain), [Deployment protection](https://vercel.com/docs/deployment-protection).

## 12. Verify production before sharing widely

Use the custom domain in an incognito window, then a separate browser/profile for a second account:

- Page branding says Canvas CoursePilot; no Vercel team-login screen blocks public access.
- Sign-up, sign-in, sign-out, and session expiry work.
- A new account has no personal courses or demo data belonging to someone else.
- Each user can connect their own school/token, select courses, and sync.
- Compare names, deadlines/time zones, scores, submitted/excused status, and unspecified versus zero points with Canvas.
- Open an assignment through both timelines and its Canvas link.
- Test a small PDF/text upload, authorized download, AI response, and account data controls.
- Enable notification preferences. Verify a genuinely eligible reminder and a new announcement after sync; assignment reminders stop after submission/deadline.
- Confirm neither account can access the other's courses, files, tasks, or inbox.
- Test mobile navigation and modal scrolling.

Inspect Vercel runtime logs while testing. A successful build alone does not verify these behaviors. Avoid logging tokens or course-file contents.

## 13. Know the launch limits and update process

User uploads are capped at 4 MB in this app, below Vercel's 4.5 MB function payload limit. Larger direct uploads need a different upload flow. Notifications currently arrive only in-app while the site is open; there is no email or browser-push delivery. Background sync remains off until its authenticated scheduler is configured. Local demo data and preferences do not automatically transfer to Clerk production users. Reconnect and resync your own Canvas account after signing into production.

The policy snapshots gathered for the local account do not automatically migrate into a new production account. Canvas syllabus-body sync refreshes that source; linked PDF/external-page policy material may require importing/reviewing again. Do not infer late-work eligibility when no confirmed policy is available.

For updates: test → apply any new compatible database migrations → push the production branch → inspect Vercel deployment/runtime logs → verify the affected flows. Environment-only changes require redeployment. Keep database backups; reverting a Vercel deployment does not undo database migrations.

Source: [Vercel function limits](https://vercel.com/docs/functions/limitations).

Before broad public promotion, also provide an accessible support contact and a clear description of what Canvas CoursePilot stores, which course data is sent to AI, and how users can delete their data. These are product-launch tasks beyond hosting configuration.


## Security review before public access

Read [the September 14 security review](../archive/2026-09/SECURITY-REVIEW.md) and finish its hosted checks before opening registration to everyone. The local audit does not verify your Vercel, Clerk, database-provider, or bucket permissions.

Use the Node version in `.nvmrc` (22.23.2) locally and Node 22 on Vercel. PDF extraction now uses the maintained `pdfjs-dist` package; PDF files are limited to 300 pages, extracted text to 1,000,000 characters, and expanded DOCX archives to 20 MB / 1,000 entries. Uploads remain limited to 4 MB; Canvas downloads to 15 MB.

`CANVAS_ALLOWED_HOSTS` is optional. The built-in institution list and `*.instructure.com` are approved by default. For a custom Canvas installation, add only its administrator-verified exact hostname, such as `canvas.example.edu`. Verify its ownership and public DNS destination; do not add arbitrary user-supplied hosts. Changing schools requires entering a new Canvas token; background sync uses the saved connection.

Use `OPENAI_API_KEY` only on the server and verify the model with `npm run check:ai -- --production`. `store: false` disables Responses application-state storage; it is not a claim of zero provider retention. Review your OpenAI project's data controls and usage settings before public release.


### OpenAI connection verification (September 14, 2026)

The implementation and mocked OpenAI workflow tests pass. A real synthetic request using the configured key returned HTTP 429, so successful live generation has not been verified. Check the OpenAI project's rate limits, available quota, and billing; then rerun `npm run check:ai -- --production`. The configuration validator checks required settings, not API access or quota. No database migration or additional hosted service is required for the provider change.
