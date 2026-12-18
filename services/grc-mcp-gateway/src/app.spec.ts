import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createGatewayApp } from './app';
import type { GatewayPrincipal, AccessVerifier } from './identity/access-verifier';
import { bootstrap } from './main';
import { SYNTHETIC_ORG } from './synthetic-audit';

process.env.NODE_ENV = 'test';

const actor: GatewayPrincipal = {
  subject: 'subject-a',
  clientId: 'test-client',
  organizationId: SYNTHETIC_ORG,
  workspaceId: 'workspace-a',
  userId: 'user-a',
  grantId: 'grant-a',
  scopes: ['audit:self:read'],
};
const verifyAccess: AccessVerifier = async (token) => {
  switch (token) {
    case 'alice':
      return actor;
    case 'bob':
      return { ...actor, userId: 'user-b', subject: 'subject-b', grantId: 'grant-b' };
    case 'other-workspace':
      return { ...actor, workspaceId: 'workspace-b' };
    case 'other-org':
      return { ...actor, organizationId: '22222222-2222-4222-8222-222222222222' };
    case 'no-scope':
      return { ...actor, scopes: ['audit:self:read:other'] };
    default:
      throw new Error('Private verifier details');
  }
};

async function listen(t: TestContext, verify = verifyAccess) {
  const app = await bootstrap({ syntheticData: true, verifyAccess: verify }, 0);
  assert.ok(app);
  t.after(() => app.close());
  const url = new URL('/mcp', await app.getUrl());
  assert.equal(url.hostname, '127.0.0.1');
  return url;
}

const tool = 'list_my_audit_requests';
const list = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
function post(url: URL, body = list, headers: Record<string, string> = {}) {
  return fetch(url, {
    method: 'POST',
    body,
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      authorization: 'Bearer alice',
      'mcp-protocol-version': '2025-11-25',
      ...headers,
    },
  });
}

test('disabled by default and refuses synthetic data without a verifier or outside test/dev', async (t) => {
  assert.equal(await bootstrap(), undefined);
  const app = await createGatewayApp({ verifyAccess });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  assert.equal((await post(new URL('/mcp', await app.getUrl()))).status, 404);
  await assert.rejects(createGatewayApp({ syntheticData: true }), /verifier/);
  process.env.NODE_ENV = 'production';
  t.after(() => {
    process.env.NODE_ENV = 'test';
  });
  await assert.rejects(createGatewayApp({ syntheticData: true, verifyAccess }), /NODE_ENV/);
});

test('SDK clients initialize and call only the self-scoped read, with no sessions', async (t) => {
  const url = await listen(t);
  async function read(token: string) {
    const client = new Client({ name: 'gateway-test', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    });
    try {
      await client.connect(transport);
      assert.equal(transport.sessionId, undefined);
      const { tools } = await client.listTools();
      assert.deepEqual(
        tools.map((entry) => entry.name),
        [tool]
      );
      assert.equal(tools[0].inputSchema.additionalProperties, false);
      assert.ok(tools[0].outputSchema);
      const result = await client.callTool({ name: tool, arguments: {} });
      assert.ok(!result.isError);
      return result.structuredContent;
    } finally {
      await client.close();
    }
  }
  const [alice, bob, otherOrg, otherWorkspace] = await Promise.all(
    ['alice', 'bob', 'other-org', 'other-workspace'].map(read)
  );
  assert.deepEqual(alice, {
    synthetic: true,
    requests: [
      {
        requestId: 'req_01',
        requestNumber: 'REQ-001',
        title: 'Synthetic access review',
        status: 'open',
        dueDate: '2027-01-15T00:00:00Z',
        revision: 1,
      },
    ],
  });
  assert.deepEqual(bob, {
    synthetic: true,
    requests: [
      {
        requestId: 'req_02',
        requestNumber: 'REQ-002',
        title: 'Synthetic backup review',
        status: 'in_progress',
        dueDate: null,
        revision: 2,
      },
    ],
  });
  assert.deepEqual(otherOrg, { synthetic: true, requests: [] });
  assert.deepEqual(otherWorkspace, otherOrg);
});

test('requires a scoped bearer on every POST, including after successful discovery', async (t) => {
  let revoked = false;
  const url = await listen(t, (token) => verifyAccess(revoked ? 'revoked' : token));
  for (const authorization of ['', 'Basic alice', 'Bearer alice bob', 'Bearer invalid']) {
    const response = await post(url, list, { authorization, 'x-user-id': 'user-a' });
    assert.equal(response.status, 401);
    assert.match(response.headers.get('www-authenticate') ?? '', /^Bearer/);
    assert.doesNotMatch(await response.text(), /Private verifier details|list_my_audit_requests/);
  }
  const denied = await post(url, list, { authorization: 'Bearer no-scope' });
  assert.equal(denied.status, 403);
  assert.match(denied.headers.get('www-authenticate') ?? '', /audit:self:read/);
  assert.equal((await post(url)).status, 200);
  revoked = true;
  const call = JSON.stringify({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: tool },
  });
  assert.equal((await post(url, call)).status, 401);
});

test('rejects malformed, oversized and unsupported requests', async (t) => {
  const url = await listen(t);
  assert.equal((await fetch(url)).status, 405);
  assert.equal((await post(new URL('/mcp/', url))).status, 404);
  assert.equal((await post(url, list, { origin: 'https://unexpected.example' })).status, 403);
  assert.equal((await post(url, list, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post(url, list, { 'mcp-protocol-version': 'unknown' })).status, 400);
  assert.equal((await post(url, '{')).status, 400);
  assert.equal((await post(url, '{}')).status, 400);
  assert.equal((await post(url, list + ' '.repeat(65536))).status, 413);
});

test('rejects actor overrides and unregistered tools without any fixture data', async (t) => {
  const url = await listen(t);
  for (const params of [
    { name: tool, arguments: { userId: 'user-b' } },
    { name: 'approve_audit_submission', arguments: {} },
  ]) {
    const response = await post(
      url,
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params })
    );
    const rpc = await response.json();
    assert.ok(rpc.error || rpc.result?.isError);
    assert.doesNotMatch(JSON.stringify(rpc), /REQ-00|structuredContent/);
  }
});
