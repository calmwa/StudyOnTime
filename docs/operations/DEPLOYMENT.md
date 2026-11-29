# StudyOnTime deployment

## Repository publication and live deployment

Read-only Vercel project inspection on **November 29, 2026** confirmed the following in the checked `calmwa` team. No environment values were requested and no hosted setting changed.

| Target | Current Git connection | What a push means |
| --- | --- | --- |
| Public review repository, `calmwa/StudyOnTime` | No connected Vercel project found; repository-filtered project listing was complete | Push/merge runs the repository's read-only GitHub checks; it does not update the live site under this wiring |
| Live Vercel project, `canvas-update` | Separate `calmwa/canvas-update` repository, production branch `main` | A push/merge to that production branch can trigger a live deployment |
| Vercel project, `studyontime-staging` | No Git link | Publishing the public repository does not upload or deploy staging |

Vercel's [GitHub integration](https://vercel.com/docs/git/vercel-for-github) creates deployments from a connected repository; production-branch changes can update production domains. GitHub Actions in this repository contains verification jobs, not deployment jobs. This observation is scoped to the inspected team and current configuration; recheck if someone connects a project or changes the live source.

Source publication does not apply SQL migrations, configure providers, enable hosted features or prove that the reviewed code is live. Updating the separate live repository, changing production settings, deploying and migrating a hosted database remain separate authorized actions.

## Hosted setup

For the complete ordered setup, follow [the Vercel launch guide](VERCEL-LAUNCH.md).

For an explicitly authorized new hosted target, import the intended GitHub repository into Vercel as a Next.js project. The public review repository is currently unlinked. The repository already specifies `npm ci` and `npm run build`. Select Node.js 22 to match package.json.

Configure these in Vercel's Production environment (local env files are not uploaded):

- `DATABASE_URL`: hosted MySQL URL with `sslaccept=strict`; include the provider CA configuration required by prisma/certs/README.md.
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`: production Clerk keys after domain verification.
- `AUTH_SESSION_SECRET` and `ENCRYPTION_SECRET`: different random secrets of at least 32 characters. Preserve the encryption secret once encrypted user data exists.
- `STORAGE_PROVIDER=s3`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and provider-specific `S3_REGION`: private object storage.
- `AI_PROVIDER=openai` and `OPENAI_API_KEY`; optionally set `OPENAI_MODEL` (default `gpt-4.1-mini`). Verify with `npm run check:ai -- --production`.
- `BACKGROUND_SYNC_ENABLED=false` until a scheduler is operational. This repository's vercel.json does not configure a cron job.

Leave `LOCAL_DEV_MODE` and `AUTH_DEV_USER_ID` unset in production.

Run `npm run check:deployment` with production settings. Run `npm run db:deploy` against the intended production database in the release process before serving traffic. The build invokes `scripts/deploy-production-db.cjs`: when `VERCEL_ENV=production`, it runs `prisma migrate deploy` before compilation and stops on failure; previews skip that migration hook. Use `npm run check:ci:build` for isolated compilation without hosted hooks.

Verify connections using `npm run check:database -- --production` and `npm run check:services -- --production`. The service check uploads and removes a disposable object and calls the AI provider. After deploying, test real Clerk sign-in, Canvas sync, assignment descriptions/deadlines/points, uploads, and AI. Local fixture tests do not verify live credentials or institution access.

Assignment overview works without an AI key: it extracts requirements from synced Canvas instructions. Time estimates are rough estimates by assignment type. Grade percentages use currently available assignment points and group weights, excluding excused and omitted work; drop rules and future assignments can change them. Zero-point work is shown explicitly and may be extra credit.

## In-app notifications

The bell now uses authenticated inbox, preferences, read-state, and processing endpoints under `/api/notifications`. Apply the existing Prisma migrations before deploying; `notification_preferences` and `notifications` are required. The local SQLite schema creates them automatically.

Notifications are opt-in through the bell's preferences. Assignment reminders support a 5-minute to 7-day lead time, optional repeats, and stop at the due date. Connected accounts recheck Canvas submission status before a reminder is created; a failed check produces an inbox warning and retries on the next minute. Announcements notify only for posts newer than the time announcements were enabled and must first be synced into the app. Old announcements are not replayed when enabling the feature.

Processing is per-account, at most once per minute during normal polling, with leases and deterministic IDs to prevent duplicate notifications across tabs. Assignment links open the assignment overview. The inbox displays the latest 100 active notifications; reminders expire at their deadline and announcement notifications after 30 days.

Delivery is in-app while a visible tab is open. It does not send email, request browser push permission, or deliver while the app is closed. No external scheduler is configured for this feature.
