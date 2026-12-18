# Audit Requests

Use **My Audit Requests** to read your own assignments in the employee pilot. **Audit Requests** is a separate page for authorized audit staff.

## My Audit Requests (opt-in, read-only)

Sign in to the web app with your organization's Keycloak account. Dev Login, API keys and external auditor sessions do not work here. Your administrator must enable both the web view and the Audit service pilot for your organization, with the Audit module enabled.

- **Workspace audit:** Open **Settings → Workspaces** and use the request link on your workspace card, for example **My audit requests in Finance**. You must be an active member. Each link selects one workspace.
- **Legacy organization-wide assignments:** Open **Audit → My Audit Requests** (`/my/audit-requests`). This works without a workspace only in single-workspace mode with no active workspace. Use **Choose workspace** if needed.

Check the request number, title, status and due date. Earliest dates come first; requests without a due date come last. Select **Next requests** for more.

Select a title to read the description and any requirement reference. **All my requests** returns to the first page. Paging and details keep the selected workspace.

Only evidence requests assigned directly to you on internal audits with the auditor portal disabled appear here. The view does not show attachments, private notes or resolved controls. You cannot comment, change status, upload, link or submit evidence here. Ask the audit owner how to respond.

### Missing requests or access errors

- **No audit requests assigned to you:** Confirm the workspace and ask the audit owner to check the assignment and audit type.
- **Unable to load assigned requests:** Check your sign-in and workspace, then use **Try again**. If an old page link fails, reopen the first page from the workspace card. Reassignment or loss of access can make a saved detail link unavailable.
- **No menu item:** Ask your administrator whether the pilot is enabled. A visible link alone does not grant access.

## Manage requests as audit staff

Open **Audit → Audit Requests**. Search by request title, request number or audit name. Filter by status or priority.

### Create a request

1. Select **New Request**, then choose the audit, category and priority.
2. Enter a title and description. Include the requirement reference and due date where applicable.
3. Select **Create Request**. Creation alone does not assign the request to an employee.

### Review a request

Open the request to review **Request Details**, the **Evidence** list and **Comments**. Use **Add Comment** to explain a decision. If authorized, use the status selector to update progress. Changing status does not attach a file.

## Best Practices

### Creating Requests
- Be specific about what's needed
- Include examples if helpful
- Set realistic due dates
- Assign to the right person

### Fulfilling Requests
- Read requirements carefully
- Provide context with evidence
- Submit before due date
- Ask questions if unclear

### Managing Requests
- Review status daily
- Follow up on overdue
- Re-assign if needed
- Communicate blockers

## Related Topics

- [Audit Management](audits.md)
- [Findings & Remediation](findings.md)
- [Evidence Collection](../compliance/evidence.md)

