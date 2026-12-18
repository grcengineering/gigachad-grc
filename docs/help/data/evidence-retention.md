# Evidence Retention Policies

An expired artifact, a deleted record and a removed file are different things. Check which kind of record the retention rule targets before interpreting a result. The Controls API handles retention rules; there is no retention editor in this branch's web navigation.

## What happens to evidence?

For an `evidence` rule, a record must be older than the configured cutoff and not already deleted. It must also be expired, rejected, flagged as expired or have a validity end date before the cutoff.

- **Archive** marks qualifying evidence expired. It does not copy files to cold storage.
- **Delete** marks qualifying evidence deleted. This operation does not erase the underlying file.

A due date on an audit request does not establish the retention period of a document. Ask the records owner about applicable schedules and legal holds. Do not assume that an artifact has a permanent, immutable copy just because it appears in the library.

## What happens to policy documents?

Deleting a [policy](../compliance/policies.md) removes it from ordinary views without deleting files. A separate `policy_versions` rule with the **delete** action can prune older revisions and their files.

For example, if version 1 is past the cutoff and version 2 is current, the first version may qualify. The current version and current file remain protected, as do the newest versions when timestamps tie. A file that another policy or version still references stays in storage even if an old version row is removed.

## Administrator checklist

1. Confirm the organization, record type, period, action, preservation requirements and backup coverage. Check configuration in the Controls API under `GET /api/retention-policies`. The rule ID is not a document ID.
2. Preview the rule with `POST /api/retention-policies/:id/run` and `{"dryRun":true}`. `recordsFound` counts qualifying records, not necessarily distinct files. A preview should report zero `recordsProcessed`.
3. Review the preview with the records owner. Do not authorize deletion with unresolved holds. Only a deliberate run with `dryRun` set to `false` should change records.
4. Review `error`, `recordsFound` and `recordsProcessed` as well as the HTTP status. Keep the result and the time of the run with the change record.

## If a run fails

Policy version cleanup works one storage path at a time. A failed file deletion rolls back metadata removal for that path; other files may already have been processed. Ask the operator to reconcile the remaining references, correct the storage problem, then preview again before retrying. Do not manually delete a file based only on its age.

If an unexpected deletion is suspected, pause further cleanup, preserve the audit history and have the operator compare the database and object-store backups. Turning a rule off does not restore files.

## Related Topics

- [Evidence Collection](../compliance/evidence.md)
- [Policy versions and deletion](../compliance/policies.md)
- [Evidence Collectors](evidence-collectors.md)
- [Organization Settings](../admin/organization.md)

