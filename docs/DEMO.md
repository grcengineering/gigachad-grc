# Demo and sandbox guide

GigaChad GRC can be evaluated locally with the Docker Compose stack and optional seeded records.

## Supported demo path

This repository does not include Gitpod or GitHub Codespaces configuration. The supported demo path on this revision is local Docker:

```bash
git clone https://github.com/grcengineering/gigachad-grc.git
cd gigachad-grc
./scripts/start-demo.sh
```

`scripts/start-demo.sh` is a compatibility wrapper that delegates to the canonical `./start.sh` Docker flow. It does not install Node dependencies or launch a second Vite process.

You can call the canonical script directly:

```bash
./start.sh
```

## What starts

The local stack includes:

- Traefik;
- PostgreSQL;
- Redis;
- Keycloak;
- RustFS;
- controls, frameworks, policies, TPRM, trust, and audit APIs;
- the built frontend; and
- Prometheus and Grafana.

The script generates local credentials only when `.env` does not already exist. Existing environment files are preserved.

## Application URL

Open `https://localhost`, accept the self-signed certificate warning, and click **Dev Login**.

Do not use `http://localhost:3000` for normal application use. It is the frontend container's direct debugging port and has no gateway API routing.

Administrative credentials are stored in the generated `.env`:

```text
KEYCLOAK_ADMIN / KEYCLOAK_ADMIN_PASSWORD
GRAFANA_ADMIN_USER / GRAFANA_ADMIN_PASSWORD
MINIO_ROOT_USER / MINIO_ROOT_PASSWORD
```

## Development authentication

The local demo relies on two conditions:

```env
NODE_ENV=development
VITE_ENABLE_DEV_AUTH=true
```

The backend selects the development guard from `NODE_ENV`; the frontend flag only controls whether the Dev Login UI is shown. Development authentication is rejected in production.

`VITE_ENABLE_DEV_STUBS` is false by default so implemented APIs are not replaced with browser-side stub data.

## Check and load demo records

Startup does not load sample records. Use a disposable local organization and the Controls API, not the settings page. The examples use `-k` only for the local self-signed certificate.

After Controls and object storage are healthy, check the organization first:

```bash
curl -k https://localhost/api/seed/status
```

- `demoDataLoaded` is the load flag, not proof that a reset is safe.
- `hasExistingData` checks controls, vendors, employees and non-deleted frameworks. A false value does not mean the organization is empty.
- `dataSummary` counts selected record types across the organization, not just records the reset would delete.

If either flag is true or the data is unfamiliar, stop and check the target. Otherwise, as a local administrator:

```bash
curl -k -X POST https://localhost/api/seed/load-demo
curl -k https://localhost/api/seed/status
```

The import creates related sample records, stores sample files and sets up a separate test organization for isolation checks. Confirm `demoDataLoaded` is true rather than expecting fixed counts. Load and reset require a development or test backend and an administrator.

### Remove a tracked demo import

Back up any work you need, including edits to sample records. Despite the exact confirmation phrase, this is **not an organization wipe**. Reset uses the current organization's load audit event to identify imported records and original file keys. It preserves users, permission groups, unrelated data and the other test organization's fixtures.

```bash
curl -k -X POST https://localhost/api/seed/reset \
  -H 'Content-Type: application/json' \
  -d '{"confirmationPhrase":"DELETE ALL DATA"}'
curl -k https://localhost/api/seed/status
```

After success, expect `demoDataLoaded` to be false, not necessarily zero records. The database changes commit together. Cleanup of original files happens afterward and can fail separately; check Controls logs for `Failed to remove demo file`.

**Separate destructive command:** `./start.sh reset` removes local Compose volumes and `.env` after confirmation, including non-demo data. Never use it to work around a refused import reset. Use `./start.sh stop` to preserve data.

## What the demo does not enable

