import { BadRequestException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateTransactionDto,
  ListTransactionsQueryDto,
} from './dto/transactions.dto';

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async createIdempotent(
    userId: string,
    idempotencyKey: string | undefined,
    dto: CreateTransactionDto,
  ) {
    const key = idempotencyKey?.trim();
    if (!key) {
      throw new BadRequestException('Idempotency-Key header is required');
    }

    const existing = await this.prisma.transaction.findUnique({
      where: { idempotencyKey: key },
    });

    if (existing) {
      return { replayed: true, transaction: existing };
    }

    const transaction = await this.prisma.transaction.create({
      data: {
        userId,
        idempotencyKey: key,
        reference: `TXN-${randomUUID().slice(0, 8).toUpperCase()}`,
        amount: dto.amount,
        currency: dto.currency ?? 'ETB',
        type: dto.type,
      },
    });

    return { replayed: false, transaction };
  }

  async listScoped(actor: AuthUser, query: ListTransactionsQueryDto) {
    const isPrivileged =
      actor.role === Role.ADMIN || actor.role === Role.OPERATOR;

    // Prevent IDOR: non-privileged roles are strictly scoped to their JWT identity
    const scopedUserId = isPrivileged ? query.userId : actor.id;

    return this.prisma.transaction.findMany({
      where: scopedUserId ? { userId: scopedUserId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: query.limit ?? 20,
    });
  }
}
