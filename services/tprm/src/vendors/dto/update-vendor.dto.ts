import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateVendorDto } from './create-vendor.dto';

// After onboarding dates belong to the individual contract, not the vendor.
export class UpdateVendorDto extends PartialType(
  OmitType(CreateVendorDto, ['contractStart', 'contractEnd'] as const)
) {}
