import { z } from 'zod';
import type { GatewayOptions } from './app';
import { createAccessVerifier } from './identity/access-verifier';
import { AUDIT_SCOPE, SYNTHETIC_ORG } from './synthetic-audit';

const id = z.string().trim().min(1).max(256);
const sandboxConfig = z.object({
  NODE_ENV: z.enum(['development', 'test']),
  GRC_MCP_ISSUER: z.url({ protocol: /^https$/ }),
  GRC_MCP_JWKS_URI: z.url({ protocol: /^https$/ }),
  GRC_MCP_RESOURCE: z.url({ protocol: /^https$/ }),
  GRC_MCP_CLIENT_ID: id,
  GRC_MCP_SUBJECT_A: id,
  GRC_MCP_SUBJECT_B: id,
});

/**
 * Explicit sandbox assignments only. This adapter never constructs a platform
 * principal for a real tenant and is not a production grant store.
 */
export function sandboxOptions(env: NodeJS.ProcessEnv): GatewayOptions {
  if (env.GRC_MCP_SYNTHETIC !== 'true') return {};
  const parsed = sandboxConfig.safeParse(env);
  if (!parsed.success) throw new Error('Missing or invalid MCP sandbox configuration');
  const {
    GRC_MCP_ISSUER: issuer,
    GRC_MCP_JWKS_URI: jwksUri,
    GRC_MCP_RESOURCE: resource,
    GRC_MCP_CLIENT_ID: clientId,
    GRC_MCP_SUBJECT_A: a,
    GRC_MCP_SUBJECT_B: b,
  } = parsed.data;
  if (
    a === b ||
    resource !== `${new URL(resource).origin}/mcp` ||
    new URL(issuer).search ||
    new URL(jwksUri).origin !== new URL(issuer).origin
  ) {
    throw new Error('Invalid MCP sandbox identity or resource binding');
  }
  return {
    syntheticData: true,
    discovery: { issuer, resource },
    verifyAccess: createAccessVerifier({
      issuer,
      jwksUri,
      audience: resource,
      allowedClientIds: [clientId],
      resolveGrant: async ({ organizationId, subject }) => {
        if (organizationId !== SYNTHETIC_ORG || (subject !== a && subject !== b)) return null;
        return {
          active: true,
          organizationId,
          userId: subject === a ? 'user-a' : 'user-b',
          workspaceId: 'workspace-a',
          grantId: subject === a ? 'grant-a' : 'grant-b',
          approvedScopes: [AUDIT_SCOPE],
        };
      },
    }),
  };
}
