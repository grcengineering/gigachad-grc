import { ConfigService } from '@nestjs/config';
import childProcess, { ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import { MCPClientService } from './mcp-client.service';

describe('MCPClientService process contracts', () => {
  const credentials = { getCredentials: jest.fn().mockResolvedValue(null) } as any;

  it('rejects immediately when a child exits before MCP initialization', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    const service = new MCPClientService(new ConfigService(), credentials);
    await service.onModuleInit();

    const state = service.getServerStatus('grc-evidence')!;
    const originalArgs = state.config.args;
    const originalRetries = state.config.maxRetries;
    state.config.args = ['definitely-does-not-exist.js'];
    state.config.maxRetries = 0;

    const startedAt = Date.now();
    try {
      await expect(service.startServer('grc-evidence')).rejects.toThrow(
        /exited before initialization/
      );
      expect(Date.now() - startedAt).toBeLessThan(2000);
    } finally {
      state.config.args = originalArgs;
      state.config.maxRetries = originalRetries;
      process.env.NODE_ENV = previousNodeEnv;
      await service.onModuleDestroy();
    }
  });

  describe('automatic restarts', () => {
    const id = 'grc-evidence';
    let service: MCPClientService;
    let ready: boolean;

    beforeEach(() => {
      jest.useFakeTimers();
      service = new MCPClientService(new ConfigService(), credentials);
      const state = service.getServerStatus(id)!;
      state.config = { ...state.config, maxRetries: 2 };
      ready = false;
      jest.spyOn(childProcess, 'spawn').mockImplementation(() => {
        const child = new EventEmitter();
        const stdout = new EventEmitter();
        const stdin = {
          write(line: string) {
            const request = JSON.parse(line);
            if (request.id === undefined) return;
            if (!ready) {
              void Promise.resolve().then(() => child.emit('exit', 1, null));
              return;
            }
            const response = { jsonrpc: '2.0', id: request.id, result: { tools: [] } };
            stdout.emit('data', Buffer.from(`${JSON.stringify(response)}\n`));
          },
        };
        return Object.assign(child, {
          stdin,
          stdout,
          kill: () => child.emit('exit', null, 'SIGTERM'),
        }) as unknown as ChildProcess;
      });
    });

    afterEach(async () => {
      await service.onModuleDestroy();
      jest.restoreAllMocks();
      jest.useRealTimers();
    });

    it('contains rejected starts and stops after maxRetries consecutive failures', async () => {
      await expect(service.startServer(id)).rejects.toThrow(/exited before initialization/);
      await jest.advanceTimersByTimeAsync(4999);
      expect(childProcess.spawn).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(childProcess.spawn).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(20000);
      expect(childProcess.spawn).toHaveBeenCalledTimes(3);
      expect(service.getServerStatus(id)).toMatchObject({
        status: 'error',
        restartCount: 2,
        lastError: expect.stringContaining('exited before initialization'),
      });
      expect(jest.getTimerCount()).toBe(0);
    });

    it.each(['stop', 'destroy'])(
      'cancels a pending retry on %s without a child',
      async (action) => {
        await expect(service.startServer(id)).rejects.toThrow(/exited before initialization/);
        if (action === 'stop') await service.stopServer(id);
        else await service.onModuleDestroy();
        expect(jest.getTimerCount()).toBe(0);
        await jest.advanceTimersByTimeAsync(10000);
        expect(childProcess.spawn).toHaveBeenCalledTimes(1);
        expect(service.getServerStatus(id)?.status).toBe('stopped');
      }
    );

    it('replaces the old retry deadline on a manual restart and resets after recovery', async () => {
      await expect(service.startServer(id)).rejects.toThrow(/exited before initialization/);
      await jest.advanceTimersByTimeAsync(2000);
      await expect(service.restartServer(id)).rejects.toThrow(/exited before initialization/);
      ready = true;
      await jest.advanceTimersByTimeAsync(3000);
      expect(childProcess.spawn).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(2000);
      expect(childProcess.spawn).toHaveBeenCalledTimes(3);
      expect(service.getServerStatus(id)).toMatchObject({ status: 'running', restartCount: 0 });
      await service.stopServer(id);
      expect(jest.getTimerCount()).toBe(0);
    });

    it('does not spawn after stop while a retry is awaiting organization credentials', async () => {
      await expect(service.startServer(id, 'org')).rejects.toThrow(/exited before initialization/);
      let release: () => void;
      credentials.getCredentials.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          release = resolve;
        })
      );
      await jest.advanceTimersByTimeAsync(5000);
      expect(service.getServerStatus(id, 'org')?.status).toBe('starting');
      await service.stopServer(id, 'org');
      release();
      await jest.advanceTimersByTimeAsync(5000);
      expect(childProcess.spawn).toHaveBeenCalledTimes(1);
      expect(service.getServerStatus(id, 'org')?.status).toBe('stopped');
    });
  });

  it('turns MCP isError tool responses into thrown failures', () => {
    const service = new MCPClientService(new ConfigService(), credentials);

    expect(() =>
      (service as any).normalizeToolResult('server', 'tool', {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: 'upstream denied the request' }),
          },
        ],
      })
    ).toThrow(/upstream denied the request/);
  });
});
