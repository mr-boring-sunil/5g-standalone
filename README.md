# 5G Network Management

The application provides FR-01 authentication and account administration, an HTTPS API, and the page layout from [SRS §5.1](docs/SRS.md#51-user-interface). See [tool versions](docs/versions.md) and the [roadmap](docs/ROADMAP.md).

## Local setup

Run as an unprivileged Linux user with Node.js 22 or newer, npm, PostgreSQL, and a matching `psql` client. Create a dedicated database and a non-superuser database role with schema creation rights for local setup. Give the application role access to the authentication tables and their identity sequences if you use separate migration and application roles.

```sh
npm ci
cp .env.example .env
export PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=ran_lab PGUSER=ran_app
psql -X -f backend/migrations/run.sql
node --env-file=.env backend/auth/bootstrap.js admin
```

Use `.pgpass` for `psql` credentials and set `PGPASSWORD` securely for Node.js when the database requires a password. The bootstrap command prompts for the first Administrator's password without echoing it. Usernames use 3–64 lowercase letters, digits, periods, underscores, or hyphens. Passwords require at least 12 characters and allow up to 256 UTF-8 bytes.

## HTTPS

Use a trusted certificate valid for the hostname in `HTTPS_ORIGIN`. For local development, issue a localhost certificate with your local certificate authority and trust that authority in your browser. Place the certificate and private key at the paths in `.env`, keep the key readable only by the service account, and use a certificate from a trusted issuer for deployment. The application uses the same HTTPS origin for the frontend and API. Login, logout, and account mutations require an exact matching Origin header.

```sh
npm run build
npm start
```

Open `https://localhost:3000` with the default environment example. `GET /api/health` is public liveness and returns `{"data":{"status":"ok"}}`. Sessions expire after eight hours. Logout, password changes, role changes, and account deactivation revoke affected sessions. Operators and Viewers can manage their own session. Administrators can also manage accounts and view the 100 most recent audit events.

## Verification

Run `npm test` and `npm run build`. For the HTTPS and PostgreSQL tests, create a fresh disposable database, point the standard `PG*` variables at it, and run the migration command twice. Query `SELECT version, count(*) FROM schema_migrations GROUP BY version ORDER BY version;` and expect versions `001`, `002`, `003`, `004`, and `005` each once. Set the TLS paths to a self-signed localhost test certificate and its key so the test client can trust the certificate directly, then run:

```sh
AUTH_INTEGRATION=1 node --env-file=.env --test tests/auth.test.js
```

The integration suite requires an empty users table and leaves test records in the disposable database. It checks backend role boundaries, cookie attributes, logout, expiry, deactivation, and audit events using real HTTPS and PostgreSQL. The restricted helper remains unavailable.

## Shared jobs and live updates

Apply migration `003` before starting the updated API and worker. Run `npm run worker` as the same unprivileged service identity as the API or under an identity with equivalent socket and database access. Deploy the [Unix socket helper](helper/README.md) and set `HELPER_SOCKET` if its path differs from the default. Missing helper access is reported as `UNAVAILABLE` in the job.

An Administrator can enqueue the status check using `POST /api/jobs/helper-status` with an empty JSON object, an authenticated session cookie, and the configured HTTPS Origin. The API returns HTTP 202 and a job ID. The job owner and Administrators can fetch `GET /api/jobs/:id` and `GET /api/jobs/:id/logs`. Follow `nextAfter` with the `?after=<logId>` cursor when present.

For live status, connect to `wss://<app-host>/api/jobs/updates?jobId=<id>` from the same origin using the session cookie. The server sends `job.updated` snapshots. Read stored logs over REST and reconnect after an unexpected disconnect to obtain the current snapshot. Expired worker claims fail without replay.

The disposable database integration command in Verification also checks jobs, role restrictions, socket handling, and WebSocket updates when migrations through `005` are applied.

## Live Linux network monitoring

Open **Linux Network Management** after signing in as Administrator, Operator, or Viewer. The page subscribes to `wss://<app-host>/api/linux/updates` and shows interfaces, IP and MAC addresses, IPv4 and IPv6 routes, and cumulative receive and transmit counters. The server shares a sample across subscribers and refreshes it approximately every two seconds.

Install iproute2 at `/usr/sbin/ip`. The unprivileged API process needs read access to netlink in the network namespace it monitors. To check the inputs from that same environment, run:

```sh
/usr/sbin/ip -j -s address show
/usr/sbin/ip -j -4 route show table all
/usr/sbin/ip -j -6 route show table all
```

If netlink access or iproute2 is unavailable, the page reports that and marks the last successful snapshot as stale. The HTTPS integration suite requires real iproute2 access to verify the live network stream.

## Linux lab configuration

Apply migration `004` before starting the updated API and worker. Deploy the [opt-in helper on an isolated Linux VM](helper/README.md). As Administrator, use the Lab configuration section under Linux Network Management. Namespace names start with `ran-lab-` and interface names with `lab-`. A VLAN parent and a route device must be managed links in the selected namespace. Delete dependencies first and type the exact namespace, link, or route destination to confirm deletion. The history includes the result and observed state where available.

To exercise actual mutations on a disposable VM, run the test as root inside fresh private network and mount namespaces with a private tmpfs at `/run/netns`. From the repository root:

```sh
sudo unshare --mount --propagation private --net sh -ec '
  mkdir -p /run/netns
  mount -t tmpfs -o mode=0755 tmpfs /run/netns
  RAN_LAB_MUTATIONS=1 RAN_LAB_INTEGRATION=1 node --test tests/linux-operations.test.js
'
```

The suite creates a uniquely named lab namespace, verifies generated state using iproute2, and removes the test namespace in cleanup. Run the separate HTTPS integration suite as an unprivileged user with migrations through `004` applied.

### Traffic policies and tests

Use **Apply traffic policy** on a managed lab interface to combine a rate cap, delay, or packet loss. The policy shapes egress. **Remove policy** removes that managed policy in one click. The helper rejects unmanaged root qdiscs and never changes host interfaces.

Use **Run ping test** or **Run throughput test** to measure an unshaped baseline or copy a managed policy onto a disposable test link. The results describe that temporary link. Each test uses two private namespaces, fixed addresses with no external routes, and bounded traffic. Find the result in configuration history.

The opt-in helper requires iproute2 (`ip`, `tc`, and `ss`), iputils `ping`, iperf3, and kernel support for veth and `sch_netem`. If netem is modular, have the lab VM administrator load it before starting the helper. The default status-only helper does not run these operations.

## Performance monitoring

Apply migration `005`. This single-host setup uses native binaries under unprivileged accounts. Install the versions listed in [tool versions](docs/versions.md) and start the exporter and Prometheus in separate terminals from the repository root:

```sh
node_exporter --web.listen-address=127.0.0.1:9100
prometheus --config.file=monitoring/prometheus.yml --web.listen-address=127.0.0.1:9090 --storage.tsdb.path=./prometheus-data --storage.tsdb.retention.time=30d
```

Set `PROMETHEUS_URL=http://127.0.0.1:9090` and `METRICS_PORT=9200` in `.env`. Start the app and run `npm run monitor` in a separate terminal with the same database configuration. Allow at least two scrapes for counter rates. Prometheus retains the metric samples. PostgreSQL stores rules, evaluation state, and alert events. The Performance Monitoring page refreshes every 15 seconds and reports unavailable data when services or samples are missing. Operators and Administrators manage thresholds. Viewers can read them. Alerts appear in the app.

To provision Grafana, set these variables in its service environment (use absolute repository paths when launching from elsewhere):

```sh
export GF_SERVER_HTTP_ADDR=127.0.0.1 GF_SERVER_HTTP_PORT=3301
export GF_PATHS_PROVISIONING="$PWD/monitoring/grafana/provisioning"
export RAN_GRAFANA_DASHBOARDS="$PWD/monitoring/grafana/dashboards"
```

Start Grafana using its installed service or `grafana server --homepath <grafana-install-directory>` for a standalone archive. Open `http://localhost:3301`, sign in to Grafana, and open **RAN Monitoring → RAN Host Performance**. Keep Grafana authentication enabled and configure administrative credentials for the deployment.

For a real integration check, run `promtool check config monitoring/prometheus.yml`, inspect both scrape targets, and check the Grafana dashboard for live data after two scrapes. Create a temporary rule below an observed sample using an Operator account and verify a firing event after the hold duration. Raise the value until the condition clears or change the rule and verify the closure reason. Run `PERFORMANCE_INTEGRATION=1 node --test tests/performance.test.js` while the monitoring stack is running to verify live host queries, history, and a platform scrape.

### Registering monitoring from a module

Register module definitions at startup in both the API and evaluator, for example by importing a shared module from `backend/performance/registry.js`. Exporters belong to the API process or a separately configured scrape target. Use stable metric and series labels without per-request IDs or secrets.

```js
registerCollector('ran_example_queue_depth', () => exampleService.queueDepth());
registerMetric({
  id: 'example-queue-depth',
  title: 'Example queue depth',
  unit: 'jobs',
  query: 'ran_example_queue_depth{job="platform"}',
});
registerAlertTemplate({
  id: 'example-queue-high',
  title: 'High queue depth',
  metricId: 'example-queue-depth',
  direction: 'above',
  threshold: 100,
  holdSeconds: 60,
  series: null,
  enabled: true,
});
```

A template populates the threshold form. It becomes an active rule when an authorized user saves it.
