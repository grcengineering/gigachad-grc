import { IsString, IsOptional, IsEnum, Matches } from 'class-validator';
import { QuestionStatus } from '@prisma/client';

export class CreateQuestionDto {
  @IsString()
  questionnaireId: string;

  @IsString()
  @IsOptional()
  questionNumber?: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsString()
  @Matches(/\S/)
  questionText: string;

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
  knowledgeBaseId?: string;
}
