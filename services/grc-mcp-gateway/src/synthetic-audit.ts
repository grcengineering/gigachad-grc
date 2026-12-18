import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { GatewayPrincipal } from './identity/access-verifier';

export const AUDIT_SCOPE = 'audit:self:read';
export const SYNTHETIC_ORG = '11111111-1111-4111-8111-111111111111';

const summary = z.strictObject({
  requestId: z.string(),
  requestNumber: z.string(),
  title: z.string(),
  status: z.enum(['open', 'in_progress']),
  dueDate: z.iso.datetime().nullable(),
  revision: z.number().int().positive(),
});

// No domain calls or fallback assignments. Unknown contexts see no fixtures.
const assignments = [
  {
    organizationId: SYNTHETIC_ORG,
    workspaceId: 'workspace-a',
    userId: 'user-a',
    request: {
      requestId: 'req_01',
      requestNumber: 'REQ-001',
      title: 'Synthetic access review',
      status: 'open',
      dueDate: '2027-01-15T00:00:00Z',
      revision: 1,
    },
  },
  {
    organizationId: SYNTHETIC_ORG,
    workspaceId: 'workspace-a',
    userId: 'user-b',
    request: {
      requestId: 'req_02',
      requestNumber: 'REQ-002',
      title: 'Synthetic backup review',
      status: 'in_progress',
      dueDate: null,
      revision: 2,
    },
  },
] as const;

export function createSyntheticServer(principal: GatewayPrincipal) {
  const server = new McpServer({ name: 'grc-mcp-gateway', version: '0.1.0' });
  server.registerTool(
    'list_my_audit_requests',
    {
      description: 'List synthetic audit requests assigned to the signed-in employee.',
      annotations: { readOnlyHint: true, openWorldHint: false },
      inputSchema: z.strictObject({}),
      outputSchema: z.strictObject({
        synthetic: z.literal(true),
        requests: z.array(summary).max(25),
      }),
    },
    async () => {
      const requests = assignments
        .filter(
          (row) =>
            row.organizationId === principal.organizationId &&
            row.workspaceId === principal.workspaceId &&
            row.userId === principal.userId
        )
        .map((row) => row.request);
      const numbers = requests.map((request) => request.requestNumber).join(', ');
      return {
        structuredContent: { synthetic: true, requests },
        content: [{ type: 'text', text: `Synthetic audit requests: ${numbers || 'none'}.` }],
      };
    }
  );
  return server;
}
