import { ArrayMaxSize, ArrayNotEmpty, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateKnowledgeBaseDto } from './create-knowledge-base.dto';

export class BulkCreateKnowledgeBaseDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateKnowledgeBaseDto)
  entries: CreateKnowledgeBaseDto[];
}
