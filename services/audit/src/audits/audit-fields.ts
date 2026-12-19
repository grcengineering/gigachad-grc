import { BadRequestException } from '@nestjs/common';

export const AUDIT_TYPES = [
  'internal',
  'external',
  'surveillance',
  'certification',
  'regulatory',
  'internal_review',
];

type Schedule = {
  plannedStartDate?: string | Date | null;
  plannedEndDate?: string | Date | null;
};

// Partial edits can change one boundary or explicitly clear it with null.
export function validateSchedule(changes: Schedule, existing: Schedule = {}) {
  const {
    plannedStartDate: start = existing.plannedStartDate,
    plannedEndDate: end = existing.plannedEndDate,
  } = changes;
  if (start && end && new Date(start) > new Date(end)) {
    throw new BadRequestException('End date must be on or after start date.');
  }
}
