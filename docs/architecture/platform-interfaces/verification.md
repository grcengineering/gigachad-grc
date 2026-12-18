# Platform interface and workflow verification

[Branch overview](README.md) · [How to evaluate](operations.md) · [QA checklist](../../QA_TESTING_CHECKLIST.md) · [Release criteria](delivery.md#release-checklist)

**18 December 2026 · `fix/platform-interfaces-qa` · application revision `b0f451a4` · base `d0d16f9e`**

The local run verified the existing product workflows and parts of the new interfaces separately. It did **not** demonstrate an employee asking a live assistant for platform data. The branch is suitable for local evaluation, not a production connector rollout.

## What passed

The reported **1,088 passing checks** are the sum of the selected successful runs below. They include setup jobs and the same scenarios on different browser engines. They are not 1,088 distinct features, a full repository test count or a hosted CI result. Failed exploratory runs and repeated confirmations are not included.

- **707 API service checks:** Controls 435, Frameworks 162, Audit 51, Policies 31, Trust 14 and TPRM 14. These were selected functional suites, not all authentication or security suites.
- **20 shared and gateway checks:** 15 shared health, watermark and selected local storage cases; 5 SDK, synthetic identity and Slack adapter cases. These used local fixtures, not vendor installations.
- **31 frontend and routing checks:** 18 Vitest cases and 13 routing contracts.
- **244 Chromium checks:** two Playwright workers against a Vite development frontend, including setup. Covered static routes, interactions, persistence, keyboard navigation, policy transitions and spreadsheet review.
- **81 compatibility checks:** one setup plus 40 Firefox and 40 WebKit cases against a compiled local test build. The official Playwright 1.66.0 Linux image was used after native Firefox could not create a profile on macOS. These were selected flows, not the entire Chromium suite on every engine.
- **5 compiled-app checks:** one setup plus SPA/API routing, organization appearance persistence, theme restoration and framework activation. A local preview proxy was used, not a full production ingress or the entire clean-stack gate.

The stack used six local APIs, disposable PostgreSQL 16 and Redis, local file storage and synthetic data. The browser suites used development authentication with frontend API stubs off; some individual UI tests supply fixtures. They do **not** verify the first-party Keycloak employee journey. The [employee page tests](../../../frontend/src/pages/MyAuditRequests.test.tsx), [Audit service tests](../../../services/audit/src/requests/self-requests.spec.ts) and [optional PostgreSQL test](../../../services/audit/test/self-requests.postgres.test.mjs) cover different layers.

## Additional observations

- **Startup:** a clean Node 22.22.3 workspace install, Prisma generation and shared build allowed all six APIs to report healthy without a `NODE_PATH` override. Frontend lint, type checking, build and native Vite configuration loading passed.
- **Policy retention:** uploaded two versions. Dry run left both files intact. A simulated storage failure recorded an error and retained the affected metadata. Retrying removed the old file and row, left current content readable and processed zero versions on another run. Database and file storage do not share one atomic commit.
- **Demo lifecycle:** exercised load → reset → reload and three isolated database cycles covering untouched, edited and pre-existing Trust configuration. Checked BC/DR counts, date-derived labels and cleanup of the original evidence file. This is not a guarantee that older, untracked imports can be reset.
- **Rate limits:** the original parallel run hit HTTP 429 on 44 route checks. New browser contexts repeated requests under one demo account. The [functional fixture](../../../tests/functional.ts) paces new pages across workers and fails on observed 429s. The dashboard and policy list reuse one statistics query. No service limits were raised. A separate burst of page reads still triggered throttling as expected.
- **Pagination:** checked all 2,507 temporary controls across 26 ordered pages with two reads at a time, paced within the request budget. This was a correctness check, not a capacity benchmark.
- **Bundle size:** the production entry script plus initial JavaScript module preloads totaled 645,295 bytes before compression, about 68% below the prior 2,016,628-byte baseline. The on-demand spreadsheet reader dropped from about 927 kB to 49 kB. The largest emitted JavaScript chunk was 497,499 bytes. Entry size excludes CSS and later route fetches; it is not a measured page-load speedup.

## How to repeat the checks

Use a disposable checkout and database. Follow the [development setup](../../DEVELOPMENT.md#quick-start) for dependency installation, client generation and shared compilation. The commands below are entry points, not a promise of identical counts as tests evolve.

```sh
npm run validate:docs
node --test tests/*routing*.test.mjs
npm run lint --workspace frontend
npm test --workspace frontend
npm run build --workspace frontend
```

For the new interfaces, follow the [gateway and employee checks](../../../services/grc-mcp-gateway/README.md). The full gateway workspace command runs more than the five selected adapter cases above. An optional database test skipped for lack of configuration is not a pass. For the browser matrix, use the [functional regression commands](../../QA_TESTING_CHECKLIST.md#local-functional-regression). Run one invocation at a time against a given demo account. For the retention and demo checks use only disposable data and follow the [lifecycle checklist](../../QA_TESTING_CHECKLIST.md#lifecycle-checks).

## Not verified by these results

- Live Claude or Codex registration, Keycloak delegation, Slack installation, account linking, delivery, or a real employee's complete sign-in and read path.
- Cross-client consistency, eligible evidence lookup, confirmation, submission, reviewer decisions and reminders through the new interfaces. These are [future work](delivery.md#delivery-sequence), not hidden features.
- Production deployment, restoration under real traffic, remote storage failure modes, sustained multi-user load, physical mobile devices, comprehensive accessibility conformance or a security assessment.

Before expanding the pilot, record the actual client versions, deployment configuration, test identities, expected IDs, outcomes and rollback evidence using the [release checklist](delivery.md#release-checklist). Use synthetic identifiers in shared reports.
