import { BadRequestException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from './transactions.service';

describe('TransactionsService', () => {
  it('requires Idempotency-Key header', async () => {
    const service = new TransactionsService({} as PrismaService);
    await expect(
      service.createIdempotent('u1', undefined, {
        amount: 500,
        type: 'FEE_PAYMENT',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('replays existing transaction instead of creating a duplicate', async () => {
    const existing = { id: 'tx1', idempotencyKey: 'idem-123', amount: 500 };
    const create = jest.fn();
    const service = new TransactionsService({
      transaction: {
        findUnique: jest.fn().mockResolvedValue(existing),
        create,
      },
    } as unknown as PrismaService);

    const result = await service.createIdempotent('u1', 'idem-123', {
      amount: 500,
      type: 'FEE_PAYMENT',
    });

    expect(result).toEqual({ replayed: true, transaction: existing });
    expect(create).not.toHaveBeenCalled();
  });

  it('scopes non-privileged users to their own id (prevents IDOR)', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TransactionsService({
      transaction: { findMany },
    } as unknown as PrismaService);

    await service.listScoped(
      { id: 'buyer-1', email: 'b@x.com', role: Role.BUYER },
      { userId: 'victim-user-99', limit: 10 },
    );

    expect(findMany).toHaveBeenCalledWith({
      where: { userId: 'buyer-1' },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  });

  it('allows ADMIN to filter across users', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TransactionsService({
      transaction: { findMany },
    } as unknown as PrismaService);

    await service.listScoped(
      { id: 'admin-1', email: 'a@x.com', role: Role.ADMIN },
      { userId: 'buyer-2', limit: 25 },
    );

    expect(findMany).toHaveBeenCalledWith({
      where: { userId: 'buyer-2' },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  });
});
