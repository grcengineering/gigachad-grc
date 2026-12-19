import {
  ArrayNotEmpty,
  IsString,
  IsOptional,
  IsDateString,
  IsArray,
  IsObject,
  IsEnum,
  IsEmail,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Priority, QuestionnaireStatus } from '@prisma/client';

export class CreateQuestionnaireDto {
  @IsString()
  @IsOptional()
  organizationId?: string;

  @IsString()
  @Matches(/\S/)
  requesterName: string;

  @IsEmail()
  requesterEmail: string;

  @IsString()
  @IsOptional()
  requesterId?: string;

  @IsString()
  @IsOptional()
  company?: string;

  @IsString()
  @Matches(/\S/)
  title: string;

  // Legacy integrations can still add questions separately. An import is all-or-nothing.
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  @Matches(/\S/, { each: true })
  questions?: string[];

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
  dueDate?: string;

  @IsString()
  @IsOptional()
  assignedTo?: string;

  @IsString()
  @IsOptional()
  source?: string;

  @IsArray()
  @IsOptional()
  tags?: string[];

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
