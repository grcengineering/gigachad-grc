# Environment configuration

Use `.env.example` for local development and `env.example.production` as a production starting point.

`./start.sh` generates a local `.env` when one does not exist. It never overwrites an existing file.

## Secret generation

```bash
openssl rand -hex 32       # 64-character ENCRYPTION_KEY
openssl rand -base64 64    # JWT_SECRET / SESSION_SECRET
openssl rand -base64 32    # service passwords and signing secrets
```

Never commit `.env` or `.env.prod`.

## Required local Compose values

The local Compose file requires:

```env
POSTGRES_USER=grc
POSTGRES_PASSWORD=<generated>
POSTGRES_DB=gigachad_grc

REDIS_PASSWORD=<generated>

MINIO_ROOT_USER=rustfsadmin
MINIO_ROOT_PASSWORD=<generated>

KEYCLOAK_ADMIN=<operator-name>
KEYCLOAK_ADMIN_PASSWORD=<generated>
KEYCLOAK_REALM=gigachad-grc

GRAFANA_ADMIN_USER=<operator-name>
GRAFANA_ADMIN_PASSWORD=<generated>

ENCRYPTION_KEY=<64-hex-characters>
JWT_SECRET=<generated>
SESSION_SECRET=<generated>
PHISHING_TRACKING_SECRET=<generated>
```

The Compose file derives internal database, Redis, and storage URLs from these values. Host-side `DATABASE_URL` and `REDIS_URL` are useful for local tools but do not override the service URLs declared in Compose.

## Authentication

Local Compose intentionally uses:

```env
NODE_ENV=development
VITE_ENABLE_DEV_AUTH=true
```

The backend development guard is selected by `NODE_ENV`, not by `USE_DEV_AUTH`. The frontend flag controls the Dev Login UI and is baked into the frontend build.

Production must use:

```env
NODE_ENV=production
USE_DEV_AUTH=false
VITE_ENABLE_DEV_AUTH=false
```

The backend rejects the development guard in production.

## Employee audit reads

