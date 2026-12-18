import * as jwt from 'jsonwebtoken';
import jwksRsa from 'jwks-rsa';

export type GatewayPrincipal = {
  subject: string;
  clientId: string;
  organizationId: string;
  userId: string;
  workspaceId: string;
  scopes: readonly string[];
  grantId: string;
};

export type AccessVerifier = (token: string) => Promise<GatewayPrincipal>;

export type GrantLookup = {
  issuer: string;
  subject: string;
  clientId: string;
  organizationId: string;
  tokenId: string;
  issuedAt: number;
};

export type ActiveGrant = {
  active: true;
  organizationId: string;
  userId: string;
  workspaceId: string;
  grantId: string;
  approvedScopes: readonly string[];
};

export type AccessVerifierOptions = {
  issuer: string;
  audience: string;
  jwksUri: string;
  allowedClientIds: readonly string[];
  /**
   * Check token revocation and resolve this exact token's unexpired grant on every call.
   * Require a unique active local user (issuer + subject in this organization) and active
   * workspace membership. Return null on denial; never substitute a newer grant.
   */
  resolveGrant: (lookup: GrantLookup) => Promise<ActiveGrant | null>;
};

const organizationIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// RFC 6749 scope-token: printable ASCII excluding space, quote and backslash.
const scopePattern = /^[\x21\x23-\x5B\x5D-\x7E]+$/;

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function isHttpsUrl(value: string): boolean {
  if (!isId(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password && !url.hash;
}

function isScope(value: unknown): value is string {
  return typeof value === 'string' && scopePattern.test(value);
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid access token');
}

export function createAccessVerifier({
  issuer,
  audience,
  jwksUri,
  allowedClientIds,
  resolveGrant,
}: AccessVerifierOptions): AccessVerifier {
  if (
    ![issuer, audience, jwksUri].every(isHttpsUrl) ||
    !Array.isArray(allowedClientIds) ||
    !allowedClientIds.length ||
    !allowedClientIds.every(isId) ||
    typeof resolveGrant !== 'function'
  ) {
    throw new Error('Invalid access verifier configuration');
  }

  const clients = new Set(allowedClientIds);
  const keys = jwksRsa({ jwksUri, cache: true, rateLimit: true, timeout: 3000 });

  return async (token) => {
    try {
      // Unverified input selects only a key ID, never a key source or verification policy.
      const header = jwt.decode(token, { complete: true })?.header;
      check(header?.alg === 'RS256' && isId(header.kid) && !('crit' in header));
      const key = await keys.getSigningKey(header.kid);
      check(key.alg === undefined || key.alg === header.alg);
      const claims = jwt.verify(token, key.getPublicKey(), {
        algorithms: ['RS256'],
        issuer,
        audience,
      });
      check(typeof claims === 'object' && claims !== null);
      // RFC 9068 access token or Keycloak's explicitly marked bearer access token.
      check(header.typ === 'at+jwt' || (header.typ === 'JWT' && claims.typ === 'Bearer'));
      check(
        claims.aud === audience ||
          (Array.isArray(claims.aud) && claims.aud.length === 1 && claims.aud[0] === audience)
      );
      const { sub, jti, iat, exp, organization_id: organizationId, scope, client_id, azp } = claims;
      check(
        isId(sub) && isId(jti) && isId(organizationId) && organizationIdPattern.test(organizationId)
      );
      check(
        typeof iat === 'number' &&
          Number.isSafeInteger(iat) &&
          iat > 0 &&
          iat <= Math.floor(Date.now() / 1000) &&
          typeof exp === 'number' &&
          Number.isSafeInteger(exp) &&
          exp > iat
      );
      const clientId = client_id === undefined ? azp : client_id;
      check(isId(clientId) && clients.has(clientId) && (azp === undefined || azp === clientId));
      check(typeof scope === 'string');
      const tokenScopes = scope.split(' ');
      check(tokenScopes.every(isScope));

      const grant = await resolveGrant({
        issuer,
        subject: sub,
        clientId,
        organizationId,
        tokenId: jti,
        issuedAt: iat,
      });
      check(
        grant?.active === true &&
          grant.organizationId === organizationId &&
          isId(grant.userId) &&
          isId(grant.workspaceId) &&
          isId(grant.grantId) &&
          (claims.workspace_id === undefined || claims.workspace_id === grant.workspaceId) &&
          (claims.grant_id === undefined || claims.grant_id === grant.grantId) &&
          Array.isArray(grant.approvedScopes) &&
          grant.approvedScopes.every(isScope)
      );
      const approved = new Set(grant.approvedScopes);
      const scopes = [...new Set(tokenScopes)].filter((s) => approved.has(s));
      check(scopes.length > 0 && exp > Math.floor(Date.now() / 1000));
      return {
        subject: sub,
        clientId,
        organizationId,
        userId: grant.userId,
        workspaceId: grant.workspaceId,
        grantId: grant.grantId,
        scopes,
      };
    } catch {
      // Do not propagate JWT, key-server or local grant error details to the caller.
      throw new Error('Invalid access token');
    }
  };
}