Dev Login and seeded audits do not enable **Audit → My Audit Requests**. That [read-only pilot](help/audit/requests.md) needs a separately enabled frontend and Audit service, an allowlisted organization, a first-party Keycloak session and a qualifying assignment. For workspace audits, use the request link on the appropriate card under **Settings → Workspaces**.

**Settings → MCP** manages tools launched by Controls. It does not connect Claude or Codex to live records. The separate loopback gateway uses synthetic data only. Existing Slack sync and notifications do not enable incoming audit DMs or evidence submission. See the [platform interfaces overview](architecture/platform-interfaces/README.md) and [operator guide](architecture/platform-interfaces/operations.md).

## Mock data is separate from seed data

Seeded demo records and runtime mock behavior are different:

- Seed data is persisted in PostgreSQL by `/api/seed/load-demo`.
- Development authentication is a local login bypass.
- Frontend API stubs remain disabled unless `VITE_ENABLE_DEV_STUBS=true` is explicitly set for isolated UI work.
- Core AI mock output is opt-in with `AI_MOCK_MODE=true` and is ignored in production.
- External integration connectors require real credentials; missing credentials do not create sample evidence.

When evaluating an AI response, check `isMockMode` and `mockModeReason` where that module exposes them. Some module-specific AI paths differ, so do not infer real-provider use solely from a successful response.

## Provider-backed features

The local application starts without every external provider. These capabilities remain configuration-required:

| Capability       | Prerequisite                                                                           |
| ---------------- | -------------------------------------------------------------------------------------- |
| Real AI analysis | OpenAI or Anthropic key, selected provider, outbound HTTPS                             |
| Integration sync | Provider credentials, required scopes/APIs, outbound HTTPS                             |
| Email delivery   | SMTP or another implemented email provider                                             |
| SSO              | Keycloak realm/client configuration or an operator-managed identity setup              |
| Off-host backup  | Remote S3 bucket and credentials                                                       |
| MCP servers      | Packaged in the Controls image; configure required provider credentials for live tools |

## Stop or inspect the demo

```bash
./start.sh status
./start.sh logs
./start.sh stop
```

Stopping preserves volumes. Only the separate `./start.sh reset` command removes them, not the seed API.

## Troubleshooting

### Dev Login is absent

The frontend flag is baked in at build time. Rebuild the frontend:

```bash
docker compose up -d --build frontend
```

### Seed request is forbidden (403)

Check the Controls environment and the request's admin context. For reset, check the confirmation phrase, including case and spaces. A browser login does not authenticate a separate curl request.

### Load or reset reports a conflict (409)

- **Already loaded or existing data:** Recheck status. Use a fresh, isolated environment for unrelated data; reset cannot clear it.
- **No tracked import or missing/invalid manifest:** Older or untracked imports cannot be safely identified. Leave the data intact and ask the operator to check the load audit event. Do not edit flags or manufacture a manifest.
- **Missing or in use:** A tracked record may have been removed or acquired dependencies, such as a runbook linked to a sample process. The database reset rolls back. Review dependencies with the owner before retrying.

### Load failed or files are missing

Seeded screenshots are one-pixel PNG placeholders and can look blank. For a visible preview, try a sample PDF in **Data → Policies** or **Data → Evidence → Open full page**.

Check `docker compose ps` and `docker compose logs controls rustfs`, then recheck status before retrying. A failed import rolls back database changes and attempts to remove uploaded files. Report cleanup warnings to the operator.

### Integration sync creates no useful data or fails

Run **Test Connection** first and inspect the service logs. A connector's presence in the catalog does not establish complete provider coverage. See [Integration implementation status](INTEGRATION_IMPLEMENTATION_STATUS.md).

### Application pages fail on port 3000

Use `https://localhost`.

## Related documentation

- [Getting started](../GETTING_STARTED.md)
- [Environment configuration](ENV_CONFIGURATION.md)
- [Integration implementation status](INTEGRATION_IMPLEMENTATION_STATUS.md)
- [Troubleshooting](TROUBLESHOOTING.md)
