import {
  IsString,
  IsOptional,
  IsDateString,
  IsArray,
  IsObject,
  IsEnum,
  IsEmail,
  Matches,
} from 'class-validator';
import { Priority, QuestionnaireStatus } from '@prisma/client';

export class UpdateQuestionnaireDto {
  @IsString()
  @Matches(/\S/)
  @IsOptional()
  requesterName?: string;

  @IsEmail()
  @IsOptional()
  requesterEmail?: string;

  @IsString()
  @IsOptional()
  company?: string;

  @IsString()
  @Matches(/\S/)
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(QuestionnaireStatus)
  @IsOptional()
  status?: QuestionnaireStatus;

  @IsEnum(Priority)
  @IsOptional()
  priority?: Priority;

  @IsDateString({ strict: true })
  @IsOptional()
  dueDate?: string | null;

  @IsDateString()
  @IsOptional()
  completedAt?: string;

  @IsString()
  @IsOptional()
  assignedTo?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