This opt-in, nonproduction pilot reads platform data. Leave the following settings unset for normal installations. See the [API contract](API.md#employee-audit-requests) for token and workspace requirements and the [operator guide](architecture/platform-interfaces/operations.md) for rollout and rollback.

**Audit service runtime** (not Controls or the gateway):

- `GRC_EMPLOYEE_READS_ENABLED`: only literal `true` enables both routes; otherwise they return `404`.
- `GRC_EMPLOYEE_READS_ORGS`: comma-separated organization UUIDs, trimmed and matched exactly. No wildcard; unset allows none. Each active organization must also include `audit` in `settings.enabledModules`.
- `GRC_EMPLOYEE_WEB_CLIENT_ID`: required token `azp`, default `grc-frontend`. Match the frontend's `VITE_KEYCLOAK_CLIENT_ID`.
- `GRC_EMPLOYEE_READS_CURSOR_SECRET`: dedicated high-entropy server secret. Share across replicas for stable pagination. If empty or unset, Audit generates a random process-local key; restarting, switching replicas or rotating keys can invalidate cursors.

Audit expects `iss` exactly `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}` and fetches signing keys from that realm. Local Compose uses `http://keycloak:8080` for Audit but `https://auth.localhost` for the browser. Check the actual issuer and key reachability; enabling the flags does not configure Keycloak or make Dev Login valid.

**Frontend build:** `VITE_GRC_EMPLOYEE_READS_ENABLED=true` includes the My Audit Requests route and links; it grants no access. Neither Compose file forwards the Audit pilot variables, and `frontend/Dockerfile` declares no build argument for this flag. Supply the runtime values explicitly to Audit and expose the public flag to Vite during the build. A root `.env` edit or runtime nginx variable alone is insufficient. Never put secrets in `VITE_*`.

**Optional PostgreSQL test only:** `GRC_AUDIT_TEST_DATABASE_URL` must use `postgresql:` on `127.0.0.1` with a disposable, schema-initialized `grc_employee_test` database. The test skips when unset and does not fall back to `DATABASE_URL`. See [test setup](../services/grc-mcp-gateway/README.md#employee-reads).

## Synthetic MCP sandbox

Set these only on the standalone `grc-mcp-gateway` process. They do not configure `/api/mcp/*`, employee reads or Slack. There is no inbound Slack enablement variable.

- `GRC_MCP_SYNTHETIC=true` requires `NODE_ENV=development` or `test` and all settings below. Otherwise leave the flag unset: the entry point exits without listening.
- `GRC_MCP_ISSUER` and `GRC_MCP_JWKS_URI`: disposable HTTPS issuer (no query) and same-origin HTTPS signing-key URL.
- `GRC_MCP_RESOURCE`: canonical HTTPS origin plus exactly `/mcp`, the token's sole audience.
- `GRC_MCP_CLIENT_ID`, `GRC_MCP_SUBJECT_A`, `GRC_MCP_SUBJECT_B`: one approved test client and two distinct synthetic subjects (each 1–256 characters after trimming).

Keep the listener private on loopback. See the [sandbox guide](../services/grc-mcp-gateway/README.md#optional-sandbox-issuer) for issuer claims and transport details.

## Frontend API routing

For the containerized frontend:

```env
VITE_API_URL=
```

A blank value uses same-origin requests through Traefik. The application URL is `https://localhost` in local Compose.

Do not set `VITE_API_URL=http://localhost:3001` for a production browser build. `localhost` would refer to each user's workstation, and it bypasses gateway routing.

## Frontend stubs

```env
VITE_ENABLE_DEV_STUBS=false
```

Enable stubs only for isolated frontend work. They can hide backend failures and must remain disabled in integrated and production testing.

## Database schema

All services share:

```text
services/shared/prisma/schema.prisma
```

The controls container entrypoint runs the committed Prisma migration chain through
`deploy/prisma-migrate-safe.sh`, then applies the BC/DR SQL migration. There are no separate
per-service schemas or migration commands in the current Docker flow.

## Storage

Local Compose uses RustFS:

```env
MINIO_ROOT_USER=<generated>
MINIO_ROOT_PASSWORD=<generated>
S3_BUCKET=grc-storage
S3_REGION=us-east-1
```

Internal service endpoint, port, and TLS values are set in Compose. External S3 requires a reviewed override with endpoint, TLS, credentials, bucket, region, and health/dependency changes.

## Credential encryption and secrets provider

```env
ENCRYPTION_KEY=<64-hex-characters>
SECRETS_PROVIDER=env
```

`SECRETS_PROVIDER=env` uses encrypted local credential storage. Infisical is optional:

```env
SECRETS_PROVIDER=infisical
INFISICAL_SITE_URL=http://localhost:8443
INFISICAL_CLIENT_ID=<secret>
INFISICAL_CLIENT_SECRET=<secret>
INFISICAL_PROJECT_ID=<id>
INFISICAL_ENVIRONMENT=dev
```

Start the optional local service with:

```bash
docker compose --profile infisical up -d
```

Back up and rotate `ENCRYPTION_KEY` carefully. Losing it can make stored integration credentials unrecoverable.

## AI providers

Real AI output requires:

```env
OPENAI_API_KEY=<secret>
# or
ANTHROPIC_API_KEY=<secret>
```

Explicit non-production mock mode:

```env
AI_MOCK_MODE=true
```

The main controls and framework-mapping AI paths do not silently switch to sample output when no provider is configured. Other module-specific AI paths may differ and must expose/check `isMockMode` where supported.

Production ignores or rejects the explicit mock path.

## External integrations

Integration credentials are entered per integration and encrypted. They are not enabled by setting generic environment variables alone.

Every connector requires some combination of:

- API token, service-account key, or OAuth client credentials;
- tenant/account/project/region values;
- least-privilege provider scopes;
- enabled upstream APIs; and
- outbound HTTPS.

Missing credentials do not enable connector demo data.

The AWS generic integration is known unavailable on this base revision. See [Integration implementation status](INTEGRATION_IMPLEMENTATION_STATUS.md).

## Evidence collectors

Optional tuning:

```env
COLLECTOR_REQUEST_TIMEOUT_MS=30000
COLLECTOR_MAX_RETRIES=2
COLLECTOR_MAX_RESPONSE_SIZE_BYTES=10485760
```

Collectors call operator-configured HTTP endpoints and do not generate sample evidence on failure.

## Email and notifications

Real email delivery requires a configured provider, for example:

```env
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=<user>
SMTP_PASSWORD=<secret>
SMTP_FROM=GigaChad GRC <notifications@example.com>
```

Console/log output is not email delivery. Test the actual provider before enabling scheduled notifications.

## Custom integration execution

```env
ENABLE_CUSTOM_CODE_EXECUTION=false
```

Keep this false in production unless arbitrary code execution has been explicitly accepted and isolated.

## Monitoring

Local Grafana credentials:

```env
GRAFANA_ADMIN_USER=<generated-or-chosen>
GRAFANA_ADMIN_PASSWORD=<generated>
```

The production Compose file does not include the local Prometheus/Grafana services. Configure external monitoring separately.

## Backups

```env
BACKUP_RETENTION_DAYS=90
DR_REMOTE_BACKUP_ENABLED=true
DR_REMOTE_BACKUP_S3_BUCKET=<bucket>
DR_REMOTE_BACKUP_REGION=<region>
AWS_ACCESS_KEY_ID=<secret>
AWS_SECRET_ACCESS_KEY=<secret>
```

Test an isolated restore. A configured bucket is not proof that backups are recoverable.

## Production Compose caveat

Compose injects only variables explicitly listed in each service's `environment` section. `env.example.production` can contain values that are not forwarded automatically.

On this base, use a reviewed override to pass required controls values including:

```env
ENCRYPTION_KEY
SESSION_SECRET
PHISHING_TRACKING_SECRET
```

See [Production deployment](PRODUCTION_DEPLOYMENT.md).

## Validate

```bash
docker compose config
npm run validate:docs
```

Production:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod config
npm run validate:production:strict
```
