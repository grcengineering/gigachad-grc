import {
  BadRequestException,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  Header,
  Headers,
  Injectable,
  NotFoundException,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser, JwtAuthGuard, UserContext } from '@gigachad-grc/shared';
import { Request } from 'express';
import {
  MAX_PAGE_SIZE,
  parseSelfRequestFilters,
  requireIdentifier,
  SELF_REQUEST_STATUSES,
} from './dto/self-requests.dto';
import { SelfRequestsService } from './self-requests.service';

@Injectable()
export class EmployeeReadsGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (process.env.GRC_EMPLOYEE_READS_ENABLED !== 'true') throw new NotFoundException();
    const { headers } = context.switchToHttp().getRequest<Request>();
    if (headers['transfer-encoding'] || Number(headers['content-length'] ?? 0) !== 0) {
      throw new BadRequestException('Request body not allowed');
    }
    return true;
  }
}

// This first slice is for the first-party web client only. An MCP token is
// never a substitute for a service-audience token issued to that client.
@Injectable()
class EmployeeClientGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      tokenClientId?: string;
      tokenAudience?: string | string[];
      tokenType?: string;
      tokenExp?: number;
      user: UserContext;
    }>();
    const audience = request.tokenAudience;
    const tenants = process.env.GRC_EMPLOYEE_READS_ORGS?.split(',').map((id) => id.trim());
    return (
      request.tokenType === 'Bearer' &&
      request.tokenClientId === (process.env.GRC_EMPLOYEE_WEB_CLIENT_ID || 'grc-frontend') &&
      (audience === 'grc-services' ||
        (Array.isArray(audience) && audience.includes('grc-services'))) &&
      typeof request.tokenExp === 'number' &&
      request.tokenExp > Date.now() / 1000 &&
      tenants?.includes(request.user.organizationId) === true
    );
  }
}

@ApiTags('My Audit Requests')
@ApiBearerAuth()
@ApiHeader({
  name: 'X-Workspace-Id',
  required: false,
  description: 'Required for workspace audits',
})
@Controller('api/audit-requests/self')
// Use the production JWT verifier directly, never the dev or API-key guard.
@UseGuards(EmployeeReadsGuard, JwtAuthGuard, EmployeeClientGuard)
export class SelfRequestsController {
  constructor(private readonly requests: SelfRequestsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'status', required: false, enum: [...SELF_REQUEST_STATUSES] })
  @ApiQuery({ name: 'dueBefore', required: false, type: String, format: 'date-time' })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: MAX_PAGE_SIZE },
  })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  list(
    @CurrentUser() user: UserContext,
    @Headers('x-workspace-id') workspaceId: string | undefined,
    @Query() query: Record<string, unknown>
  ) {
    return this.requests.list(user, workspaceId, parseSelfRequestFilters(query));
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  detail(
    @CurrentUser() user: UserContext,
    @Headers('x-workspace-id') workspaceId: string | undefined,
    @Param('id') id: string,
    @Query() query: Record<string, unknown>
  ) {
    if (Object.keys(query).length) throw new BadRequestException('Unexpected query parameter');
    return this.requests.detail(user, workspaceId, requireIdentifier(id));
  }
}
