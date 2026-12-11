# 5G Network Management

The skeleton provides an Express liveness endpoint, 12 React placeholders from [SRS §5.1](docs/SRS.md#51-user-interface), and a PostgreSQL migration baseline. See [tool versions](docs/versions.md) and the [implementation roadmap](docs/ROADMAP.md).

## Local setup

From the repository root, work as an unprivileged Linux user with Node.js 22 or newer and npm.

```sh
npm ci
cp .env.example .env
npm start
```

The API defaults to `127.0.0.1:3000`. Set `HOST` and `PORT` in `.env` or export them in the environment. Exported values take precedence. Use another terminal to start the frontend and open the local URL shown by Vite.

```sh
npm run dev:frontend
```

Successful API responses use `{"data": ...}`. Errors use `{"error":{"code":"...","message":"..."}}`. To check liveness, run the command below and expect HTTP 200 and `{"data":{"status":"ok"}}`. This check needs no database.

```sh
curl -i http://127.0.0.1:3000/api/health
npm test
npm run build
```

## PostgreSQL migrations

Use a PostgreSQL server and matching `psql` client. Create a disposable database and a non-superuser migration role with permission to create tables in its target schema. Set the values below for your instance. Use the interactive password prompt or a properly permissioned `.pgpass` file for credentials.

```sh
export PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=ran_lab PGUSER=ran_migrator
psql -X -f backend/migrations/run.sql
psql -X -f backend/migrations/run.sql
psql -X -c 'SELECT version, count(*) FROM schema_migrations GROUP BY version;'
```

Expect both runs to succeed and the query to return a single row with version `001` and count `1`. The initial schema contains only the migration ledger. The restricted helper is currently unavailable.
