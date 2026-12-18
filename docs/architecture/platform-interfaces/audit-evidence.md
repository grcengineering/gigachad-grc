# Pilot specification: my audit evidence

[Architecture](README.md) · [Trust and runtime](trust-and-runtime.md) · [Delivery](delivery.md)

**Target acceptance story:** an employee asks Claude, Codex or Slack for assigned evidence requests, reviews a control and eligible artifact, confirms the exact submission privately, and checks the result from another client. A different authorized reviewer decides in the web app. The same request ID, revision and audit history appear everywhere. A Slack-linked employee need not open the web application.

## Implemented subset

- [My Audit Requests](../../help/audit/requests.md) uses two first-party GET routes. The [current API contract](../../API.md#employee-audit-requests) is authoritative. Lists return `items` and `nextCursor`, not a total, revision or generated link. Detail adds the description and requirement reference. `controlResolution` is `unresolved` and `availableActions` is empty. Status is the request's status, not a submission receipt.
- The [MCP sandbox](../../../services/grc-mcp-gateway/README.md) implements only a fixture list, with no arguments, filters or database access. Its `revision` is sample data. It does not call either GET route.
- The [Controls predicate](../../../services/controls/src/evidence/audit-eligibility.ts) evaluates supplied records and access decisions. It cannot independently establish permissions or retention. Policy document cleanup elsewhere in the branch is not proof that an audit evidence version is immutable.

The remaining sections specify future behavior. There are no new intent, submission, reviewer, grant or outbox tables or employee mutation routes in this branch.

## Reuse and gaps

The current [request controller](../../../services/audit/src/requests/requests.controller.ts) supports `assignedTo` as a query filter, not as a self-only authorization rule. Its generic edits are for privileged roles. The [request service](../../../services/audit/src/requests/requests.service.ts) and [library](../../../services/controls/src/evidence/) do not together implement the employee submission transaction below. Do not expand generic edit rights to solve this.

The [schema](../../../services/shared/prisma/schema.prisma) already contains `AuditRequest`, `AuditEvidence`, `Evidence`, `EvidenceControlLink` and `AuditActivity`. An approved library item is not an accepted audit submission. The [external portal](../../../services/audit/src/portal/portal.controller.ts) currently projects attached evidence metadata. Start with internal audits only, portal disabled, and add explicit publication filtering before any new item can be attached. Simply switching on a portal later must not publish employee submissions.

## Contract v1 (proposed)

Audit owns `/api/audit-requests/self` and the methods below. Register static routes before the dynamic `:id` handler, and test Traefik ordering. The gateway uses fixed typed methods. The web app uses the same underlying application service with its own authenticated principal. Scopes below are additional requirements for delegated clients, never a substitute for platform permissions.

1. `list_my_audit_requests` → `GET /self` relative to `/api/audit-requests`. Scope `audit:self:read`. Optional status, due-before (UTC), limit and opaque cursor. Return only requests currently assigned to the actor, sorted by due date then ID, null dates last. Include request ID, number, permitted title, status, due date, revision and canonical link. No organization totals.
2. `get_my_audit_request` → `GET /self/:id`. Same scope. Return the summary plus a permitted description, requirement reference, visible control summary and available actions. Return an unresolved-control indicator without guessing. Do not return the raw Prisma object, internal comments or audit team roster.
3. `list_eligible_evidence` → `GET /self/:id/eligible-evidence`. Requires `audit:self:read` and `evidence:metadata:read`, including library rights. Return paginated IDs, approved display labels, versions, collection and validity dates. An empty set is not permission to upload a new file.
4. `get_submission_status` → `GET /self/:id/submissions/latest`. Scope `audit:self:read`. Return current request status, latest attempt ID if any, item review states, timestamps and explicitly employee-visible clarification. If there is no submission, report that fact, not a fabricated status.
5. `propose_audit_submission` → `POST /self/:id/submission-intents`. Requires the read scopes plus `audit:self:propose` and the new `audit_request:submit_assigned` permission. Accept an expected request revision and one existing evidence ID with version in v1. Return the exact preview, expiry, intent ID and available human confirmation surfaces. This creates a short-lived intent **only**; it does not change the request. Not enabled in the read pilot.

Use closed JSON schemas, UTC ISO timestamps, opaque identifiers and integer revisions. Reject unknown fields, including actor, organization, assignee, role and status overrides. Bind cursors to grant, resource and filters. Return typed `structuredContent` plus a short matching human summary and source link. Use `isError` for domain errors, JSON-RPC errors for protocol failures and proper HTTP auth challenges. Never turn an error into “no outstanding work.” Additive optional fields can stay in v1; incompatible changes require a new schema/tool version and a deprecation window.

Illustrative proposal, using synthetic IDs (the gateway supplies correlation and an idempotency key):

```json
{
  "requestId": "req_12",
  "expectedRevision": 7,
  "evidenceId": "ev_42",
  "evidenceVersion": 3
}
```

```json
{
  "intentId": "int_81",
  "state": "awaiting_confirmation",
  "preview": {
    "requestNumber": "REQ-012",
    "control": "AC-001",
    "evidenceLabel": "Quarterly access review",
    "evidenceVersion": 3,
    "from": "in_progress",
    "to": "submitted",
    "audience": "internal audit team"
  },
  "expiresAt": "2026-12-18T21:30:00Z",
  "confirmationSurfaces": ["slack_dm", "authenticated_web"]
}
```

### Human-only commands

- `POST /api/audit-requests/self/submission-intents/:intentId/confirm` or `…/cancel`: authenticated web action or verified Slack interaction, bound to the same person, tenant and workspace. Only the trusted confirmation adapter can supply a single-use action proof. Require a separate purpose/audience from MCP; never register either command as a tool. Load saved payload server-side, never accept replacement evidence on confirm. Offer a web fallback if DM delivery fails. A denial or expiry changes only the intent.
- `POST /api/audit-requests/:id/submissions/:submissionId/claim` then `…/review`: authenticated reviewer UI with expected revision on both commands. Claim atomically reserves the pending attempt and returns its new revision. Review takes a decision and separate employee-facing reason, required for clarification or rejection. Require assigned audit-team membership and `audit_request:review` in addition to the review role. No self-review even for an administrator. Neither operation publishes externally.
- Add a confirmation page alongside the existing [self-only view](../../../frontend/src/pages/MyAuditRequests.tsx), and extend [request detail](../../../frontend/src/pages/AuditRequestDetail.tsx) for review. Use `/my/audit-requests/:id?workspace=<id>` for workspace links, not the privileged detail API. Link visits only render state. Do not issue remote links until the target deployment and selected workspace are known.

## Policy and consistency

1. Resolve the current local actor. Apply organization and active workspace access through the parent `Audit`; require `assignedTo = actor.id` on every self read, proposal, confirmation and status check, including reads by ID. Exclude deleted records. For a multi-workspace pilot require exact non-null workspace matches; allow legacy nulls only in explicitly single-workspace organizations with org-wide access. Never union all workspaces. Recheck policies on every call.
2. Pilot only internal, portal-disabled, evidence-category requests in fieldwork or testing for writes. Allow read-only history to authorized assignees. `AuditRequest.controlId` is optional text; resolve to `Control.id` via an unambiguous tenant-allowed UUID or business code, including permitted system controls. Require a matching `ControlImplementation` for the tenant and workspace. Missing, duplicate or stale mappings block proposing; route the employee to a GRC owner. `requirementRef` alone is not a control link.
3. Controls owns evidence eligibility. Require read and permitted internal-sharing rights, matching `EvidenceControlLink` and implementation, `approved`, not deleted or expired, current validity window and request freshness policy. Require a retained immutable file version or content-addressed snapshot and verified digest. Recheck actual validity at confirmation, not just `isExpired`. If retention cannot be guaranteed, exclude the artifact. Never copy file bytes through MCP or accept an arbitrary URL.
4. Use a shared, domain-owned eligibility predicate for lookup and final validation. In this shared-Postgres deployment Controls returns authorized candidates and an exact version reference. The Audit transaction revalidates relevant local rows through a narrow read-only shared repository, locking request, audit, implementation, link and evidence in consistent order, with revision checks. Never hold a database transaction open while calling another service. If the domains later move to separate stores, require a version reservation/retention contract before enabling writes there.
5. Add a dedicated, initially unassigned submit permission. Assignment does not grant generic library browsing, global PATCH, uploader rights or review authority. Keep viewers read-only unless explicitly granted the narrow action and necessary record rights. Route all status-changing paths for pilot-managed requests (including existing PATCH, import and web actions) through the same transition rules, or reject them. Reassignment, version changes and policy revocation invalidate outstanding previews.

## Storage and transitions

Use additive migrations in the shared Prisma schema, applied through Controls only. Proposed logical records:

- `ConnectionGrant` and `SlackInstallation` / `SlackUserLink` (Controls): issuer, client, subject, local user, org, workspace, approved scope set, expiry, revocation and secret references as applicable. Enforce uniqueness by installation and Slack principal for the active context. No plaintext OAuth or bot secrets.
- `AuditRequest.revision` and `managedSubmission` flag; optional canonical control UUID alongside the legacy reference. Resolve legacy values in batches and report conflicts for manual review. Do not change historical IDs or infer visibility.
- `SubmissionIntent` (Audit): actor, org, workspace, originating client/grant, canonical payload hash, expected request and evidence versions, preview, expiry and consumption state. Uniqueness on tenant, actor, operation and idempotency key. Collapse identical live proposals across clients. Rate-limit new proposals and confirmation DMs.
- `AuditSubmission`: immutable attempt ID, unique intent ID, request and attempt number, submitter, versioned evidence reference and digest, timestamp and decision history. Add attempt reference and explicit disclosure state to `AuditEvidence`. Preserve old visibility rules only for verified legacy rows; new entries are internal. Reconcile historical visibility before cutover. Filter portal lists, detail, counts, exports and downloads consistently.
- `OutboxEvent`: event ID, aggregate ID and revision, type, safe references, dispatch state, attempts and lease. Unique logical event per aggregate revision and type. Index self-list queries by org, assignee, due date and ID; index expiries and pending dispatch.

On confirm, validate current grant and rights again, lock and consume the live intent, compare revisions and authorize the transition. In **one transaction** create an attempt and pending `AuditEvidence` with `linkedEvidenceId`, `linkedControlId`, real uploader and collection date; mark request `submitted`, set `submittedAt`, increment revision, append `AuditActivity` and emit `audit.submission.created.v1` via the outbox. Return the receipt after commit. Roll back all changes on any persistence failure.

- `open`, `in_progress`, `clarification_needed` → `submitted`. Clarification creates a new attempt, preserving the earlier record.
- `submitted` → `under_review` when a reviewer claims it. Only that authorized reviewer may decide, with an audited reassignment path.
- `under_review` → `approved` / `rejected` / `clarification_needed` maps the single pending item to `accepted` / `rejected` / `needs_clarification`. Persist reviewer, timestamps, activity, revision and `audit.submission.reviewed.v1` atomically. Never update the library's approval. Approved and rejected are terminal in v1.

Replay of a consumed confirmation by the authorized actor returns the same receipt, not another submission. A conflicting payload for the same key or stale revision returns `CONFLICT`; require a new preview. An expired intent returns `EXPIRED`. Unavailable or inaccessible IDs return indistinguishable `NOT_FOUND`; insufficient operation scope returns `FORBIDDEN`. Use `INVALID_INPUT`, `RATE_LIMITED` and `UNAVAILABLE` for recoverable client handling. If a response is lost after commit, check status by request and reconcile the intent before any retry.
