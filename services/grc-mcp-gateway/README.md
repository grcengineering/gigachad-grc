# Inbound MCP sandbox and employee read pilot

This is the **first part** of [work packages A and B](../../docs/architecture/platform-interfaces/delivery.md), not a production connector. There are two intentionally separate paths:

- The gateway serves **synthetic records only** over loopback HTTP. It has no database client, no production mode, and no connection to the existing `/api/mcp` server-management API.
- The Audit service and web app have opt-in, read-only employee list and detail views. They use the platform database and a first-party Keycloak access token. The gateway cannot call them.

Neither path can submit evidence. Existing installations need no configuration or database change.

For [example conversations](../../docs/architecture/platform-interfaces/README.md#example-conversations), [deployment prerequisites and rollback](../../docs/architecture/platform-interfaces/operations.md) and [tested limits](../../docs/architecture/platform-interfaces/verification.md), see the branch guides. `./start.sh` does not start this workspace. No public connector URL or Slack app installation is included.

## Local smoke test

From the repository root with Node 22.22.3 and npm 10:

```sh
npm ci --ignore-scripts
npm test --workspace @gigachad-grc/grc-mcp-gateway
```

This builds the workspace and runs the Node test suite. It starts disposable loopback listeners, generates an ephemeral signing key, replaces only key retrieval for the signed-token smoke test and calls `list_my_audit_requests` with the official SDK. The two test identities should see `REQ-001` and `REQ-002` respectively. It needs no vendor account, external issuer, service key or database. Other tests exercise authorization denials, revocation through an injected grant resolver, transport failures and the Slack adapter.

## Client contract today

The [SDK test](src/app.spec.ts) demonstrates initialization, discovery and a tool call. `tools/list` advertises only `list_my_audit_requests`. Use `tools/call` with `{"name":"list_my_audit_requests","arguments":{}}` as the method parameters. Identity comes from the verified principal, never the arguments. The result includes a short text summary and `structuredContent: { synthetic: true, requests: [...] }`. See the [exact example](../../docs/architecture/platform-interfaces/operations.md#check-the-synthetic-mcp-gateway).

There is no cursor, workspace selector, record-detail tool or write tool in this sandbox. It is stateless: the client sends an access token with every POST. A discovery response alone neither grants access nor tests an assistant application.

## Optional sandbox issuer

`npm start --workspace @gigachad-grc/grc-mcp-gateway` runs the compiled entry point. Without `GRC_MCP_SYNTHETIC=true` it exits without listening. To use a **disposable** issuer after building, supply all of these settings:

- `NODE_ENV=development`, `GRC_MCP_SYNTHETIC=true`.
- `GRC_MCP_ISSUER`: exact HTTPS issuer; `GRC_MCP_JWKS_URI`: HTTPS key URL on the same origin.
- `GRC_MCP_RESOURCE`: canonical HTTPS resource ending in exactly `/mcp`, e.g. `https://gateway.example/mcp`. It must be the token's only audience.
- `GRC_MCP_CLIENT_ID`: the one approved test client. `GRC_MCP_SUBJECT_A` and `GRC_MCP_SUBJECT_B`: distinct test issuer subjects. **Do not configure real users.**

The sandbox expects RS256 access tokens with `kid`, `sub`, `iat`, `exp`, `jti`, `client_id` or `azp`, `organization_id=11111111-1111-4111-8111-111111111111` and scope `audit:self:read`. It accepts `at+jwt` or Keycloak's `JWT` header with `typ=Bearer` in the payload. The static subject bindings are fixtures, not revocable platform grants. Restart to change them.

Only `127.0.0.1:3100` is bound. `POST /mcp` accepts stateless Streamable HTTP with a bearer token. `GET /.well-known/oauth-protected-resource/mcp` advertises the configured issuer and resource. Discovery does not provision an authorization server, clients or TLS. An isolated TLS test proxy must forward to the loopback host and port with the matching upstream `Host`; requests with an unexpected `Origin` are rejected. Do not publish this listener or add production ingress.

## Employee reads

For a nonproduction test tenant only:

1. Enable the `audit` module in the organization's `settings.enabledModules`. Set `GRC_EMPLOYEE_READS_ENABLED=true` and `GRC_EMPLOYEE_READS_ORGS` to an explicit comma-separated list of organization UUIDs on Audit. No wildcard. Use a strong shared `GRC_EMPLOYEE_READS_CURSOR_SECRET` for multiple replicas; otherwise cursors are valid only in the originating process.
2. Configure Keycloak to issue a `Bearer` access token with `organization_id`, `azp=grc-frontend` (or `GRC_EMPLOYEE_WEB_CLIENT_ID`), `aud` including `grc-services`, and an expiry. Ensure the issuer matches the service verifier. API keys, development headers and external auditor sessions do not work. No realm configuration has been changed.
3. Follow the [first-party build instructions](../../docs/architecture/platform-interfaces/operations.md#build-the-web-client) with `VITE_ENABLE_DEV_AUTH=false` and `VITE_GRC_EMPLOYEE_READS_ENABLED=true`. Dev Login and Vite development mode cannot exercise this flow. Open **Audit → My Audit Requests** for legacy assignments or choose **My audit requests in …** on a workspace card. `/my/audit-requests?workspace=<id>` preserves the workspace when paging and opening details. The server rechecks the active local user, tenant, workspace and assignment; the query string does not grant access.

`GET /api/audit-requests/self` supports `status`, UTC `dueBefore`, `limit` (1–25) and an opaque signed `cursor`. `GET /api/audit-requests/self/:id` returns a limited detail view. Both require `X-Workspace-Id` for workspace records. Omitting it only permits legacy organization-wide requests in single-workspace mode with no active workspace. Only internal evidence requests on non-portal audits are included. Control resolution remains explicitly unresolved; private notes, attachments and portal fields are not returned.

For the full [query and response contract](../../docs/API.md#employee-audit-requests), use the API reference. These local checks after installation do not require a running vendor client:

```sh
npm run prisma:generate -w @gigachad-grc/audit
npm run build -w @gigachad-grc/shared
npm run build -w @gigachad-grc/audit
npm run test:ci -w @gigachad-grc/audit
npm test -w @gigachad-grc/controls -- --runInBand audit-eligibility
npm test -w frontend -- MyAuditRequests
```

Optional PostgreSQL test: initialize an **empty disposable** PostgreSQL 16 database named `grc_employee_test` at `127.0.0.1` with the shared Prisma schema. Set `GRC_AUDIT_TEST_DATABASE_URL` to that database's PostgreSQL URL, then run `node --test services/audit/test/self-requests.postgres.test.mjs`. The test creates two tenants in a rolled-back transaction. It skips without this explicit URL.

## Still gated

The [Slack DM adapter](src/slack/dm-intake.ts) verifies signed messages and requires injected installation, link and durable receipt providers. No Slack route, message storage or delivery is enabled. The [Controls eligibility policy](../controls/src/evidence/audit-eligibility.ts) needs authoritative permissions, retention proof and domain wiring before listing evidence. No speculative eligibility results are returned.

Before real remote use: test approved client registration and token exchange against the deployed issuer, implement revocable grant storage and access logging, connect a typed service client using a distinct delegated audience, and verify Claude, Codex and Slack against a sandbox tenant. Do not forward a gateway bearer to Audit. See [release gates](../../docs/architecture/platform-interfaces/delivery.md) for the remaining work.
