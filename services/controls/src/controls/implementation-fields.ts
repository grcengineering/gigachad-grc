import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { ImplementationDetailsDto } from './dto/implementation.dto';

export function calculateNextTestDue(frequency: string): Date {
  const now = new Date();
  switch (frequency) {
    case 'continuous':
    case 'daily':
      return new Date(now.setDate(now.getDate() + 1));
    case 'weekly':
      return new Date(now.setDate(now.getDate() + 7));
    case 'monthly':
      return new Date(now.setMonth(now.getMonth() + 1));
    case 'semi_annually':
      return new Date(now.setMonth(now.getMonth() + 6));
    case 'annually':
      return new Date(now.setFullYear(now.getFullYear() + 1));
    default:
      return new Date(now.setMonth(now.getMonth() + 3));
  }
}

export async function requireActiveOwner(
  prisma: PrismaService,
  organizationId: string,
  userId?: string
) {
  if (!userId) return;
  const user = await prisma.user.findFirst({
    where: { id: userId, organizationId, status: 'active' },
    select: { id: true },
  });
  if (!user) throw new NotFoundException(`User with ID ${userId} not found`);
}

// Shared allowlist for both the implementation API and nested control saves.
export function implementationFields(dto: ImplementationDetailsDto, previousFrequency?: string) {
  return {
    ownerId: dto.ownerId,
    implementationNotes: dto.implementationNotes,
    effectivenessScore: dto.effectivenessScore,
    testingFrequency: dto.testingFrequency ?? undefined,
    ...(dto.testingFrequency && dto.testingFrequency !== previousFrequency
      ? { nextTestDue: calculateNextTestDue(dto.testingFrequency) }
      : {}),
  };
}
