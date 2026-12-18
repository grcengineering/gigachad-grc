import { createHmac, timingSafeEqual } from 'node:crypto';

export interface SlackSignedRequest {
  readonly rawBody: Buffer;
  // Pass the original header values. Missing, repeated or joined values fail closed.
  readonly timestamp: string | string[] | undefined;
  readonly signature: string | string[] | undefined;
}

/** Verify v0 over the exact bytes received, before decoding or parsing the body. */
export function verifySlackRequest(
  { rawBody, timestamp, signature }: SlackSignedRequest,
  signingSecret: string,
  nowMs = Date.now()
): boolean {
  if (
    !Buffer.isBuffer(rawBody) ||
    rawBody.length > 64 * 1024 ||
    typeof signingSecret !== 'string' ||
    !signingSecret.trim() ||
    typeof timestamp !== 'string' ||
    !/^[1-9]\d{0,10}$/.test(timestamp) ||
    !Number.isFinite(nowMs) ||
    Math.abs(Math.floor(nowMs / 1000) - Number(timestamp)) > 300 ||
    typeof signature !== 'string' ||
    !/^v0=[0-9a-f]{64}$/.test(signature)
  ) {
    return false;
  }

  const mac = createHmac('sha256', signingSecret).update(`v0:${timestamp}:`).update(rawBody);
  return timingSafeEqual(mac.digest(), Buffer.from(signature.slice(3), 'hex'));
}
