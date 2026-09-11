# Production deployment

Import the GitHub repository into Vercel as a Next.js project. The repository already specifies `npm ci` and `npm run build`. Select Node.js 22 to match package.json.

Configure these in Vercel's Production environment (local env files are not uploaded):

- `DATABASE_URL`: hosted MySQL URL with `sslaccept=strict`; include the provider CA configuration required by prisma/certs/README.md.
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`: production Clerk keys after domain verification.
- `AUTH_SESSION_SECRET` and `ENCRYPTION_SECRET`: different random secrets of at least 32 characters. Preserve the encryption secret once encrypted user data exists.
- `STORAGE_PROVIDER=s3`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and provider-specific `S3_REGION`: private object storage.
- `AI_PROVIDER=gemini` and `GEMINI_API_KEY`; optionally set `GEMINI_MODEL`.
- `BACKGROUND_SYNC_ENABLED=false` until a scheduler is operational. This repository's vercel.json does not configure a cron job.

Leave `LOCAL_DEV_MODE` and `AUTH_DEV_USER_ID` unset in production.

Run `npm run check:deployment` with production settings. Run `npm run db:deploy` against the intended production database in the release process before serving traffic. The build generates Prisma's client but does not apply database migrations.

Verify connections using `npm run check:database -- --production` and `npm run check:services -- --production`. The service check uploads and removes a disposable object and calls the AI provider. After deploying, test real Clerk sign-in, Canvas sync, assignment descriptions/deadlines/points, uploads, and AI. Local fixture tests do not verify live credentials or institution access.

Assignment overview works without an AI key: it extracts requirements from synced Canvas instructions. Time estimates are rough estimates by assignment type. Grade percentages use currently available assignment points and group weights, excluding excused and omitted work; drop rules and future assignments can change them. Zero-point work is shown explicitly and may be extra credit.
