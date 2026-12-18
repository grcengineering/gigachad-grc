# Getting started with GigaChad GRC

Use Docker Compose to evaluate the web app on `fix/platform-interfaces-qa`. The
ordinary stack needs neither a host Node.js install nor an MCP client. It does
not start the inbound MCP sandbox or enable employee audit reads.

## 1. Install prerequisites

Install:

- Docker Desktop or Docker Engine 24+;
- Docker Compose v2;
- Git; and
- Bash and OpenSSL for the startup and certificate scripts.

Allocate at least 8 GB RAM, 4 CPU cores, and 10 GB free disk to Docker.

Verify Docker:

```bash
docker --version
docker compose version
docker info
```

## 2. Clone and start

Select the branch explicitly. A default clone of `main` does not select the
platform-interface and QA changes described here.

```bash
git clone --branch fix/platform-interfaces-qa https://github.com/grcengineering/gigachad-grc.git
cd gigachad-grc
git branch --show-current
./start.sh
```

In an existing clean clone, run `git fetch origin` and `git switch fix/platform-interfaces-qa`
before `./start.sh`. If the branch is not local yet, use
`git switch --track origin/fix/platform-interfaces-qa` instead. Replace `origin`
with the remote for `grcengineering/gigachad-grc` if different.

On first use, `start.sh` generates `.env`, creates a self-signed local certificate, builds the images, and starts the complete Compose stack.

If `.env` already exists, the script preserves it. An old or placeholder-filled file can prevent startup. Either update it using `.env.example` or, if no data must be preserved:

```bash
./start.sh reset
./start.sh
```

`reset` deletes local volumes and data.

### Windows

`start.bat` is provided for Command Prompt. Before the first run, generate the local certificate from Git Bash or WSL:

```bash
./scripts/generate-dev-certs.sh
```

Then run:

```cmd
start.bat
```

The Windows script generates the same required credentials in `.env` and refuses to continue if the certificate is missing.

## 3. Open the application

Open:

```text
https://localhost
```

Accept the self-signed certificate warning, then click **Dev Login**.

Use `https://localhost` for the full Traefik routing path. Docker also publishes
the frontend's nginx server on `http://localhost:3000` for direct checks. That
is not a host Vite server.

### Local access points

| Service     | URL                            | Credentials                                               |
| ----------- | ------------------------------ | --------------------------------------------------------- |
| Application | `https://localhost`            | Dev Login                                                 |
| Keycloak    | `https://auth.localhost`       | `KEYCLOAK_ADMIN` / `KEYCLOAK_ADMIN_PASSWORD` in `.env`    |
| Grafana     | `https://grafana.localhost`    | `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD` in `.env` |
| Prometheus  | `https://prometheus.localhost` | None in local Compose                                     |
| RustFS      | `http://localhost:9001`        | `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` in `.env`       |

Credentials are generated per installation. Shared fixed admin passwords are not used.

## 4. Confirm service health

```bash
./start.sh status
curl http://localhost:3001/health
curl http://localhost:3002/health
```

Swagger is served directly by each API service:

```text
http://localhost:3001/api/docs  Controls
http://localhost:3002/api/docs  Frameworks
http://localhost:3004/api/docs  Policies
http://localhost:3005/api/docs  TPRM
http://localhost:3006/api/docs  Trust
http://localhost:3007/api/docs  Audit
```

The direct ports are loopback-only debugging endpoints. Application traffic should use `https://localhost`.

## 5. Load optional demo data

Demo data is not loaded automatically. The prior in-app load button is not present on this revision.

With the local development stack running:

```bash
curl -k -X POST https://localhost/api/seed/load-demo
```

Check status:

```bash
curl -k https://localhost/api/seed/status
```

Load and reset require an admin and are disabled in production. Loading into a
populated organization is refused. On a disposable development stack, remove
the current organization's tracked demo import without deleting infrastructure:

```bash
curl -k -X POST https://localhost/api/seed/reset \
  -H 'Content-Type: application/json' \
  -d '{"confirmationPhrase":"DELETE ALL DATA"}'
```

