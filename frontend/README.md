# STIC Intern Management

A single Next.js app: the UI under `app/`, the REST API under `app/api/`
(route handlers), server-only code in `lib/server/`, and the database schema
and migrations in `prisma/`.

## Local development

```bash
# 1. Start Postgres and MinIO (from the repository root)
docker compose up -d studb minio createbuckets

# 2. Configure and install
cp .env.example .env
npm install            # also generates the Prisma client

# 3. Create the schema and demo data
npm run db:deploy
npm run db:seed        # admin@stic.edu.in / admin, mentor@stic.edu.in / mentor123,
                       # students log in with their reg no as the password

# 4. Run
npm run dev            # http://localhost:3000
```

## Database changes

Edit `prisma/schema.prisma`, then create and apply a migration:

```bash
npm run db:migrate -- --name describe_the_change
```

Commit the generated folder under `prisma/migrations/`. Deployments apply
pending migrations with `npm run db:deploy` (the Docker `migrate` service does
this automatically).

## Layout

| Path                 | What lives there                                                       |
|----------------------|------------------------------------------------------------------------|
| `app/api/**/route.ts`| API endpoints (same paths the old Express backend exposed, under `/api`) |
| `lib/server/`        | Prisma client, auth, storage (MinIO/R2), PDF generation, serializers   |
| `lib/api.ts`         | Browser-side client for the API                                        |
| `prisma/`            | Schema, migrations, seed, and the migration runner (`deploy.mjs`)      |

## Tests

With the app running, from the repository root:

```bash
npm run test:api       # end-to-end API checks (APP_PORT defaults to 3000)
npm run test:routes    # page smoke test
```

See `../DOCKER.md` for the containerized setup and Cloudflare R2 configuration.
