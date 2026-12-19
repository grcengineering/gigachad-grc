import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  Matches,
  ValidateIf,
} from 'class-validator';
import { AUDIT_TYPES } from '../audit-fields';

export class UpdateAuditDto {
  @IsIn(AUDIT_TYPES)
  @ValidateIf((_, value) => value !== undefined)
  auditType?: string;

  @IsString()
  @Matches(/\S/)
  @ValidateIf((_, value) => value !== undefined)
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  framework?: string;

  @IsString()
  @IsOptional()
  scope?: string;

  @IsEnum(['planning', 'fieldwork', 'testing', 'reporting', 'completed', 'cancelled'])
  @IsOptional()
  status?: string;

  @IsDateString({ strict: true })
  @IsOptional()
  plannedStartDate?: string | null;

  @IsDateString({ strict: true })
  @IsOptional()
  plannedEndDate?: string | null;

  @IsDateString()
  @IsOptional()
  actualStartDate?: string;

  @IsDateString()
  @IsOptional()
  actualEndDate?: string;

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

  @IsBoolean()
  @IsOptional()
  auditPortalEnabled?: boolean;

  @IsString()
  @IsOptional()
  objectives?: string;

  @IsString()
  @IsOptional()
  methodology?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsEnum(['pass', 'pass_with_observations', 'fail'])
  @IsOptional()
  overallRating?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];
}
