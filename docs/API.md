# API reference

The running services generate the authoritative OpenAPI documents. This file documents discovery, routing, and authentication conventions rather than duplicating every DTO.

## Live Swagger documents

Local Docker exposes each service on a loopback debugging port:

| Service    | Swagger                          |
| ---------- | -------------------------------- |
| Controls   | `http://localhost:3001/api/docs` |
| Frameworks | `http://localhost:3002/api/docs` |
| Policies   | `http://localhost:3004/api/docs` |
| TPRM       | `http://localhost:3005/api/docs` |
| Trust      | `http://localhost:3006/api/docs` |
| Audit      | `http://localhost:3007/api/docs` |

Use those documents for request bodies, query parameters, response shapes, and role requirements on the running revision.

## Base URL

The local application origin is:

```text
https://localhost
```

API paths are same-origin:

```text
https://localhost/api/controls
https://localhost/api/frameworks
https://localhost/api/policies
```

The self-signed local certificate requires browser trust or `curl -k`. Direct service ports are for local debugging and Swagger, not public deployment.

Production base URLs are deployment-defined. No hosted `api.gigachad-grc.com` service is supplied by this repository.

## Authentication

### Local development

The canonical local Compose stack runs backends with `NODE_ENV=development` and builds the frontend with `VITE_ENABLE_DEV_AUTH=true`.

```bash
curl -k https://localhost/api/controls
```

