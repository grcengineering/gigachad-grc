# MCP Server Integration Guide

**Settings → MCP** manages tools that the platform calls. It does not grant an external assistant access to your organization.

## Built-in servers

The standard Controls image packages three Model Context Protocol (MCP) servers. Controls launches them as child processes over standard input and output, not as separate Compose containers.

- **GRC Evidence Collector** collects evidence from configured providers.
- **GRC Compliance Checker** provides compliance checks and reporting tools.
- **GRC AI Assistant** provides AI-assisted analysis and requires provider configuration.

## Manage a server

1. Open **Settings → MCP**. Select a server row to inspect **Runtime status** and **Organization credentials**.
2. If authorized, enter the complete set of required credentials as a JSON object with string values in **Credential environment JSON**. Select **Encrypt and Apply**. Saved values are masked; do not copy the masks back as credentials.
3. Use **Start**, **Stop** or **Restart** in the desktop list. Saving or removing credentials restarts a running server. **Remove** deletes stored credentials, not the server package.

Only nonempty values whose names contain key, token, secret, password or credential are stored. Ask your operator about other provider settings. Use least-privilege credentials and keep them out of support messages.

## Troubleshooting

- **Stopped or error:** Check the server row and ask the operator to review Controls logs. This screen manages the deployment's existing servers; it does not install new packages.
- **Running but no useful results:** Running describes the process. Verify the specific tool, provider permissions and returned data before using it as evidence.

## External assistants and Slack

The platform's `/api/mcp` management API is not an endpoint for Claude or Codex. A separate, local-only `/mcp` sandbox lists synthetic audit requests. It cannot read your organization's records or submit evidence. Live remote access is proposed, not enabled.

Existing [Slack integrations](../integrations/connecting-integrations.md) and outgoing notifications do not enable an audit bot. For assignments in an enabled test organization, use the web app's read-only [My Audit Requests](../audit/requests.md) view.
