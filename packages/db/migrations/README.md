# Database migration workflow

`pnpm --filter @playkit/db db:migrate` uses the repository migration runner in
`scripts/run-migrations.ts`. Applied filenames and SHA-256 checksums are stored
in `playkit_schema_migrations`, and a PostgreSQL advisory lock prevents two
instances from migrating concurrently.

For an existing database that predates the migration table:

```bash
pnpm --filter @playkit/db db:migrate:baseline
pnpm --filter @playkit/db db:migrate
```

Baseline mode only records migrations through
`0027_create_studio_provider_keys.sql`; it requires the existing `tokens` table
and does not execute legacy SQL.

The compatibility deployment intentionally keeps `tokens.token_type` in the
database. The application no longer reads or writes it, so old database rows
and the new application can coexist during a rolling deployment.

`0030_drop_token_type.deferred.sql` is excluded from normal migrations. After
all old instances have been drained and Token, refresh, AI, and Microbackend
traffic has been verified, execute it explicitly:

```bash
ALLOW_DESTRUCTIVE_MIGRATIONS=1 \
pnpm --filter @playkit/db db:migrate:drop-token-type
```

Do not run the deferred migration during the compatibility release.
