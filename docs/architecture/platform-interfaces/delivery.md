# Delivery plan and release criteria

[Architecture](README.md) · [Identity and runtime](trust-and-runtime.md) · [Workflow specification](audit-evidence.md)

**Current status:** `fix/platform-interfaces-qa` implements parts of A and B. Neither has met its full exit criteria. The standalone gateway uses fixtures; the opt-in employee web view reads Audit directly. No live client, submission or messaging path joins them. The product still works without a client subscription, Slack installation or cloud model.

Use the [operator guide](operations.md) to run or disable today's code. The [verification record](verification.md) separates measured results from the targets below. See the [changelog](../../../CHANGELOG.md#platform-interfaces-and-qa) for fixes that also affect ordinary installations.

## Delivery sequence

Owners are functions, not staffing commitments. A package is complete when its exit test passes and the owner supplies the evidence. A and B can proceed in parallel. C–G are planned; no release flags for these later stages exist yet.

### A · Compatibility and deployment spike — Platform + Identity

- **Implemented:** [Node workspace](../../../services/grc-mcp-gateway/README.md), loopback SDK transport, protected-resource metadata, fixture-only `list_my_audit_requests`, verifier and signed Slack DM intake library. [PR validation](../../../.github/workflows/pr-validation.yml) includes a standalone build/test path with no Prisma generation. This is not a deployed service.
- **Remaining:** prove two distinct users against Keycloak, issuer discovery and downstream audience exchange, including revoked access. Supply real installation, account-link and durable receipt providers for Slack before exposing callbacks.
- Test actual Claude and Codex clients on supported execution networks, plus a sandbox Slack app installation, signed DM and account-link flow. Record app versions, registration methods, callbacks, network path, enabled workspace features and approved data boundaries. Native Slackbot is optional.
- **Exit:** both MCP clients discover and call the same tool under different user grants; the sandbox DM maps to the same local actor. Demonstrate rejection of a wrong audience and a revoked grant. If exchange or client registration fails, resolve broker/issuer compatibility before connecting a real tenant. Continue B independently.

### B · Self-scoped API — Audit + Controls

