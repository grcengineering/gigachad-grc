# Demo data

Use a disposable local organization to try persistent sample records and files. Reset removes a tracked import, not everything in the organization.

## Availability

- Load and reset require an administrator and a development or test backend. They are disabled in production.
- Startup does not import records. Use the Controls API; there is no settings button.

Demo seed data is different from AI mock mode and frontend stubs.

## Start the local stack

```bash
./start.sh
```

Open `https://localhost` and use Dev Login. The curl examples rely on the local development guard, not your browser session. Use `-k` only with this local self-signed certificate.

## Check status

```bash
curl -k https://localhost/api/seed/status
```

- `demoDataLoaded` indicates a previous load. It does not guarantee reset is possible.
- `hasExistingData` checks controls, vendors, employees and non-deleted frameworks. It is not a complete inventory.
- `dataSummary` counts selected records across the organization. It is not a deletion preview.

## Load

If either flag is true or you see unfamiliar records, stop and confirm the target. Otherwise:

```bash
curl -k -X POST https://localhost/api/seed/load-demo
```

Recheck status for `demoDataLoaded: true`. Sample audits do not enable the separate [My Audit Requests pilot](../audit/requests.md).

## Reset

Back up anything you need first. Edits to imported records can be lost. Reset uses the record IDs and original file keys recorded in the current organization's load audit event. It leaves users, permission groups, unrelated records and the separate test organization's fixtures in place.

```bash
curl -k -X POST https://localhost/api/seed/reset \
  -H 'Content-Type: application/json' \
  -d '{"confirmationPhrase":"DELETE ALL DATA"}'
```

Use the exact phrase shown. After success, check for `demoDataLoaded: false`; counts need not be zero. Original file cleanup happens after the database commit. Ask the operator to review any cleanup warnings.

**Do not confuse this with `./start.sh reset`.** That command removes Compose volumes and `.env` after confirmation, including non-demo data. Use `./start.sh stop` to keep data.

## Troubleshooting

- **Forbidden (403):** Check local development authentication, admin access and the exact reset phrase.
- **Load conflict (409):** Check status. Reuse an existing demo or start in a fresh isolated environment. Reset cannot clear unrelated data.
- **No tracked import or invalid manifest (409):** Older imports may lack a usable load audit event. Ask the operator to check it. Do not edit flags or force a reset.
- **Records missing or in use (409):** The database reset rolls back. Ask the owner to review dependencies such as a runbook linked to an imported process before retrying.

### Records or previews do not appear

Sample screenshots are one-pixel PNG placeholders. For a visible preview, open a sample PDF in **Data → Policies**. If records or files are missing, check service health and logs before retrying:

```bash
docker compose ps
docker compose logs controls rustfs
curl -k https://localhost/api/seed/status
```

Refresh the application at `https://localhost`, not the direct frontend port.

## Related guides

- [Getting started](../../../GETTING_STARTED.md)
- [Demo and sandbox](../../DEMO.md)
- [First steps](first-steps.md)
