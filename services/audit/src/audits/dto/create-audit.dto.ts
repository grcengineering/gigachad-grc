import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsDateString,
  IsIn,
  Matches,
} from 'class-validator';
import { AUDIT_TYPES } from '../audit-fields';

export class CreateAuditDto {
  // organizationId is injected by controller from user context, so it's optional in request
  @IsString()
  @IsOptional()
  organizationId?: string;

  @IsString()
  @IsOptional()
  auditId?: string;

  @IsIn(AUDIT_TYPES)
  auditType: string;

  @IsString()
  @Matches(/\S/)
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  framework?: string;

  @IsString()
  @IsOptional()
  scope?: string;

  @IsDateString({ strict: true })
  @IsOptional()
  plannedStartDate?: string;

  @IsDateString({ strict: true })
  @IsOptional()
  plannedEndDate?: string;

  @IsString()
  @IsOptional()
  leadAuditorId?: string;

  @IsArray()
  @IsOptional()
  auditTeam?: string[];

  @IsBoolean()
  @IsOptional()
  isExternal?: boolean;

  @IsString()
  @IsOptional()
  auditFirm?: string;

  @IsString()
  @IsOptional()
  externalLeadName?: string;

  @IsString()
  @IsOptional()
  externalLeadEmail?: string;

  @IsString()
  @IsOptional()
  objectives?: string;

  @IsString()
  @IsOptional()
  methodology?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];
}