The development guard injects a local admin context. It cannot be enabled in production and does not apply to [employee audit requests](#employee-audit-requests).

### Production

Production uses the configured JWT or persisted API-key path. Obtain JWTs through the deployment's Keycloak/OpenID Connect flow or create API keys through the authenticated account workflow.

Do not send `x-user-id` or `x-organization-id` as a substitute for authentication. Those values are derived or validated by the backend/proxy path.

There is no generic email/password endpoint at `/api/auth/login`.

## Verified route groups

The current gateway routes include:

```text
/api/controls
/api/evidence
/api/frameworks
/api/mappings
/api/policies
/api/vendors
/api/vendor-assessments
/api/contracts
/api/questionnaires
/api/knowledge-base
/api/trust-center
/api/audits
/api/audit-requests
/api/findings
/api/risks
/api/integrations
```

Controls also has a gateway catch-all for other implemented `/api` controllers. Use Swagger to verify exact paths.

## Employee audit requests

Audit serves two read-only GETs against platform data. This [nonproduction pilot](architecture/platform-interfaces/operations.md) is [off by default](ENV_CONFIGURATION.md#employee-audit-reads). Neither route accepts a body. Successful responses use `Cache-Control: private, no-store`.

### Authentication and scope

Even in development, send a first-party Keycloak **access token** (RS256, `kid`, matching issuer). It needs a nonempty `sub`, an allowlisted `organization_id` UUID, payload `typ=Bearer`, `azp=grc-frontend` (or the configured web client), `aud` equal to or including `grc-services`, and a future numeric `exp`. Dev Login, identity headers, API keys, portal sessions and MCP tokens cannot substitute.

Audit checks the active local user, active organization with `audit` enabled, and assignment on each read. Only undeleted `evidence` requests assigned to that user on undeleted internal, non-external audits with the portal disabled qualify. Admins get no wider view.

Send one `X-Workspace-Id` for an active workspace the user belongs to. The web page `/my/audit-requests?workspace=<id>` maps its selector to this header; `workspace` is not an API filter. Omission selects only legacy, workspace-less audits when multi-workspace mode is off **and** no active workspace exists. Both workspace and request IDs must match `^[A-Za-z0-9_-]{1,128}$`.

### List and detail

`GET /api/audit-requests/self` lists the caller's assignments:

```http
GET /api/audit-requests/self?status=open&dueBefore=2027-02-01T00:00:00Z&limit=10 HTTP/1.1
Host: localhost
Authorization: Bearer <web-access-token>
X-Workspace-Id: ws-a
```

The only list parameters are optional and single-valued:

- `status`: `open`, `in_progress`, `submitted`, `under_review`, `approved`, `rejected` or `clarification_needed`. Omit for all statuses.
- `dueBefore`: strictly earlier than the given UTC timestamp (`YYYY-MM-DDTHH:mm:ssZ`, optionally 1–3 fractional digits before `Z`). Excludes undated requests.
- `limit`: integer 1–25, default 25; no leading zero.
- `cursor`: use the previous `nextCursor` unchanged. The signed cursor binds the caller, organization, workspace, filters (including timestamp spelling) and page size. Restart without it if invalidated.

Results sort by `dueDate` ascending (null last), then `id` ascending. Dates are UTC strings or `null`. `nextCursor` is `null` on the last page, including an empty `items` list.

```json
{
  "items": [
    {
      "id": "request-1",
      "requestNumber": "REQ-001",
      "title": "Access review",
      "status": "open",
      "dueDate": "2027-01-15T00:00:00.000Z"
    }
  ],
  "nextCursor": null
}
```

`GET /api/audit-requests/self/:id` takes the returned `id`, not `requestNumber`, and no query parameters:

```http
GET /api/audit-requests/self/request-1 HTTP/1.1
Host: localhost
Authorization: Bearer <web-access-token>
X-Workspace-Id: ws-a
```

Detail returns the item directly, adding `description` (string), `requirementRef` (string or `null`), `control: null`, `controlResolution: "unresolved"` and `availableActions: []`. Neither read exposes private notes, attachments or portal fields. There is no employee evidence listing or submission operation.

### Employee read errors

Use HTTP status, not message text. Audit errors include `statusCode`, `message`, `error`, `timestamp` and `path`.

- `400`: nonzero body length or transfer encoding, malformed ID, unknown/repeated/invalid filter, any detail query, or invalid cursor.
- `401`: missing, invalid or expired JWT, invalid organization claim or invalid subject.
- `403`: verified token lacks `exp` or has the wrong client, type or audience; organization not allowlisted, inactive user or organization, disabled module, or missing workspace access or selection.
- `404`: pilot disabled (before JWT verification), or detail absent or outside the caller's assignments. An authorized list with no matches returns `200`, not `404`.
- `429`: Audit throttling (default 100 requests per 60 seconds per route and client IP).

## Health

Each service exposes direct health routes:

```bash
curl http://localhost:3001/health
curl http://localhost:3002/health
curl http://localhost:3004/health
curl http://localhost:3005/health
curl http://localhost:3006/health
curl http://localhost:3007/health
```

`/health/live` and `/health/ready` are also implemented by the shared health controller where included.

The local gateway does not route the bare `/health` path to a backend; use a direct loopback port for local service health.

## Example reads

```bash
curl -k https://localhost/api/controls
curl -k https://localhost/api/evidence/stats
curl -k https://localhost/api/frameworks
curl -k 'https://localhost/api/risks?page=1&limit=20'
curl -k https://localhost/api/audits
curl -k https://localhost/api/integrations/types
```

## Runbook step order

`PUT /api/bcdr/runbooks/:id/steps/reorder` takes a runbook UUID and a JSON body such as `{"stepIds":["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222"]}`. Supply **every** step UUID exactly once in the desired order (1–1,000 IDs, not step numbers). Success renumbers from 1 atomically and returns `{"success":true}`. Invalid input or a mismatched set gives `400`; a missing, deleted or other-tenant runbook gives `404`. On `409` reload the steps before retrying.

## Demo seed endpoints

`GET /api/seed/status` returns `demoDataLoaded`, `hasExistingData` and `dataSummary`. `GET /api/seed/summary` returns organization counts, not a deletion preview. Mutations require `admin`, `super_admin` or `owner` and are forbidden in production (`403`).

- `POST /api/seed/load-demo` creates a tracked import. It returns `409` if demo data is already loaded or the organization has controls, vendors, correlated employees or non-deleted frameworks.
- `POST /api/seed/reset` requires exactly `{"confirmationPhrase":"DELETE ALL DATA"}` (wrong phrase: `403`). Despite the phrase, this removes only the current organization's tracked import. Users, permission groups, API keys and unrelated data survive. Missing or invalid import manifests (including legacy imports) or conflicting fixture dependencies cause `409`, not a blanket reset. File cleanup is best effort after database commit.

## Policy deletion and retention

`DELETE /api/policies/:id` (`admin` or `compliance_manager`) soft-deletes the policy, records the active local actor and returns `{"success":true}`. A missing policy or active actor in the organization gives `404`. Current and historical files remain in storage.

`POST /api/retention-policies/:id/run` (admin; `:id` is the retention policy) defaults to `{"dryRun":true}`. For `policy_versions`, only action `delete` with `{"dryRun":false}` prunes versions older than `retentionDays` (1–3,650 days). It protects the current version and file, all newest timestamp ties, and blobs still referenced by any policy or version. Check `error`, `recordsFound` and `recordsProcessed` even on HTTP success: a failed run can report partial progress.

## Integrations

Catalog metadata does not guarantee a verified connector. Test the upstream account, run a manual sync, inspect connector errors, and compare the evidence with the provider.

See [Integration implementation status](INTEGRATION_IMPLEMENTATION_STATUS.md).

## MCP

Controls manages the three local stdio servers under `mcp-servers/` through authenticated `/api/mcp/*` routes. These are not an inbound MCP endpoint.

The separate [synthetic sandbox](../services/grc-mcp-gateway/README.md) listens only on `127.0.0.1:3100` when enabled. `GET /.well-known/oauth-protected-resource/mcp` advertises discovery metadata. Stateless `POST /mcp` takes a gateway-audience bearer with `audit:self:read` (64 KiB request limit). Its only tool, `list_my_audit_requests({})`, returns `structuredContent` with `synthetic: true` and up to 25 fixture `requests` (`requestId`, `requestNumber`, `title`, `status`, `dueDate`, `revision`).

The sandbox cannot read Audit or submit evidence. Never forward its bearer to the web API. The signed Slack DM adapter has no HTTP route, persistence or delivery wired in; existing Slack integrations do not enable it.

## API change policy

The APIs are currently unversioned. Treat endpoint and DTO changes as potentially breaking, regenerate clients from live OpenAPI, and pin clients to a tested application revision.
