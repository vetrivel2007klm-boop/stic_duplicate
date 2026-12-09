# Docker / Containerization

The whole application — UI and API — is one Next.js app in `./frontend`
(API routes live under `frontend/app/api`). Docker Compose runs it alongside
PostgreSQL and MinIO.

## Services

| Service         | Image / Build                         | Host port   | Purpose                                              |
|-----------------|---------------------------------------|-------------|------------------------------------------------------|
| `studb`         | `./infra/db/Dockerfile`               | `5433`      | PostgreSQL 16 database (persisted in `stic_postgres_data`) |
| `minio`         | `minio/minio`                         | `9000/9001` | S3-compatible storage (persisted in `minio_data`)         |
| `migrate`       | `./frontend/Dockerfile` (`migrator`)  | –           | Applies Prisma migrations & seed, then exits               |
| `db-view`       | `./frontend/Dockerfile` (`studio`)    | `5555`      | Prisma Studio visual DB viewer                             |
| `app`           | `./frontend/Dockerfile` (`runner`)    | `3000`      | Next.js production server (UI + `/api/*`)                  |
| `backup`        | `postgres:16-alpine`                  | –           | Nightly `pg_dump` backups into `backups` volume            |

### Startup order
`studb` (healthy) → `migrate` (completed) and `minio` (healthy) → `app`. The app automatically creates the `student-management` MinIO bucket on first use.

## Run

```bash
docker compose build
docker compose up          # add -d to detach
```

Then open the app at `http://localhost:3000` (health check:
`http://localhost:3000/api/health`) and the MinIO console at
`http://localhost:9001` (minioadmin / minioadmin).

Seed demo data (admin, mentor, 10 students) after the first start:

```bash
docker compose run --rm migrate npx prisma db seed
```

Tear down (keep data): `docker compose down`
Tear down + wipe volumes: `docker compose down -v`

## Database migrations

Migrations are owned by **Prisma** (`frontend/prisma/migrations`); the old
Flyway SQL files were retired. The `migrate` service runs
`frontend/prisma/deploy.mjs`, which:

- on a database created by the old Flyway setup (V1–V4), marks the `0_init`
  baseline as applied instead of re-creating tables, then
- runs `prisma migrate deploy` for everything newer.

So existing `studb_data` volumes upgrade in place without data loss.

## Networking
All services share the default compose network and resolve each other by
service name (`studb:5432`, `minio:9000`). Signed file URLs are opened by the
**browser** on the host, so the app signs them for
`STORAGE_PUBLIC_ENDPOINT=http://localhost:9000` while talking to MinIO on
`http://minio:9000`.

## File storage
The bucket is private. The database stores object keys (e.g.
`offer_letters/offer_SEC24SC030_1727.pdf`); the API returns short-lived signed
URLs (1 hour by default). Rows written by the old backend that hold full public
MinIO URLs are mapped back to their keys and signed the same way.

### Production: Cloudflare R2
R2 speaks the same S3 API, so only environment variables change:

```
STORAGE_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
STORAGE_REGION=auto
STORAGE_BUCKET=<your-bucket>
STORAGE_ACCESS_KEY_ID=<R2 API token Access Key ID>
STORAGE_SECRET_ACCESS_KEY=<R2 API token Secret Access Key>
```

Create the bucket and an R2 API token with "Object Read & Write" on it in the
Cloudflare dashboard. Leave public access off. No CORS rule is needed, because
the UI only opens documents as links. To move existing files, copy the MinIO
bucket's objects to R2 keeping the same keys, e.g. with
`rclone copy minio:student-management r2:<your-bucket>`.

## Environment variables

Secrets are never committed. Local (non-Docker) development uses
`frontend/.env` (see `frontend/.env.example`). Inside Docker, values come from
`docker-compose.yml`.

`DATABASE_URL`, `JWT_SECRET`, `STORAGE_ENDPOINT`, `STORAGE_PUBLIC_ENDPOINT`,
`STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`,
`STORAGE_SECRET_ACCESS_KEY`, `STORAGE_FORCE_PATH_STYLE`,
`STORAGE_SIGNED_URL_TTL_SECONDS`.

`JWT_SECRET` is required when running in production mode; the compose file
supplies a local-only default that can be overridden, e.g.
`JWT_SECRET=... docker compose up`.

## Notes
- The default MinIO/Postgres credentials (`minioadmin`, `postgres`) and the
  compose `JWT_SECRET` default are for local development only.
