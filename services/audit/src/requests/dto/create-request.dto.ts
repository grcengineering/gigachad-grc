import { IsString, IsOptional, IsDateString, IsEnum, IsArray, Matches } from 'class-validator';

export class CreateAuditRequestDto {
  @IsString()
  @Matches(/\S/)
  auditId: string;

  @IsOptional()
  @IsString()
  organizationId?: string;

  @IsString()
  @IsOptional()
  requestNumber?: string;

  @IsEnum(['control_documentation', 'policy', 'evidence', 'interview', 'access', 'walkthrough'])
  category: string;

  @IsString()
  @Matches(/\S/)
  title: string;

  @IsString()
  @Matches(/\S/)
  description: string;

  @IsString()
  @IsOptional()
  controlId?: string;

  @IsString()
  @IsOptional()
  requirementRef?: string;

  @IsEnum(['low', 'medium', 'high', 'critical'])
  @IsOptional()
  priority?: string;

  @IsString()
  @IsOptional()
  assignedTo?: string;

  @IsString()
  @IsOptional()
  assigneeId?: string;

  @IsString()
  @IsOptional()
  requestedBy?: string;

  @IsDateString({ strict: true })
  @IsOptional()
  dueDate?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];
}
