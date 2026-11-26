import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { QuotationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  MAX_VENDOR_INVITES_PER_RFQ,
  QuotationsService,
} from './quotations.service';

describe('QuotationsService', () => {
  function makeService(prismaOverrides: Record<string, unknown>) {
    return new QuotationsService(prismaOverrides as unknown as PrismaService);
  }

  it('caps matched vendor invites at 8 verified vendors', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { id: 'v1' },
      { id: 'v2' },
    ]);
    const create = jest.fn().mockResolvedValue({ id: 'q1', invites: [] });

    const service = makeService({
      category: { findUnique: jest.fn().mockResolvedValue({ id: 'cat1' }) },
      vendorProfile: { findMany },
      quotation: { create },
    });

    await service.createRfq('buyer-1', {
      categoryId: 'cat1',
      title: 'CNC Lathe',
      requirements: { power: '380V' },
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { verified: true, categories: { some: { id: 'cat1' } } },
        take: MAX_VENDOR_INVITES_PER_RFQ,
      }),
    );
  });

  it('rejects requirements payloads over 10KB', async () => {
    const service = makeService({});
    await expect(
      service.createRfq('buyer-1', {
        categoryId: 'cat1',
        title: 'Oversized RFQ',
        requirements: { blob: 'x'.repeat(11_000) },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks uninvited vendor from submitting a quote', async () => {
    const service = makeService({
      vendorProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: 'v1', verified: true }),
      },
      quotation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'q1',
          status: QuotationStatus.OPEN,
          expiresAt: new Date(Date.now() + 60_000),
          invites: [],
        }),
      },
    });

    await expect(
      service.submitQuote('user-v1', 'q1', { amount: 1000, leadTimeDays: 5 }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents accepting quotes on expired quotations', async () => {
    const tx = {
      quotation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'q1',
          buyerId: 'buyer-1',
          status: QuotationStatus.QUOTED,
          expiresAt: new Date(Date.now() - 10_000),
        }),
      },
    };

    const service = makeService({
      $transaction: jest.fn((cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    await expect(
      service.acceptQuote('buyer-1', 'q1', 'quote-1'),
    ).rejects.toThrow(ConflictException);
  });
});
