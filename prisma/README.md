# PostgreSQL migration

`schema.prisma` is the SaaS target schema. The application continues to use SQLite until an authenticated deployment has a PostgreSQL `DATABASE_URL` configured and the repository layer is switched over deliberately.

Validate the schema without connecting to a database:

```bash
DATABASE_URL='postgresql://user:password@host:5432/academic_copilot' npx prisma validate
```

For a configured development database, create and apply the first migration:

```bash
npx prisma migrate dev --name init_saas
npx prisma generate
```

Before production cutover:

1. Export the SQLite data with a one-time migration script, preserving the existing IDs and `user_id` values.
2. Map legacy `is_*` integer flags and ISO date strings to PostgreSQL booleans and timestamps.
3. Create authenticated users before importing tenant-owned rows.
4. Run `npx prisma migrate deploy` in the release process.
5. Set `DATABASE_URL`, `AUTH_SESSION_SECRET`, and `ENCRYPTION_SECRET` in the deployment secret manager.

Do not run `migrate dev` against production, and do not commit database URLs or encryption keys.
