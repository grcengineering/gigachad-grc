# Evaluating and disabling the platform interfaces

[Branch overview](README.md) · [API](../../API.md#employee-audit-requests) · [Settings](../../ENV_CONFIGURATION.md#employee-audit-reads) · [Test evidence](verification.md)

These procedures apply to `fix/platform-interfaces-qa`. Use an isolated nonproduction environment with fictional data. There is **no supported live Slack, Claude or Codex deployment** on this branch. The sandbox, Audit service and web build are independent. You do not need to run one to test another.

## Choose a starting point

- **Evaluate the ordinary product:** [start Docker Compose](../../../GETTING_STARTED.md) and open `https://localhost`. Optional [demo fixtures](../../DEMO.md) exercise existing workflows. This is not the employee login flow.
- **See what an MCP client can call:** follow the SDK check below. No database, vendor installation or external identity provider is needed.
- **Read assigned requests in the web app:** use a separate, Keycloak-backed test deployment and the instructions below. If you do not have one, run the [local component and service checks](../../../services/grc-mcp-gateway/README.md#employee-reads) instead.

For source commands, use a clean checkout, Node 22.22.3 or later **within 22.x**, and npm 10. Run from the repository root. `npm ci` replaces installed dependencies in that checkout.

```sh
git branch --show-current
git rev-parse --short HEAD
npm ci --ignore-scripts
```

## Check the synthetic MCP gateway

```sh
npm test --workspace @gigachad-grc/grc-mcp-gateway
```

This builds the workspace and runs the tests, including a local MCP SDK client. The test starts and closes its own listener; it does not leave a service running. Look for the SDK initialization and discovery tests to pass. The [synthetic tool](../../../services/grc-mcp-gateway/src/synthetic-audit.ts) takes an empty object. For the first fixture the structured result is:

```json
{
  "synthetic": true,
  "requests": [
    {
      "requestId": "req_01",
      "requestNumber": "REQ-001",
      "title": "Synthetic access review",
      "status": "open",
      "dueDate": "2027-01-15T00:00:00Z",
      "revision": 1
    }
  ]
}
```

The second fixture sees `REQ-002` instead. These are **not** rows from the demo import. The REST list uses `items`, `id` and `nextCursor`, not this result shape.

For a long-running local experiment, first provision a disposable test issuer and configure the [sandbox settings and token contract](../../../services/grc-mcp-gateway/README.md#optional-sandbox-issuer) on the gateway process. Then run:

```sh
npm start --workspace @gigachad-grc/grc-mcp-gateway
```

In a second terminal, `curl -fsS http://127.0.0.1:3100/.well-known/oauth-protected-resource/mcp` should describe the configured resource, issuer and `audit:self:read` scope. This confirms discovery only. The workspace does not provide a login server. There is no supported URL to paste into a hosted assistant; do not publish the loopback listener. Do not point a client at the Controls `/api/mcp` management API.

## Prepare an employee web pilot

Use an existing isolated stack with the [normal shared schema](../../DATABASE_SCHEMA.md), a working first-party Keycloak login and an application origin that serves the frontend and proxies `/api/audit-requests` to Audit. Preserve your existing database, service and TLS configuration. The examples below show **only the pilot-specific changes**, not a complete deployment.

1. **Plan rollback first.** Record the current image revisions and settings. Verify recoverable backups of the database and files before exercising demo or retention operations. No pilot migration, Slack installation, MCP grant or new database is required for web reads.
2. **Prepare one test organization.** Use an active organization with `audit` in `settings.enabledModules`. Keep other modules intact. Map the employee's issuer subject to the active local `User.keycloakId` in that organization. For a workspace audit, make the user a member of that active workspace.
3. **Create a known assignment.** Have an authorized audit operator prepare an internal, non-external audit with the portal off. Assign an undeleted request of category `evidence` to the employee's **local user ID** using the existing audit workflow/API. Record the workspace ID, request ID, number, title and expected due date. A newly created audit, an unassigned request or the MCP examples alone will not populate this view.
4. **Check the issuer.** A first-party access token must meet the [employee token contract](../../API.md#authentication-and-scope). Configure the web client's allowed redirects and origins for the test site. Set `KEYCLOAK_URL` and `KEYCLOAK_REALM` on Audit so its expected issuer matches `iss` exactly and signing keys are reachable. The default local Compose service address and browser-facing address differ. Do not work around this by turning off verification.

### Enable Audit first

Set the following in the **Audit process environment**, alongside its normal settings. Replace the example organization UUID with the test tenant. Supply `GRC_EMPLOYEE_READS_CURSOR_SECRET` from a secret manager for stable pagination across restarts or replicas.

```dotenv
GRC_EMPLOYEE_READS_ENABLED=true
GRC_EMPLOYEE_READS_ORGS=22222222-2222-4222-8222-222222222222
GRC_EMPLOYEE_WEB_CLIENT_ID=grc-frontend
```

Restart or recreate Audit. The supplied Compose definitions do not pass these variables through automatically. If using Compose in a test environment, explicitly map them into `services.audit.environment` in a local override. Confirm the service is healthy, then compare the signed-in user's response with the [list and detail examples](../../API.md#list-and-detail). Health alone does not prove employee access.

### Build the web client

Use a normal Vite **build**, not a dev server or `--mode test`: [AuthContext](../../../frontend/src/contexts/AuthContext.tsx) takes the development path in those modes. Substitute the actual public test issuer origin, realm and client. The URL below is illustrative.

```sh
VITE_ENABLE_DEV_AUTH=false \
VITE_ENABLE_DEV_STUBS=false \
VITE_GRC_EMPLOYEE_READS_ENABLED=true \
VITE_KEYCLOAK_URL=https://sso.example.test \
VITE_KEYCLOAK_REALM=gigachad-grc \
VITE_KEYCLOAK_CLIENT_ID=grc-frontend \
npm run build --workspace frontend
```

Serve `frontend/dist` through the test site's existing same-origin routing with SPA fallback for `/my/audit-requests` and detail links. Deploy the HTML and matching lazy chunks together. These values are public build inputs; never include the cursor secret or tokens. The stock [frontend Dockerfile](../../../frontend/Dockerfile) does not declare the pilot flag. A runtime nginx variable, `docker compose restart`, or an undeclared build argument will not enable the UI.

### Verify with the employee

1. Sign in through Keycloak. Under **Settings → Workspaces**, choose **My audit requests in …** for the selected workspace. The equivalent URL is `/my/audit-requests?workspace=<workspace-id>`. The UI sends `X-Workspace-Id` on the API request.
2. Match the known assignment. Select its title and verify the description and requirement reference. Check that the workspace remains selected when returning to the list or paging. The page offers no submission, attachment or review controls. [Employee walkthrough](../../help/audit/requests.md).
3. A workspace-less link is only appropriate for legacy organization-wide audits when multi-workspace mode is off **and** there are no active workspaces. It never aggregates workspaces. A visible menu link does not mean the tenant is allowlisted.
4. Record the build, environment, expected and observed results. Do not capture tokens, request text or employee data in the report. Keep the pilot off outside the approved test environment.

## Troubleshooting

- **Gateway exits immediately:** verify the compiled entry point and the explicit `GRC_MCP_SYNTHETIC=true` opt-in. Missing opt-in means no listener. Invalid issuer settings or a production environment prevent startup.
- **No menu entry:** check the deployed frontend artifact, not the Audit container's environment. A route missing from the SPA differs from an API returning `404`.
- **Unable to load assigned requests:** check the HTTP status against [employee read errors](../../API.md#employee-read-errors). Confirm first-party login, client, issuer, tenant allowlist and workspace selection. Reopen the first page if an older cursor is invalid.
- **A successful empty list:** check the assignee's local ID, audit type, portal setting, workspace and request category. Do not widen the employee's role to make a request appear.
- **Slack does not reply:** expected. The adapter has no deployed endpoint, account-link flow or delivery worker. Existing Slack credentials and AI provider settings do not change this.

## Disable or roll back

1. **Employee access:** remove the organization from the Audit allowlist or set `GRC_EMPLOYEE_READS_ENABLED=false` and restart all Audit replicas. Verify disabled self routes return `404`. Close existing test views; disabling the service cannot recall information already displayed.
2. **Web navigation:** rebuild with `VITE_GRC_EMPLOYEE_READS_ENABLED=false` or restore the previous frontend artifact. Verify the menu and workspace links are absent and normal audit staff pages still load. Hiding the UI alone does not disable API access.
3. **Sandbox:** stop the standalone Node process and remove its test configuration. Confirm the loopback listener is gone. Leave the existing Controls-managed MCP servers alone. There is no Slack app installed by this branch to uninstall.
4. **Whole-branch rollback:** restore the previous compatible application images as a set using the [upgrade guide](../../UPGRADE.md#rollback). Do not run schema resets. Code rollback cannot recover files pruned by retention or undo a demo reset. Preserve database and storage backups together. Do not use an older blanket reset against a tracked import.

For a future live rollout, follow the [release gates](delivery.md#release-checklist). Passing the local checks above is not approval to connect an external client.
