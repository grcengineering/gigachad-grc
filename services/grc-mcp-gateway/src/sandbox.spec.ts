import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { sign } from 'jsonwebtoken';
import jwksRsa from 'jwks-rsa';
import { bootstrap } from './main';
import { sandboxOptions } from './sandbox';
import { AUDIT_SCOPE, SYNTHETIC_ORG } from './synthetic-audit';

const config = {
  NODE_ENV: 'test',
  GRC_MCP_SYNTHETIC: 'true',
  GRC_MCP_RESOURCE: 'https://gateway.example/mcp',
  GRC_MCP_ISSUER: 'https://id.example/realms/sandbox',
  GRC_MCP_JWKS_URI: 'https://id.example/realms/sandbox/protocol/openid-connect/certs',
  GRC_MCP_CLIENT_ID: 'sandbox-client',
  GRC_MCP_SUBJECT_A: 'subject-a',
  GRC_MCP_SUBJECT_B: 'subject-b',
};

test('the CLI is off by default and only accepts an explicit, distinct sandbox binding', () => {
  assert.deepEqual(sandboxOptions({}), {});
  for (const invalid of [
    { NODE_ENV: 'production' },
    { GRC_MCP_CLIENT_ID: '' },
    { GRC_MCP_SUBJECT_A: config.GRC_MCP_SUBJECT_B },
    { GRC_MCP_JWKS_URI: 'https://other.example/certs' },
    { GRC_MCP_RESOURCE: 'https://gateway.example/api/mcp' },
  ]) {
    assert.throws(() => sandboxOptions({ ...config, ...invalid }));
  }
});

test('signed access tokens, discovery and SDK calls work together without a live issuer', async (t) => {
  process.env.NODE_ENV = 'test';
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = 'ephemeral';
  t.mock.method(jwksRsa.JwksClient.prototype, 'getKeys', async () => [
    { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' },
  ]);
  function token(subject: string, organizationId = SYNTHETIC_ORG) {
    return sign(
      {
        iss: config.GRC_MCP_ISSUER,
        aud: config.GRC_MCP_RESOURCE,
        azp: config.GRC_MCP_CLIENT_ID,
        sub: subject,
        jti: `test-${subject}`,
        typ: 'Bearer',
        organization_id: organizationId,
        scope: AUDIT_SCOPE,
      },
      privateKey,
      { algorithm: 'RS256', keyid: kid, expiresIn: 60 }
    );
  }
  const app = await bootstrap(sandboxOptions(config), 0);
  assert.ok(app);
  t.after(() => app.close());
  const url = new URL('/mcp', await app.getUrl());
  const path = '/.well-known/oauth-protected-resource/mcp';
  const challenge = await fetch(url, { method: 'POST' });
  assert.equal(challenge.status, 401);
  assert.equal(
    challenge.headers.get('www-authenticate'),
    `Bearer resource_metadata="https://gateway.example${path}"`
  );
  assert.deepEqual(await (await fetch(new URL(path, url))).json(), {
    resource: config.GRC_MCP_RESOURCE,
    authorization_servers: [config.GRC_MCP_ISSUER],
    scopes_supported: [AUDIT_SCOPE],
    bearer_methods_supported: ['header'],
  });
  for (const denied of [
    token('unlinked'),
    token('subject-a', '22222222-2222-4222-8222-222222222222'),
  ]) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${denied}` },
    });
    assert.equal(response.status, 401);
  }
  for (const [subject, expected] of [
    ['subject-a', 'REQ-001'],
    ['subject-b', 'REQ-002'],
  ]) {
    const client = new Client({ name: 'sandbox-smoke', version: '1' });
    try {
      await client.connect(
        new StreamableHTTPClientTransport(url, {
          requestInit: { headers: { authorization: `Bearer ${token(subject)}` } },
        })
      );
      const result = await client.callTool({ name: 'list_my_audit_requests', arguments: {} });
      assert.deepEqual(result.content, [
        { type: 'text', text: `Synthetic audit requests: ${expected}.` },
      ]);
    } finally {
      await client.close();
    }
  }
});
