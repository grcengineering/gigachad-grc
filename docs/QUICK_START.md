# Quick start

Use local Docker Compose to evaluate the web app. The two optional pilot
checks below are separate from normal startup.

## Prerequisites

- Docker Engine/Desktop 24+
- Docker Compose v2
- Git, Bash and OpenSSL
- 8 GB RAM, 4 CPU cores and 10 GB free disk for Docker

No host Node.js installation is required for Docker.

## Start

For this QA revision, select `fix/platform-interfaces-qa` explicitly instead
of `main`. For an existing clone or Windows, see [Getting started](../GETTING_STARTED.md).

```bash
git clone --branch fix/platform-interfaces-qa https://github.com/grcengineering/gigachad-grc.git
cd gigachad-grc
./start.sh
./start.sh status
```

Open `https://localhost`, accept the self-signed certificate warning, and click **Dev Login**.

`start.sh` generates `.env` credentials only when `.env` does not exist. Keycloak, Grafana, and RustFS credentials are the corresponding values in that file; shared fixed admin passwords are not used.

## Load optional demo data

```bash
curl -k https://localhost/api/seed/status
curl -k -X POST https://localhost/api/seed/load-demo
```

Load only into an empty development organization. Demo data is not loaded
automatically. Load and reset are disabled in production. To remove only a
tracked demo import, use the [demo reset endpoint](../GETTING_STARTED.md#5-load-optional-demo-data).

## Optional checks on this branch

- **Synthetic MCP:** From the checkout root with Node 22.22.3 and npm 10, run
  `npm ci --ignore-scripts` then `npm test --workspace @gigachad-grc/grc-mcp-gateway`.
  The [loopback smoke test](../services/grc-mcp-gateway/README.md) uses synthetic
  assignments, no database or live issuer. Compose does not launch this gateway.
- **Employee audit reads:** [My Audit Requests](DEVELOPMENT.md#employee-audit-reads)
  uses Audit directly, with an allowlisted test organization, a flagged web
  build and a first-party Keycloak token. Dev Login does not authorize these
  reads. Neither pilot supports evidence submission.

## Commands

```bash
./start.sh status
./start.sh logs
./start.sh stop
```

`./start.sh stop` preserves volumes. `./start.sh reset` deletes local data, volumes, and `.env`.

## Important URLs

- Application: `https://localhost`
- Keycloak: `https://auth.localhost`
- Grafana: `https://grafana.localhost`
- Prometheus: `https://prometheus.localhost`
- Controls Swagger: `http://localhost:3001/api/docs`

Do not use direct frontend port 3000 as the application URL.

## Unsupported shortcuts

This repository has no Gitpod or GitHub Codespaces configuration. Supabase/Vercel is not an implemented deployment target.

See [Getting started](../GETTING_STARTED.md) for details and the
[QA checklist](QA_TESTING_CHECKLIST.md) for regression tests.
