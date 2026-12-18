import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { after, mock, test } from 'node:test';
import * as jwt from 'jsonwebtoken';
import jwksRsa from 'jwks-rsa';
import { createAccessVerifier, type ActiveGrant, type GrantLookup } from './access-verifier';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const kid = 'test-key';
const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' };
// Replace only the network read. Exercise real JWKS selection, signature and claim checks.
const fetchKeys = mock.method(jwksRsa.JwksClient.prototype, 'getKeys', async () => [jwk]);
after(() => fetchKeys.mock.restore());

const issuer = 'https://issuer.example/realms/platform';
const audience = 'https://gateway.example/mcp';
const organizationId = '5049c64c-b661-4fe5-92c0-73dfc8ad1178';
const clientId = 'approved-client';
const now = Math.floor(Date.now() / 1000);
const grant: ActiveGrant = {
  active: true,
  organizationId,
  userId: 'user-a',
  workspaceId: 'workspace-a',
  grantId: 'grant-a',
  approvedScopes: ['audit:self:read', 'evidence:metadata:read'],
};
const options = {
  issuer,
  audience,
  jwksUri: `${issuer}/certs`,
  allowedClientIds: [clientId],
  resolveGrant: async () => grant,
};

function sign(
  overrides: Record<string, unknown> = {},
  header: jwt.JwtHeader = { alg: 'RS256', typ: 'at+jwt', kid },
  key = privateKey
) {
  const claims = {
    iss: issuer,
    aud: audience,
    sub: 'issuer-subject',
    jti: 'token-a',
    iat: now - 60,
    exp: now + 300,
    organization_id: organizationId,
    client_id: clientId,
    scope: 'audit:self:read audit:self:propose audit:self:read',
    ...overrides,
  };
  const payload = Object.fromEntries(Object.entries(claims).filter(([, v]) => v !== undefined));
  return jwt.sign(payload, key, { algorithm: 'RS256', header });
}

test('uses current local identity and only scopes present in both token and grant', async () => {
  const lookups: GrantLookup[] = [];
  const verify = createAccessVerifier({
    ...options,
    resolveGrant: async (lookup) => {
      lookups.push(lookup);
      return lookups.length === 1 ? grant : null;
    },
  });
  const token = sign({ user_id: 'not-the-local-id', email: 'someone@example.test' });
  assert.deepEqual(await verify(token), {
    subject: 'issuer-subject',
    clientId,
    organizationId,
    userId: 'user-a',
    workspaceId: 'workspace-a',
    grantId: 'grant-a',
    scopes: ['audit:self:read'],
  });
  assert.deepEqual(lookups[0], {
    issuer,
    subject: 'issuer-subject',
    clientId,
    organizationId,
    tokenId: 'token-a',
    issuedAt: now - 60,
  });
  // Revocation takes effect even for the same unexpired token and cached key.
  await assert.rejects(verify(token), /Invalid access token/);
  assert.equal(lookups.length, 2);
});

test('accepts a Keycloak bearer token with one resource and an approved azp', async () => {
  const token = sign(
    { aud: [audience], client_id: undefined, azp: clientId, typ: 'Bearer' },
    { alg: 'RS256', typ: 'JWT', kid }
  );
  assert.equal((await createAccessVerifier(options)(token)).clientId, clientId);
});

const invalidClaims: Record<string, Record<string, unknown>> = {
  'wrong issuer': { iss: `${issuer}/other` },
  'wrong audience': { aud: `${audience}/other` },
  'multiple audiences': { aud: [audience, 'frontend'] },
  'missing audience': { aud: undefined },
  'unapproved client': { client_id: 'frontend' },
  'missing client': { client_id: undefined },
  'conflicting clients': { azp: 'frontend' },
  'expired token': { exp: now - 1 },
  'missing expiry': { exp: undefined },
  'future issuance': { iat: now + 60 },
  'not yet valid': { nbf: now + 60 },
  'missing revocation identifier': { jti: undefined },
  'empty subject': { sub: '' },
  'invalid organization': { organization_id: ' ' },
  'missing scope': { scope: undefined },
  'invalid scope separator': { scope: 'audit:self:read\tadmin' },
  'non-string scope': { scope: ['audit:self:read'] },
};
for (const [reason, claims] of Object.entries(invalidClaims)) {
  test(`rejects ${reason} before grant resolution`, async () => {
    const resolveGrant = mock.fn(options.resolveGrant);
    await assert.rejects(
      createAccessVerifier({ ...options, resolveGrant })(sign(claims)),
      /Invalid access token/
    );
    assert.equal(resolveGrant.mock.callCount(), 0);
  });
}

test('rejects bad signatures, unknown keys, other algorithms and ID tokens', async () => {
  const resolveGrant = mock.fn(options.resolveGrant);
  const verify = createAccessVerifier({ ...options, resolveGrant });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const header = { alg: 'RS256', typ: 'at+jwt', kid };
  for (const token of [
    sign({}, header, other.privateKey),
    sign({}, { ...header, kid: 'other' }),
    sign({}, { ...header, kid: undefined }),
    sign({}, { ...header, typ: 'JWT' }),
    jwt.sign({ sub: 'issuer-subject' }, 'test-only', { algorithm: 'HS256', keyid: kid }),
    'not-a-jwt',
  ]) {
    await assert.rejects(verify(token), /Invalid access token/);
  }
  assert.equal(resolveGrant.mock.callCount(), 0);
});

test('denies missing, mismatched, malformed or unavailable live grants', async () => {
  const token = sign({ workspace_id: grant.workspaceId, grant_id: grant.grantId });
  for (const result of [
    null,
    { ...grant, organizationId: 'another-tenant' },
    { ...grant, workspaceId: 'another-workspace' },
    { ...grant, grantId: 'another-grant' },
    { ...grant, userId: '' },
    { ...grant, approvedScopes: ['evidence:metadata:read'] },
    { ...grant, approvedScopes: ['audit:self:read', 'bad scope'] },
  ]) {
    const verify = createAccessVerifier({ ...options, resolveGrant: async () => result });
    await assert.rejects(verify(token), /Invalid access token/);
  }
  const unavailable = createAccessVerifier({
    ...options,
    resolveGrant: async () => {
      throw new Error('internal service details');
    },
  });
  await assert.rejects(unavailable(token), { message: 'Invalid access token' });
});

test('requires HTTPS key configuration, a client policy and a grant resolver', () => {
  assert.throws(() => createAccessVerifier({ ...options, jwksUri: 'http://issuer.example/keys' }));
  assert.throws(() => createAccessVerifier({ ...options, allowedClientIds: [] }));
  // @ts-expect-error Also reject a missing resolver when called from JavaScript.
  assert.throws(() => createAccessVerifier({ ...options, resolveGrant: undefined }));
});
