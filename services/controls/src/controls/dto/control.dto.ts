import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsBoolean,
  IsEnum,
  MaxLength,
  Min,
  Max,
  IsNumber,
  IsObject,
  ArrayUnique,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ImplementationDetailsDto, ImplementationStatus } from './implementation.dto';

export enum ControlCategory {
  ACCESS_CONTROL = 'access_control',
  ASSET_MANAGEMENT = 'asset_management',
  DATA_PROTECTION = 'data_protection',
  NETWORK_SECURITY = 'network_security',
  INCIDENT_RESPONSE = 'incident_response',
  BUSINESS_CONTINUITY = 'business_continuity',
  CHANGE_MANAGEMENT = 'change_management',
  RISK_MANAGEMENT = 'risk_management',
  VENDOR_MANAGEMENT = 'vendor_management',
  PHYSICAL_SECURITY = 'physical_security',
  HUMAN_RESOURCES = 'human_resources',
  COMPLIANCE = 'compliance',
  OTHER = 'other',
}

export class CreateControlDto {
  @ApiPropertyOptional({ enum: ImplementationStatus })
  @IsOptional()
  @IsEnum(ImplementationStatus)
  status?: ImplementationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ImplementationDetailsDto)
  implementation?: ImplementationDetailsDto;

  @ApiPropertyOptional({ type: [String], description: 'Requirements to map to this control' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  requirementIds?: string[];

  @ApiProperty({ example: 'AC-001', description: 'Unique control identifier' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  controlId: string;

  @ApiProperty({ example: 'Access Control Policy', description: 'Control title' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiProperty({ description: 'Detailed description of the control' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  description: string;

  @ApiProperty({ enum: ControlCategory, example: ControlCategory.ACCESS_CONTROL })
  @IsEnum(ControlCategory)
  category: ControlCategory;

  @ApiPropertyOptional({ example: 'authentication' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subcategory?: string;

  @ApiPropertyOptional({ type: [String], example: ['authentication', 'mfa'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({ description: 'Implementation guidance' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  guidance?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  automationSupported?: boolean;
}

export class ControlImplementationEditDto extends ImplementationDetailsDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  id: string;
}

export class UpdateControlDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ControlImplementationEditDto)
  implementation?: ControlImplementationEditDto;

  @ApiPropertyOptional({ example: 'Access Control Policy' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ enum: ControlCategory })
  @IsOptional()
  @IsEnum(ControlCategory)
  category?: ControlCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subcategory?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  guidance?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  automationSupported?: boolean;
}

export class ControlFilterDto {
  @ApiPropertyOptional({ enum: ControlCategory, isArray: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? [value] : value))
  @IsArray()
  @IsString({ each: true })
  category?: ControlCategory[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by framework ID' })
  @IsOptional()
  @IsString()
  frameworkId?: string;

  @ApiPropertyOptional({
    description: 'Filter by implementation status (can be single value or array)',
    enum: ['implemented', 'in_progress', 'not_started', 'not_applicable'],
  })
  @IsOptional()
  @IsEnum(ImplementationStatus, { each: true })
  status?: string | string[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  customOnly?: boolean;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(500)
  limit?: number;

  @ApiPropertyOptional({ default: 'controlId' })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  sortOrder?: 'asc' | 'desc';
}

export class BulkControlItemDto {
  @ApiProperty({ example: 'AC-001', description: 'Unique control identifier' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  controlId: string;

  @ApiProperty({ example: 'Access Control Policy', description: 'Control title' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiProperty({ description: 'Detailed description of the control' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  description: string;

  @ApiProperty({ enum: ControlCategory, example: ControlCategory.ACCESS_CONTROL })
  @IsEnum(ControlCategory)
  category: ControlCategory;

  @ApiPropertyOptional({ example: 'authentication' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subcategory?: string;

  @ApiPropertyOptional({ type: [String], example: ['authentication', 'mfa'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({ description: 'Implementation guidance' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  guidance?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  automationSupported?: boolean;
}

export class BulkUploadControlsDto {
  @ApiProperty({
    type: [BulkControlItemDto],
    description: 'Array of controls to import',
  })
  @IsArray()
  controls: BulkControlItemDto[];

  @ApiPropertyOptional({
    default: false,
    description: 'Skip controls that already exist instead of failing',
  })
  @IsOptional()
  @IsBoolean()
  skipExisting?: boolean;

  @ApiPropertyOptional({
    default: false,
    description: 'Update existing controls instead of skipping',
  })
  @IsOptional()
  @IsBoolean()
  updateExisting?: boolean;
}

export class BulkUploadResultDto {
  @ApiProperty({ description: 'Total controls processed' })
  total: number;

  @ApiProperty({ description: 'Successfully created controls' })
  created: number;

  @ApiProperty({ description: 'Updated controls (if updateExisting=true)' })
  updated: number;

  @ApiProperty({ description: 'Skipped controls (if skipExisting=true)' })
  skipped: number;

  @ApiProperty({ description: 'Failed controls with error messages' })
  errors: Array<{
    controlId: string;
    error: string;
    row?: number;
  }>;
}
