import { BadRequestException } from '@nestjs/common';
import { isISO8601 } from 'class-validator';

export const SELF_REQUEST_STATUSES = [
  'open',
  'in_progress',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'clarification_needed',
] as const;

export const MAX_PAGE_SIZE = 25;

export interface SelfRequestFilters {
  status?: (typeof SELF_REQUEST_STATUSES)[number];
  dueBefore?: string;
  limit: number;
  cursor?: string;
}

export function requireIdentifier(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new BadRequestException('Invalid identifier');
  }
  return value;
}

// Validate the original query, including repeated keys, before any numeric coercion.
export function parseSelfRequestFilters(query: Record<string, unknown>): SelfRequestFilters {
  const allowed = ['status', 'dueBefore', 'limit', 'cursor'];
  if (
    Object.entries(query).some(
      ([key, value]) => !allowed.includes(key) || typeof value !== 'string'
    )
  ) {
    throw new BadRequestException('Unexpected query parameter');
  }
  const { status, dueBefore, limit, cursor } = query as Record<string, string>;
  if (status !== undefined && !SELF_REQUEST_STATUSES.some((value) => value === status)) {
    throw new BadRequestException('Invalid status');
  }
  if (
    dueBefore !== undefined &&
    (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(dueBefore) ||
      !isISO8601(dueBefore, { strict: true }))
  ) {
    throw new BadRequestException('Expected a UTC timestamp');
  }
  if (limit !== undefined && (!/^[1-9]\d?$/.test(limit) || Number(limit) > MAX_PAGE_SIZE)) {
    throw new BadRequestException('Invalid limit');
  }
  if (cursor !== undefined && !/^[A-Za-z0-9_-]{1,512}\.[A-Za-z0-9_-]{43}$/.test(cursor)) {
    throw new BadRequestException('Invalid cursor');
  }
  return {
    status: status as SelfRequestFilters['status'],
    dueBefore,
    limit: limit === undefined ? MAX_PAGE_SIZE : Number(limit),
    cursor,
  };
}
