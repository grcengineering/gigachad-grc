import { IsString, IsOptional, IsDateString, IsEnum, Matches } from 'class-validator';
import { QuestionStatus } from '@prisma/client';

export class UpdateQuestionDto {
  @IsString()
  @IsOptional()
  questionNumber?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @Matches(/\S/)
  @IsOptional()
  questionText?: string;

  @IsString()
  @IsOptional()
  answerText?: string;

  @IsEnum(QuestionStatus)
  @IsOptional()
  status?: QuestionStatus;

  @IsString()
  @IsOptional()
  assignedTo?: string;

  @IsString()
  @IsOptional()
  reviewedBy?: string;

  @IsDateString()
  @IsOptional()
  reviewedAt?: string;

  @IsString()
  @IsOptional()
  knowledgeBaseId?: string;
}