Despite the confirmation phrase, this is not a database wipe. A missing or
invalid import manifest (including an untracked legacy import) returns a
conflict. Do not use `./start.sh reset` as a substitute unless you intend to
delete **all** local volumes and `.env`. See the [demo guide](docs/DEMO.md)
and [QA checklist](docs/QA_TESTING_CHECKLIST.md) for load → reset → reload checks.

## Optional platform-interface checks

These are independent, off by default, and read-only. Neither submits evidence
or connects a live Slack, Claude or Codex client.

- **Synthetic MCP smoke test:** With Node 22.22.3 and npm 10, run the following
  from the repository root. It builds the gateway and tests `list_my_audit_requests`
  on temporary loopback listeners. The two test identities see `REQ-001` and
  `REQ-002` respectively. No Docker, database, external issuer or credentials
  are needed. This is separate from Controls' existing `/api/mcp` management API.

  ```bash
  npm ci --ignore-scripts
  npm test --workspace @gigachad-grc/grc-mcp-gateway
  ```

- **My Audit Requests:** The web app reads assigned requests from Audit and
  the platform database, not the synthetic gateway. It requires a separately
  configured test tenant, Audit allowlist, frontend build flag and first-party
  Keycloak access token. Dev Login and demo fixtures alone cannot authorize it.
  Follow the [development guide](docs/DEVELOPMENT.md#employee-audit-reads).

See the [gateway guide](services/grc-mcp-gateway/README.md) for the implemented
pilot and the [platform design](docs/architecture/platform-interfaces/README.md)
for planned capabilities.

## Local-only flags

Local Compose defaults the services to development and builds the frontend
with Dev Login enabled. Vite's optional UI stubs are off by default:

```env
NODE_ENV=development
VITE_ENABLE_DEV_AUTH=true
VITE_ENABLE_DEV_STUBS=false
```

For explicitly labeled AI mock output, set this in the nonproduction Controls
process environment (the default Compose file does not forward it from `.env`):

```env
AI_MOCK_MODE=true
```

External connectors do not enter mock mode when credentials are missing. Connection tests and syncs require real provider configuration and may fail when credentials, permissions, upstream APIs, or network egress are unavailable.

## Database initialization

All application services share `services/shared/prisma/schema.prisma`.

The controls container owns schema synchronization. At startup it:

1. applies the committed baseline and forward-only Prisma migrations through
   `deploy/prisma-migrate-safe.sh`; then
2. applies `database/init/12-bcdr-module.sql`.

Do not run a migration from each service. The old numbered SQL files are not a current sequential migration procedure.

## Common commands

```bash
./start.sh          # start/rebuild
./start.sh status   # container status
./start.sh logs     # follow logs
./start.sh stop     # stop, preserve volumes
./start.sh reset    # stop and delete volumes plus .env
```

## Troubleshooting

### A required variable is missing

Your existing `.env` is incomplete. Compare it with `.env.example`, or reset the local installation if its data is disposable.

### Database authentication fails

The PostgreSQL volume was created with different credentials than the current `.env`.

```bash
docker compose down -v
./start.sh
```

This deletes local data.

### A port is already in use

```bash
docker compose ps
lsof -i :3000
lsof -i :443
```

Stop the conflicting process or the older GigaChad stack.

### A page loads without API data

Confirm the browser is using `https://localhost`, not the direct frontend port.

### A connector or AI feature is unavailable

Check [Integration implementation status](docs/INTEGRATION_IMPLEMENTATION_STATUS.md) and [Environment configuration](docs/ENV_CONFIGURATION.md). Provider-backed features require provider credentials and network access; a visible UI entry does not mean the provider is configured.

## Next steps

- [Demo and sandbox guide](docs/DEMO.md)
- [Deployment guide](docs/DEPLOYMENT.md)
- [Development guide](docs/DEVELOPMENT.md)
- [Troubleshooting guide](docs/TROUBLESHOOTING.md)
