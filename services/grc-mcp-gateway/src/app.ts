import 'reflect-metadata';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { All, Controller, Get, Inject, Module, Req, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import type { GatewayPrincipal, AccessVerifier } from './identity/access-verifier';
import { AUDIT_SCOPE, createSyntheticServer } from './synthetic-audit';

export interface GatewayOptions {
  syntheticData?: boolean;
  verifyAccess?: AccessVerifier;
  discovery?: { issuer: string; resource: string };
}

const VERIFY_ACCESS = Symbol('verifyAccess');
const DISCOVERY = Symbol('discovery');
const metadataPath = '/.well-known/oauth-protected-resource/mcp';

@Controller()
class MetadataController {
  constructor(
    @Inject(DISCOVERY) private readonly config: NonNullable<GatewayOptions['discovery']>
  ) {}

  @Get(metadataPath)
  metadata() {
    return {
      resource: this.config.resource,
      authorization_servers: [this.config.issuer],
      scopes_supported: [AUDIT_SCOPE],
      bearer_methods_supported: ['header'],
    };
  }
}

@Controller('mcp')
class McpController {
  constructor(
    @Inject(VERIFY_ACCESS) private readonly verifyAccess: AccessVerifier,
    @Inject(DISCOVERY) private readonly config: GatewayOptions['discovery']
  ) {}

  @All()
  async handle(@Req() req: Request, @Res() res: Response) {
    res.set('Cache-Control', 'no-store');
    if (req.originalUrl !== '/mcp') return res.sendStatus(404);
    if (req.method !== 'POST') return res.set('Allow', 'POST').sendStatus(405);

    const { host, origin, authorization } = req.headers;
    const port = req.socket.localPort;
    if (
      (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) ||
      (origin !== undefined && origin !== `http://${host}`)
    ) {
      return res.sendStatus(403);
    }

    const token = /^Bearer +([A-Za-z0-9._~+/-]+=*)$/i.exec(authorization ?? '')?.[1];
    const challenge = this.config
      ? `Bearer resource_metadata="${new URL(metadataPath, this.config.resource).href}"`
      : 'Bearer';
    let principal: GatewayPrincipal;
    if (!token || req.headersDistinct.authorization?.length !== 1) {
      return res.set('WWW-Authenticate', challenge).sendStatus(401);
    }
    try {
      principal = await this.verifyAccess(token);
    } catch {
      return res
        .set('WWW-Authenticate', `${challenge}${this.config ? ',' : ''} error="invalid_token"`)
        .sendStatus(401);
    }
    if (!Array.isArray(principal?.scopes) || !principal.scopes.includes(AUDIT_SCOPE)) {
      return res
        .set('WWW-Authenticate', `Bearer error="insufficient_scope", scope="${AUDIT_SCOPE}"`)
        .sendStatus(403);
    }

    // A fresh pair per POST: neither the SDK nor our tool retains another caller's grant.
    const server = createSyntheticServer(principal);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: 64 * 1024,
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } finally {
      await server.close();
    }
  }
}

@Module({})
class GatewayModule {}

export async function createGatewayApp(options: GatewayOptions = {}) {
  const enabled = options.syntheticData === true;
  if (enabled && process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') {
    throw new Error('Synthetic MCP requires NODE_ENV=development or test');
  }
  if (enabled && typeof options.verifyAccess !== 'function') {
    throw new Error('Synthetic MCP requires an access verifier');
  }

  return NestFactory.create<NestExpressApplication>(
    {
      module: GatewayModule,
      controllers: enabled
        ? [McpController, ...(options.discovery ? [MetadataController] : [])]
        : [],
      providers: enabled
        ? [
            { provide: VERIFY_ACCESS, useValue: options.verifyAccess },
            { provide: DISCOVERY, useValue: options.discovery ?? null },
          ]
        : [],
    },
    // The SDK must read the original stream to enforce its request size limit.
    { bodyParser: false, logger: false, abortOnError: false }
  );
}
