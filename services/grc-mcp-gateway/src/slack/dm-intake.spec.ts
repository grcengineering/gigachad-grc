import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import {
  acceptSlackDm,
  type SlackDmDependencies,
  type SlackDmReceipt,
  type SlackInstallation,
  type SlackUserLink,
} from './dm-intake';
import { verifySlackRequest } from './signature';

const secret = 'synthetic-test-key';
const installation: SlackInstallation = {
  appId: 'A1',
  teamId: 'T1',
  enterpriseId: 'E1',
  installationId: 'install-a',
  botUserId: 'UBOT',
  organizationId: 'org-a',
  workspaceId: 'workspace-a',
  approved: true,
  active: true,
};
const link: SlackUserLink = {
  installationId: 'install-a',
  organizationId: 'org-a',
  workspaceId: 'workspace-a',
  slackUserId: 'U1',
  localUserId: 'user-a',
  verified: true,
  active: true,
};
const authorization = {
  enterprise_id: 'E1',
  team_id: 'T1',
  user_id: 'UBOT',
  is_bot: true,
  is_enterprise_install: false,
};
const envelope = {
  type: 'event_callback',
  api_app_id: 'A1',
  event_id: 'Ev1',
  team_id: 'T1',
  authorizations: [authorization],
  event: {
    type: 'message',
    channel_type: 'im',
    channel: 'D1',
    user: 'U1',
    text: 'private ☕',
    blocks: [{ type: 'rich_text' }],
  },
};

function sign(rawBody: Buffer, timestamp = String(Math.floor(Date.now() / 1000))) {
  const base = Buffer.concat([Buffer.from(`v0:${timestamp}:`), rawBody]);
  const signature = `v0=${createHmac('sha256', secret).update(base).digest('hex')}`;
  return { rawBody, timestamp, signature };
}

function signed(body: unknown = envelope) {
  return sign(Buffer.from(JSON.stringify(body)));
}

function sandbox(overrides: Partial<SlackDmDependencies> = {}) {
  const receipts: SlackDmReceipt[] = [];
  const deps: SlackDmDependencies = {
    appId: 'A1',
    signingSecret: secret,
    findInstallation: async () => installation,
    findVerifiedLink: async () => link,
    acceptOnce: async (receipt) => {
      receipts.push(receipt);
      return 'accepted';
    },
    ...overrides,
  };
  return { deps, receipts };
}

test('v0 binds exact bytes and accepts at most five minutes of clock skew either way', () => {
  const now = 1800000000;
  const bytes = Buffer.from(JSON.stringify(envelope, null, 2));
  const verify = (offset: number) =>
    verifySlackRequest(sign(bytes, String(now + offset)), secret, now * 1000);
  assert.equal(verify(-300), true);
  assert.equal(verify(300), true);
  assert.equal(verify(-301), false);
  assert.equal(verify(301), false);
  const request = sign(bytes);
  assert.equal(verifySlackRequest({ ...request, rawBody: signed().rawBody }, secret), false);
  assert.equal(verifySlackRequest(request, 'other'), false);
  assert.equal(verifySlackRequest(request, ''), false);
  assert.equal(verifySlackRequest(sign(Buffer.alloc(65537)), secret), false);
});

test('rejects missing, repeated and malformed headers', () => {
  const request = signed();
  for (const signature of [undefined, [request.signature], 'v1=bad', request.signature + 'ff']) {
    assert.equal(verifySlackRequest({ ...request, signature }, secret), false);
  }
  for (const timestamp of [undefined, [request.timestamp], 'NaN', `${request.timestamp}.0`]) {
    assert.equal(verifySlackRequest({ ...request, timestamp }, secret), false);
  }
});

test('resolves installed team and linked human; only minimal references reach storage', async () => {
  const { deps, receipts } = sandbox({
    findInstallation: async (workspace) => {
      assert.deepEqual(workspace, { appId: 'A1', teamId: 'T1', enterpriseId: 'E1' });
      return installation;
    },
    findVerifiedLink: async (actor) => {
      assert.deepEqual(actor, {
        organizationId: 'org-a',
        workspaceId: 'workspace-a',
        installationId: 'install-a',
        slackUserId: 'U1',
      });
      return link;
    },
  });
  assert.equal(await acceptSlackDm(signed(), deps), 'accepted');
  assert.match(receipts[0].dedupKey, /^[a-f0-9]{64}$/);
  assert.deepEqual(receipts, [
    {
      dedupKey: receipts[0].dedupKey,
      installationId: 'install-a',
      channelId: 'D1',
      slackUserId: 'U1',
      localUserId: 'user-a',
      organizationId: 'org-a',
      workspaceId: 'workspace-a',
    },
  ]);
});

