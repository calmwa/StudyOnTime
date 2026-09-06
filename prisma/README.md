# MySQL migration

`schema.prisma` is the MySQL SaaS target schema. The application continues to use SQLite for the local demo until a MySQL `DATABASE_URL`, authenticated deployment, and repository cutover are completed deliberately.

Validate the schema without connecting to a database:

```bash
DATABASE_URL='mysql://user:password@127.0.0.1:3306/academic_copilot' npx prisma validate
```

For a configured MySQL development database, create and apply the first migration:

```bash
npx prisma migrate dev --name init_saas
npx prisma generate
```

To import the existing local demo/database into MySQL after the schema migration is applied:

```bash
DATABASE_URL='mysql://user:password@host:3306/academic_copilot' \
SQLITE_PATH='./academic_copilot.db' npm run migrate:sqlite:mysql
```

The importer preserves IDs and tenant ownership, converts SQLite integer flags to MySQL booleans, and is safe to re-run because it uses upserts. Run it against a new MySQL database first and verify row counts before switching application traffic.

Before production cutover:

1. Export the SQLite data with a one-time migration script, preserving the existing IDs and `user_id` values.
2. Map legacy `is_*` integer flags and ISO date strings to MySQL booleans and timestamps.
3. Create authenticated users before importing tenant-owned rows.
4. Run `npx prisma migrate deploy` in the release process.
5. Set `DATABASE_URL`, `AUTH_SESSION_SECRET`, and `ENCRYPTION_SECRET` in the deployment secret manager.

The production adapter is selected by `DATABASE_URL`; MySQL/Prisma is the hosted path and SQLite remains only for local development compatibility.

## Background Canvas jobs

Canvas synchronization can be queued with `{ "async": true }` on `/api/canvas/sync`. A worker claims one job at a time through `POST` or `GET /api/jobs/process`, using a five-minute lease and bounded retries. The Hobby-compatible `vercel.json` does not schedule this endpoint. Use synchronous sync until an external worker or a paid-plan Cron schedule is configured; set `CRON_SECRET` (or `JOB_WORKER_SECRET`) to protect worker requests.

Do not run `migrate dev` against production, and do not commit database URLs or encryption keys.
