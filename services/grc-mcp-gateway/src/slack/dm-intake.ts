import { createHash } from 'node:crypto';
import { verifySlackRequest, type SlackSignedRequest } from './signature';

interface SlackWorkspace {
  readonly appId: string;
  readonly teamId: string;
  readonly enterpriseId: string | null;
}

interface Tenant {
  readonly organizationId: string;
  readonly workspaceId: string;
}

export interface SlackInstallation extends SlackWorkspace, Tenant {
  readonly installationId: string;
  readonly botUserId: string;
  readonly active: boolean;
  readonly approved: boolean;
}

interface SlackActor extends Tenant {
  readonly installationId: string;
  readonly slackUserId: string;
}

export interface SlackUserLink extends SlackActor {
  readonly localUserId: string;
  readonly active: boolean;
  readonly verified: boolean;
}

/** References only. A receipt is not authorization to access platform data. */
export interface SlackDmReceipt extends SlackActor {
  readonly localUserId: string;
  readonly channelId: string;
  readonly dedupKey: string;
}

export interface SlackDmDependencies {
  readonly appId: string;
  readonly signingSecret: string;
  /** Resolve one admin-approved workspace installation; return null on ambiguity. */
  findInstallation(workspace: SlackWorkspace): Promise<SlackInstallation | null>;
  /** Require a current SSO link and active human membership, never an email match. */
  findVerifiedLink(actor: SlackActor): Promise<SlackUserLink | null>;
  /** Atomically persist work and a unique receipt (>=24h). Reject on failure. */
  acceptOnce(receipt: SlackDmReceipt): Promise<'accepted' | 'duplicate'>;
}

export type SlackDmResult = 'accepted' | 'duplicate' | 'rejected' | 'unavailable';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function parseDm(rawBody: Buffer, appId: string) {
  const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  if (
    !isObject(body) ||
    body.type !== 'event_callback' ||
    !isId(appId) ||
    body.api_app_id !== appId ||
    !isId(body.team_id) ||
    !isId(body.event_id) ||
    (body.is_ext_shared_channel !== undefined && body.is_ext_shared_channel !== false) ||
    !isObject(body.event)
  ) {
    return null;
  }

  const event = body.event;
  const teamId = body.team_id;
  if (
    event.type !== 'message' ||
    event.channel_type !== 'im' ||
    !isId(event.channel) ||
    !/^D[A-Z0-9]+$/.test(event.channel) ||
    !isId(event.user) ||
    !/^[UW][A-Z0-9]+$/.test(event.user) ||
    (event.is_bot !== undefined && event.is_bot !== false) ||
    ['bot_id', 'bot_profile', 'app_id', 'subtype', 'hidden', 'files'].some((key) => key in event) ||
    [body.context_team_id, event.team_id, event.team, event.user_team, event.source_team].some(
      (team) => team !== undefined && team !== teamId
    )
  ) {
    return null;
  }

  // A workspace installation may be on Grid. Reject conflicting or org-wide contexts.
  const auth = body.authorizations;
  let botUserId: string | undefined;
  let enterpriseId = body.enterprise_id ?? body.context_enterprise_id ?? null;
  if (auth !== undefined) {
    if (!Array.isArray(auth) || auth.length !== 1 || !isObject(auth[0])) return null;
    const installation = auth[0];
    if (
      installation.team_id !== teamId ||
      installation.is_bot !== true ||
      installation.is_enterprise_install !== false ||
      !isId(installation.user_id)
    ) {
      return null;
    }
    botUserId = installation.user_id;
    if (installation.enterprise_id !== undefined) enterpriseId = installation.enterprise_id;
  }
  if (
    (enterpriseId !== null && !isId(enterpriseId)) ||
    [body.enterprise_id, body.context_enterprise_id, event.enterprise_id].some(
      (id) => id !== undefined && id !== enterpriseId
    )
  ) {
    return null;
  }

  return {
    workspace: { appId, teamId, enterpriseId },
    eventId: body.event_id,
    channelId: event.channel,
    slackUserId: event.user,
    botUserId,
  };
}

/** Only accepted and duplicate are durable acknowledgements. No HTTP or delivery here. */
export async function acceptSlackDm(
  request: SlackSignedRequest,
  deps: SlackDmDependencies
): Promise<SlackDmResult> {
  if (!verifySlackRequest(request, deps.signingSecret)) return 'rejected';
  let dm;
  try {
    dm = parseDm(request.rawBody, deps.appId);
  } catch {
    return 'rejected';
  }
  if (!dm) return 'rejected';

  try {
    const installation = await deps.findInstallation({ ...dm.workspace });
    if (
      !installation ||
      installation.active !== true ||
      installation.approved !== true ||
      installation.appId !== dm.workspace.appId ||
      installation.teamId !== dm.workspace.teamId ||
      installation.enterpriseId !== dm.workspace.enterpriseId ||
      !isId(installation.installationId) ||
      !isId(installation.organizationId) ||
      !isId(installation.workspaceId) ||
      !isId(installation.botUserId) ||
      installation.botUserId === dm.slackUserId ||
      (dm.botUserId !== undefined && dm.botUserId !== installation.botUserId)
    ) {
      return 'rejected';
    }

    const { installationId, organizationId, workspaceId } = installation;
    const actor = { installationId, organizationId, workspaceId, slackUserId: dm.slackUserId };
    const link = await deps.findVerifiedLink({ ...actor });
    if (
      !link ||
      link.active !== true ||
      link.verified !== true ||
      link.installationId !== installationId ||
      link.organizationId !== organizationId ||
      link.workspaceId !== workspaceId ||
      link.slackUserId !== dm.slackUserId ||
      !isId(link.localUserId)
    ) {
      return 'rejected';
    }

    const dedupKey = createHash('sha256')
      .update(JSON.stringify(['slack.dm', installationId, dm.eventId]))
      .digest('hex');
    const result = await deps.acceptOnce({
      ...actor,
      localUserId: link.localUserId,
      channelId: dm.channelId,
      dedupKey,
    });
    return result === 'accepted' || result === 'duplicate' ? result : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