test('supports an approved workspace without an enterprise', async () => {
  const { deps } = sandbox({
    findInstallation: async () => ({ ...installation, enterpriseId: null }),
  });
  const request = signed({
    ...envelope,
    authorizations: [{ ...authorization, enterprise_id: null }],
  });
  assert.equal(await acceptSlackDm(request, deps), 'accepted');
});

test('invalid requests, shared conversations, bot posts and edits never reach lookup', async () => {
  let lookups = 0;
  const { deps } = sandbox({
    findInstallation: async () => {
      lookups++;
      return installation;
    },
  });
  for (const request of [
    { ...signed(), signature: `v0=${'0'.repeat(64)}` },
    sign(Buffer.from('{')),
    signed(null),
    signed({ ...envelope, api_app_id: 'A2' }),
    signed({ ...envelope, event_id: '' }),
    signed({ ...envelope, is_ext_shared_channel: true }),
    signed({ ...envelope, context_enterprise_id: 'E2' }),
    signed({ ...envelope, authorizations: [{ ...authorization, team_id: 'T2' }] }),
    signed({ ...envelope, authorizations: [authorization, authorization] }),
    ...[
      { type: 'app_mention' },
      { channel_type: 'mpim' },
      { channel: 'C1' },
      { team: 'T2' },
      { team_id: 'T2' },
      { enterprise_id: 'E2' },
      { user: '' },
      { is_bot: true },
      { bot_id: 'B1' },
      { bot_profile: {} },
      { app_id: 'A1' },
      { subtype: 'message_changed' },
      { subtype: 'bot_message' },
      { files: [{}] },
    ].map((event) => signed({ ...envelope, event: { ...envelope.event, ...event } })),
  ]) {
    assert.equal(await acceptSlackDm(request, deps), 'rejected');
  }
  assert.equal(lookups, 0);
});

test('denies absent, disabled, unapproved, mismatched or self-sending installations', async () => {
  for (const patch of [
    null,
    { active: false },
    { approved: false },
    { teamId: 'T2' },
    { enterpriseId: null },
    { appId: 'A2' },
    { botUserId: 'UOTHER' },
    { workspaceId: '' },
  ]) {
    const { deps, receipts } = sandbox({
      findInstallation: async () => patch && { ...installation, ...patch },
    });
    assert.equal(await acceptSlackDm(signed(), deps), 'rejected');
    assert.equal(receipts.length, 0);
  }
  const { deps } = sandbox({ findVerifiedLink: async () => assert.fail('bot lookup') });
  const ownDm = signed({ ...envelope, event: { ...envelope.event, user: 'UBOT' } });
  assert.equal(await acceptSlackDm(ownDm, deps), 'rejected');
});

test('denies unlinked, unverified, inactive and cross-context users', async () => {
  for (const patch of [
    null,
    { verified: false },
    { active: false },
    { installationId: 'install-b' },
    { organizationId: 'org-b' },
    { workspaceId: 'workspace-b' },
    { slackUserId: 'U2' },
    { localUserId: '' },
  ]) {
    const { deps, receipts } = sandbox({
      findVerifiedLink: async () => patch && { ...link, ...patch },
    });
    assert.equal(await acceptSlackDm(signed(), deps), 'rejected');
    assert.equal(receipts.length, 0);
  }
});

test('durable callback deduplicates retries by installation and event, not message text', async () => {
  const keys = new Set<string>();
  const { deps } = sandbox({
    acceptOnce: async ({ dedupKey }) => {
      if (keys.has(dedupKey)) return 'duplicate';
      keys.add(dedupKey);
      return 'accepted';
    },
  });
  const retry = sign(Buffer.from(JSON.stringify(envelope, null, 2)));
  assert.deepEqual(await Promise.all([acceptSlackDm(signed(), deps), acceptSlackDm(retry, deps)]), [
    'accepted',
    'duplicate',
  ]);
  assert.equal(await acceptSlackDm(signed({ ...envelope, event_id: 'Ev2' }), deps), 'accepted');
  const other = {
    ...deps,
    findInstallation: async () => ({ ...installation, installationId: 'install-b' }),
    findVerifiedLink: async () => ({ ...link, installationId: 'install-b' }),
  };
  assert.equal(await acceptSlackDm(signed(), other), 'accepted');
  assert.equal(keys.size, 3);
});

test('lookup and commit failures never acknowledge or expose dependency errors', async () => {
  const fail = async (): Promise<never> => {
    throw new Error('private dependency detail');
  };
  for (const override of [
    { findInstallation: fail },
    { findVerifiedLink: fail },
    { acceptOnce: fail },
  ]) {
    const { deps } = sandbox(override);
    assert.equal(await acceptSlackDm(signed(), deps), 'unavailable');
  }
});
