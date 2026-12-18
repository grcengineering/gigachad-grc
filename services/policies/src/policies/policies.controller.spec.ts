// NOTE: Jest is not yet wired for the `policies` service. This spec is
// authored to mirror the controls/frameworks pattern and will be picked up
// once PR-4 adds Jest configuration to this service. Do not attempt to run
// it directly until then.

import { BadRequestException } from '@nestjs/common';
import {
  PoliciesController,
  POLICY_MAX_BYTES,
  POLICY_MIME_ALLOWLIST,
  policyFileFilter,
} from './policies.controller';

describe('policyFileFilter', () => {
  function runFilter(mimetype: string) {
    return new Promise<{ err: Error | null; accepted: boolean }>((resolve) => {
      policyFileFilter({} as unknown, { mimetype }, (err, accepted) => resolve({ err, accepted }));
    });
  }

  it.each(POLICY_MIME_ALLOWLIST)('accepts allowed MIME type: %s', async (mime) => {
    const { err, accepted } = await runFilter(mime);
    expect(err).toBeNull();
    expect(accepted).toBe(true);
  });

  it.each([
    'application/x-msdownload',
    'application/javascript',
    'text/html',
    'image/svg+xml',
    'application/zip',
    'video/mp4',
  ])('rejects disallowed MIME type: %s', async (mime) => {
    const { err, accepted } = await runFilter(mime);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(accepted).toBe(false);
  });

  it('exposes a 25 MB max byte ceiling', () => {
    expect(POLICY_MAX_BYTES).toBe(25 * 1024 * 1024);
  });
});

describe('PoliciesController delete', () => {
  it('forwards the authenticated actor and organization for local resolution', async () => {
    const policiesService = { delete: jest.fn().mockResolvedValue({ success: true }) };
    const controller = new PoliciesController(policiesService as never);
    const user = {
      organizationId: 'org-1',
      userId: 'subject-1',
      keycloakId: 'subject-1',
      role: 'admin',
      permissions: [],
      email: 'admin@example.test',
    };

    await expect(controller.delete('policy-1', user)).resolves.toEqual({ success: true });
    expect(policiesService.delete).toHaveBeenCalledWith('policy-1', user);
  });
});

describe('PoliciesController uploads', () => {
  const policiesService = {
    upload: jest.fn(),
    uploadNewVersion: jest.fn(),
  };
  const controller = new PoliciesController(policiesService as never);
  const user = { organizationId: 'org-1', userId: 'user-1' } as never;

  beforeEach(() => jest.clearAllMocks());

  it('rejects a missing initial policy file with HTTP 400', async () => {
    await expect(
      controller.upload(user, undefined as unknown as Express.Multer.File, {} as never)
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(policiesService.upload).not.toHaveBeenCalled();
  });

  it('rejects a missing policy-version file with HTTP 400', async () => {
    await expect(
      controller.uploadNewVersion(
        'policy-1',
        user,
        undefined as unknown as Express.Multer.File,
        '2.0'
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(policiesService.uploadNewVersion).not.toHaveBeenCalled();
  });
});