- **Implemented:** [employee list and detail](../../API.md#employee-audit-requests), first-party token checks, workspace and assignment filtering, signed paging, opt-in web pages and a standalone [Controls eligibility predicate](../../../services/controls/src/evidence/audit-eligibility.ts). The predicate is not a live evidence endpoint.
- **Remaining:** supply authoritative Controls permissions, canonical control resolution and retained-version proof; wire eligibility and submission-status reads. Define shared contracts, generate clients and compare the web and service outputs against the same test tenant.
- **Exit:** four read operations pass two-organization and multi-workspace fixtures. List/detail/status agree, inaccessible IDs disclose nothing, and no employee acquires global request-edit rights. Include legacy rows, null dates, ambiguous control codes, no evidence and revoked membership.

### C · Read-only connections — Gateway + Operations, after A and B

- Wire the four read handlers to real APIs. Add grant storage, audit events, admin opt-in and disconnect, redaction and quotas. Ship the dedicated Slack DM read experience and client setup guides. Provide a useful menu if natural-language interpretation is unavailable.
- Extend the existing Node 22 workspace with a container build, production environment schema, example configuration with no secrets, readiness/liveness, Compose development and production profiles, ingress priorities, Helm opt-in values, network policy and monitoring. Bind exact remote routes without exposing internal APIs or shadowing `/api/mcp`. Validate both enabled and disabled deployments.
- Extend [PR validation](../../../.github/workflows/pr-validation.yml), [security checks](../../../.github/workflows/security.yml), [image builds](../../../.github/workflows/build-push.yml) and [deployment](../../../.github/workflows/deploy.yml) for the new workspace, including shared build dependencies, image scanning and rollback. Do not add the gateway to a Prisma migration loop.
- **Exit:** same employee sees the same permitted IDs and state in all clients; disabling a client immediately stops new reads and leaves the existing web, REST, stdio and portal paths working. Run one approved tenant read-only before enabling proposals.

### D · Submission and review core — Audit + Web, after B

- Implement additive migrations, version retention, explicit disclosure filtering, intent lifecycle, separate submit/review permissions, claim and decision commands, history, idempotency and transactional outbox. Use the existing migration process described in [deployment](../../DEPLOYMENT.md). Add UI for preview, cancel, claim, review, clarification and receipt recovery. Keep features off.
- **Exit:** database integration tests prove one committed attempt under concurrent confirmations, rollback on missing activity/outbox, different reviewer, immutable version retrieval and no portal disclosure, including after a portal is enabled. Existing change paths cannot bypass the new state machine. No write pilot if file retention or permission enforcement is unresolved.

### E · Cross-client confirmation — Slack + Gateway, after C and D

- Enable only the proposal tool. Add private Block Kit preview and actions with durable acknowledgement, replay protection and web fallback. Confirmation, cancellation and review are absent from MCP discovery and blocked if directly invoked. Display the originating client, exact artifact version and audience to the human.
- **Exit:** start in Claude, confirm in Slack, check from Codex, review on the web and observe the same outcome in all three clients. Repeat starting from each client. Exercise cancellation, expiry, stale evidence, revoked access, reassignment, double-click, timeout after commit and loss of Slack delivery. Verify model output cannot finalize an intent.

### F · Proactive operations — Controls + Operations, after E

- Connect the outbox relay and notification worker. Start with decision DMs and quiet-hour-aware due reminders. Add delivery receipts, bounded retries, dead-letter inspection, operator redrive and user opt-out. Keep request status available through polling independent of delivery.
- **Exit:** demonstrate queue outage and recovery, failed-installation suppression, rescheduling across timezone changes and removal of an assignee between enqueue and delivery. Observe a full reminder and review cycle with the pilot group before expansion.

### G · Domain expansion — Product + module owners, after pilot review

Prioritize assigned tasks and risk reads, then vendor status and approved trust answers, then reporting and draft workflows. Use the [candidate catalog](README.md#scope-after-the-pilot). For each addition supply representative prompts, data classification, API contract, negative authorization fixtures, exact citations, a manual fallback, version policy and rollback switch. Expand the admin view with grant history and workflow controls. Autonomous approval, raw file transfer and public channel disclosure require separate decisions.

## Release checklist

**Test evidence required for every release**

- **Contracts:** strict input/output and error fixtures; version negotiation; paging stability; no undeclared tools; empty versus failed results; equality of IDs and revisions for identical principals. Test with an MCP harness in CI and actual clients in staging. Do not use live enterprise data for CI.
- **Identity:** two organizations, two workspaces, multiple users with different Keycloak and local IDs, a disabled user, an org-wide record, one reviewer and an external auditor. Exercise every self route by ID, cursor and link. Assert tenant separation, revoked access, missing scopes, reviewer independence and that an unlinked Slack user sees no record data.
- **Content:** seed harmless instruction-like text and private labels in fixture records. Confirm projections exclude internal notes, provider-restricted fields, hidden resource identifiers and storage information. Check rendered Slack messages, model outputs under controlled test prompts and platform logs. No channel disclosure.
- **Reliability:** run parallel submissions, failure between each database write, dead-letter replay, client disconnects, gateway restart and provider downtime. Validate no duplicate business state or missing history. Demonstrate restoration of the previous service versions with additive schema intact.
- **Compatibility:** run root `npm run validate:docs`, workspace lint/build/tests, `npm run ci:build:frontend`, deployment contract checks and clean-stack tenant/RBAC tests. Exercise old clients and outbound MCP workflows with all new flags off. Verify CI actually executes the new workspace. Publish a redacted trace, test report and rollback rehearsal with the release.

**Proposed operating targets, not measurements:** monitor gateway p95 latency under 2 seconds for metadata reads at agreed pilot load, excluding client model time; Slack acknowledgements p99 under 2 seconds; successful delivery or visible failure within 5 minutes; 100% of accepted mutations with a matching activity record. Track errors by tool and client, authorization denials, queue age, dead letters and confirmation expirations. No raw record identifiers in metric labels.

**Pilot decision:** baseline the current completion time and number of web visits with the same tasks and user group. Measure correct answers against backend IDs, successful completion without switching to the full GRC UI, time from assignment to submission, abandonment and manual corrections. Review the first 20 representative runs with GRC; target at least 18 completed correctly without GRC operator intervention in the employee steps, excluding the required independent review. Do not expand on a sample lacking any client or the clarification path. Any unauthorized disclosure, duplicate submission or missing audit record blocks release regardless of adoption.

## Safe rollout and reversal

**Future connected deployment only.** The following switch names and migration stages are design requirements, not configuration for this branch. For today's two independent pilots use [Disable or roll back](operations.md#disable-or-roll-back).

1. **Expand:** back up and rehearse restore. Ship additive tables, optional fields and indexes, then compatible readers with all changes off. Backfill and reconcile legacy mappings and disclosure state in bounded batches. Leave ambiguous rows unmodified and out of the pilot. Only Controls runs shared migrations.
2. **Enable:** require both deployment flags and an explicit tenant/client allowlist. Enable `interfaces.read`, then `slack.dm`, then `audit.proposals`, then `audit.confirmations`, finally `interfaces.notifications`. Separate kill switches for read, propose, confirm and delivery. Start with synthetic fixtures, then one internal workspace and opt-in employees. No automatic enrollment.
3. **Stop:** for a disclosure or identity issue, disable ingress, revoke affected grants and suspend queued deliveries immediately. For write failures disable proposals and confirmations together, invalidate pending intents, and preserve read access if safe. Keep reviewer access for previously submitted items. Compare receipts, activity and outbox before resuming.
4. **Revert:** drain or quarantine jobs, roll back adapters and remove dedicated routes. Preserve data, historical controls and visibility enforcement. Once submissions exist, retain a compatible domain version that enforces disclosure and transitions; never roll back to a reader that exposes private submissions. Use a forward fix or a deliberate audited compensating action for committed data. Do not drop new tables as an emergency rollback.

## Decisions before real data

- **Identity owner:** confirm issuer capabilities and approved registration/network paths per client. Until proven, synthetic staging only.
- **GRC and privacy owners:** approve the pilot workspace, field classifications, processing locations, retention and reviewer role. Until approved, no live results or outbound messages.
- **Platform owner:** demonstrate immutable evidence retention, disablement and restoration; choose a supported backup strategy. Until proven, read-only.
- **Slack administrator:** authorize installation and account linking. Without Slack, use the web confirmation fallback and record the no-browser pilot as incomplete.
