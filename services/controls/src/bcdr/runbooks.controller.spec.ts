import { RequestMethod } from '@nestjs/common';
import { MetadataScanner } from '@nestjs/core';
import { PathsExplorer } from '@nestjs/core/router/paths-explorer';
import { RunbooksController } from './runbooks.controller';

describe('RunbooksController step routing', () => {
  const service = { reorderSteps: jest.fn(), updateStep: jest.fn() };
  const controller = new RunbooksController(service as never);

  it('registers PUT steps/reorder before the parameterized step update', () => {
    const routes = new PathsExplorer(new MetadataScanner()).scanForPaths(controller);
    const paths = routes
      .filter((r) => r.requestMethod === RequestMethod.PUT)
      .flatMap((r) => r.path);
    expect(paths.filter((path) => path.includes('/steps/'))).toEqual([
      '/:id/steps/reorder',
      '/:id/steps/:stepNumber',
    ]);
  });

  it('forwards the authenticated organization and requested order', async () => {
    service.reorderSteps.mockResolvedValue({ success: true });
    const user = { organizationId: 'org-a' } as never;
    const order = ['step-b', 'step-a'];
    await expect(controller.reorderSteps('runbook', user, order)).resolves.toEqual({
      success: true,
    });
    expect(service.reorderSteps).toHaveBeenCalledWith('runbook', 'org-a', order);
  });
});
