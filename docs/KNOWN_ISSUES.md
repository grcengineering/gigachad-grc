# Known Issues

This document tracks known issues and technical debt in the GigaChad GRC platform.

## Platform interface limitations

On `fix/platform-interfaces-qa`, the [employee web pages](help/audit/requests.md) and the [MCP SDK sandbox](../services/grc-mcp-gateway/README.md) do not share a live data path. Slack has no callback or replies. Live Claude, Codex and Slack integration, employee submissions and cross-client review are [planned](architecture/platform-interfaces/delivery.md), not production features.

- Dev Login cannot access employee reads. The web build and Audit settings must both be enabled in a Keycloak-backed test environment. See [setup and troubleshooting](architecture/platform-interfaces/operations.md).
- A legacy demo dataset without a load manifest cannot be reset via the new tracked API. Storage cleanup after a successful reset is best effort. See [demo recovery guidance](DEMO.md#troubleshooting).
- Database and object storage changes are not a single transaction. Check the [retention run result](API.md#policy-deletion-and-retention) before retrying a failed delete. This revision does not reconstruct missing files.
- Parallel test processes sharing one demo account can still exceed service limits. Run the [functional suites](QA_TESTING_CHECKLIST.md#local-functional-regression) in sequence. Local success does not establish production capacity.

## Deprecation Warnings in Dependencies

During `npm install`, you may see deprecation warnings for the following packages:

### Affected Packages

| Package | Version | Warning | Root Cause |
|---------|---------|---------|------------|
| `glob` | 7.2.3 | Versions prior to v9 are no longer supported | Used by Jest 29, ESLint 8, exceljs |
| `lodash.isequal` | 4.5.0 | Deprecated, use `require('node:util').isDeepStrictEqual` | Used by exceljs → fast-csv |
| `fstream` | 1.0.12 | No longer supported | Used by exceljs → unzipper |
| `rimraf` | 2.7.1 | Versions prior to v4 are no longer supported | Used by exceljs → unzipper → fstream |

### Impact

- **Severity**: Low
- **Functionality**: Not affected - all packages work correctly
- **Security**: Deprecation notices alone do not establish the current dependency risk. Check the dependency reports for the exact revision.

### Resolution Plan

These are transitive dependencies that will be resolved when upstream packages update:

1. **Jest 29 → 30**: Major version upgrade required; planned for v1.1
2. **ESLint 8 → 9**: Requires migration to flat config format; planned for v1.1
3. **exceljs**: Waiting for upstream to update `unzipper` and `fast-csv` dependencies

### Workaround

No action required. These warnings are informational and do not affect the build or functionality.

---

## Frontend bundle size

The earlier 500 kB warning did not recur in the [measured branch build](architecture/platform-interfaces/verification.md#additional-observations). Routes now load in groups, and spreadsheet preview uses an on-demand reader. ExcelJS is still used outside the preview. The largest emitted chunk was close to the warning threshold. Check `npm run build --workspace frontend` after dependency or import changes; do not treat the initial entry size as the full cost of a route.

