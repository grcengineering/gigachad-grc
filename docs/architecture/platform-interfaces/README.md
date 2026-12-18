# Platform-first GRC: Slack, Claude, Codex and the web

**Branch `fix/platform-interfaces-qa` · 18 December 2026 · base `d0d16f9e` · implementation through `b0f451a4`**

## Why start with evidence requests?

An engineer who owns one access review should not need to search every audit. They need the request, deadline, acceptable evidence and a way to tell when the reviewer is satisfied. GRC staff need to see who supplied what, which version was reviewed and who decided. Both needs depend on one authoritative workflow, regardless of where a conversation started.

The goal is to move routine interactions into employees' existing tools, **not** to replace the web application, copy records into chat, or give a model an administrator account. A change of client must not change the user's rights or the meaning of “approved.” Start with reads, prove they agree across clients, then add explicit human decisions.

## What runs today

1. **The existing product** still runs independently. The ordinary [Docker demo](../../DEMO.md) starts the web UI and six APIs. Controls can call local MCP servers. Existing Slack collection and notification settings do not create a conversational app.
2. **Employee web reads** are opt-in. The [assignee page](../../../frontend/src/pages/MyAuditRequests.tsx) calls [Audit's two self routes](../../API.md#employee-audit-requests) with a first-party token. Audit checks the current local user, organization, workspace and assignment in PostgreSQL. It returns a narrow list or detail, not a general search. The pilot cannot attach files.
3. **Inbound MCP is a separate experiment.** A loopback [gateway](../../../services/grc-mcp-gateway/README.md) exposes one read-only tool over Streamable HTTP. A test client receives fixtures, never Audit data. The protocol test and employee page deliberately exercise different questions: can a client invoke a tool, and can the domain identify the right assignments?
4. **Slack intake is a library, not a bot.** [DM intake](../../../services/grc-mcp-gateway/src/slack/dm-intake.ts) checks an event and asks injected providers to resolve an installation, a verified user link and a durable receipt. It does not interpret the question, query Audit or post a reply. There is no public Slack callback.

The [operator guide](operations.md) explains how to try each path and switch it off. See [verification](verification.md) for tested combinations and gaps, and the [changelog](../../../CHANGELOG.md#platform-interfaces-and-qa) for changes that apply even when both pilots are off.

## Example conversations

These examples describe the intended experience, **not commands that work in the vendor apps today**. The identifiers are fictional.

- **Claude — “What audit evidence do I owe?”** The equivalent sandbox call is `list_my_audit_requests` with `{}`. Fixture A returns `REQ-001`, “Synthetic access review,” open, due 15 January 2027 UTC. Fixture B returns `REQ-002`, “Synthetic backup review,” in progress, no due date. The caller cannot choose another employee. A real employee can check [My Audit Requests](../../help/audit/requests.md) in an enabled test tenant instead.
- **Codex — “What control is REQ-001 for, and can I use the last access review?”** A connected client would need an authorized detail lookup and an eligible, retained evidence version. Today's web detail can show the description and requirement reference. It reports the control as unresolved. Do not guess a control, upload a repository file or treat a library approval as an audit decision.
- **Slack DM — “Submit the approved review for REQ-001.”** The planned flow previews the request, evidence version and audience. Only the employee can confirm the exact selection on a trusted surface. A different reviewer decides. No current adapter creates that preview or performs the submission; use the existing audit team's process.
- **Follow-up — “Was it accepted?”** The web view shows request status. A future submission receipt must distinguish the latest attempt from an earlier one, including requests for clarification. Failure to reach the service must never be reported as an empty queue or an approval.

## Target design

The rest of this page describes the destination. The arrows between external clients, the registry, live Audit data and the delivery worker are **planned**, not a deployment diagram.

- [Architecture decisions and system boundaries](#architecture-decisions)
- [Identity, transport, privacy and operations](trust-and-runtime.md)
- [First workflow: contracts, data changes and state transitions](audit-evidence.md)
- [Implementation sequence, verification, rollout and rollback](delivery.md)

### What changes

Today, the [Controls MCP client](../../../services/controls/src/mcp/mcp-client.service.ts) starts local tools over stdio. The [evidence](../../../mcp-servers/grc-evidence/src/index.ts), [compliance](../../../mcp-servers/grc-compliance/src/index.ts) and [AI](../../../mcp-servers/grc-ai-assistant/src/index.ts) servers are useful for platform-initiated work. They are not an employee API. The [Slack connector](../../../services/controls/src/integrations/connectors/slack.connector.ts) collects workspace information and [Slack notifications](../../../services/controls/src/notifications/slack.service.ts) send messages. Neither establishes an employee's delegated authority to change a GRC record.

The missing piece is an **inbound** interface to business operations. An MCP tool, a Slack button and a web form should be different ways of calling the same operation, not three implementations.

```mermaid
flowchart TB
  clients["Claude / Codex / optional Slackbot"] -->|OAuth · Streamable HTTP| mcp["MCP adapter · /mcp"]
  slack["Slack app · DM and actions"] -->|signed events| bot["Slack adapter"]
  mcp --> registry["Allowed tools · versioned contracts"]
  bot --> registry
  registry -->|delegated call| audit["Audit · employee and reviewer operations"]
  web["Web UI"] -->|user session| audit
  registry -->|later releases| other["Controls / Risk / TPRM / Trust / Frameworks / Policies"]
  audit -->|eligible evidence and policy| controls["Controls · access, library and workspaces"]
  audit -->|one transaction| db[("PostgreSQL · request, activity, outbox")]
  db --> relay["Outbox relay → notification worker"]
  relay -->|private update| slack
  controls -->|existing internal workflows| local["Local stdio MCP servers"]
```

The diagram shows logical calls, not new public routes. Traefik terminates TLS. Keycloak authenticates people; each service authorizes the operation on the record. The gateway never connects to the GRC database, reads object storage, or gets the credentials of an evidence collector.

## Architecture decisions

1. **The domain API comes first.** Put assignment, eligibility, review and state transitions in NestJS application services. Expose narrowly scoped DTOs and OpenAPI operations. The web app uses the same handlers directly, without an MCP or LLM dependency. A new capability needs a permission, input and output schema, audit event and contract tests before a client is added. Not every capability should be offered to a model.
2. **One deployable gateway initially.** Add `services/grc-mcp-gateway` as a Node 22 NestJS workspace with separate MCP and Slack modules, independent ingress routes, credentials, quotas and off switches. Share generated domain clients and a typed operation registry; keep transport code out of `services/shared`. Split off Slack if it needs a separate trust boundary or scaling policy. Do not put the gateway in the path of existing REST traffic.
3. **Curate tools, don't proxy REST.** Each registry entry declares a stable name, schema version, domain method, read/propose classification, client allowlist, scopes, projection, timeout and audit action. Generate schemas and contract tests from the same definitions. No arbitrary HTTP, SQL, prompt execution, local process management, bulk export or generic `update_record`. Never forward `/api/mcp` management operations into remote tool discovery.
4. **Use the client's model where available.** Claude, Codex and compatible Slackbot deployments interpret language themselves. The dedicated Slack app handles reliable DMs, explicit actions and reminders. Start with buttons and supported intents. If free-form Slack chat is required without Slackbot, use a tenant-approved model adapter restricted to the same tool set and redacted inputs; otherwise return a command menu. No mandatory hosted LLM or second model call for a simple lookup.
5. **Separate proposing, confirming and deciding.** A model may prepare an exact change. Only a verified person can confirm it on a trusted surface. An independent reviewer can approve the result. Client “always allow,” a typed “yes,” or a model-supplied flag is never that proof. The first release offers no autonomous write tools.
6. **Platform-owned automation.** Keep schedules, durable state, retries and results on the server. Conversations may end without interrupting a job. Use the existing PostgreSQL and queue infrastructure before introducing another event broker. Treat notifications as hints; read back the authoritative state.
7. **Preserve self-hosting.** Remote and Slack routes are off by default. A private deployment can run the existing product indefinitely or enable only reachable clients. A remote connector's network path and data processing terms are a deployment decision, not an assumption.

## Who does what

- **Employee:** find assigned work and submit permitted evidence in private. A Slack DM can confirm a proposal started in Claude or Codex. No Slack account? Use a small authenticated confirmation page. This is an explicit exception to the no-browser goal.
- **GRC practitioner:** use the same tools for investigation, then the web app for comparisons, bulk changes, exceptions and review. Provide links to the underlying records, never a model-only version of the truth.
- **Administrator:** opt in by organization, workspace, client, tool and data classification; view grants, revoke connections, inspect delivery failures and trace activity. Reuse existing settings and audit views; separate inbound connections from outbound collector credentials.
- **External auditor:** continue using the existing portal. It cannot be used to sign into the employee gateway. External disclosure is a separate approval, not a side effect of attaching an item.

## Scope after the pilot

Grow toward 15–20 useful reads based on measured requests, not endpoint count. Candidate names below are proposals. Each domain owner must confirm API coverage, data audience and source-of-truth semantics before registration.

- **Controls / task and risk modules:** `list_my_tasks`, `get_control_status`, `get_risk_details`, `list_overdue_treatments`. Limit to visible implementations and assignments. Add draft treatment proposals later; keep risk acceptance governed.
- **Frameworks / Policies:** `get_framework_readiness`, `list_mapping_gaps`, `get_published_policy`. Return coverage denominators, timestamps and published versions. Never equate framework mapping with certification.
- **TPRM:** `search_vendors`, `get_vendor_review_status`, `list_due_reassessments`. Redact commercial terms. Intake can create a draft; purchasing approval remains separate.
- **Trust:** `search_approved_answers`, `get_trust_document_metadata`. Cite approved revisions and intended audience. Generating a draft does not authorize sending it to a customer.
- **Audit / engineering:** `list_my_findings`, `get_audit_progress`. Later allow a validated repository artifact reference through an approved integration, not arbitrary URL retrieval by the gateway.

Each future agent is a versioned workflow with an owner, explicit tool subset, trigger, processing policy, spend and runtime limits, human decision points and a cancellation path. Start with due reminders, then briefings and collection. Do not introduce one independent agent service per domain or migrate existing external trackers implicitly.
