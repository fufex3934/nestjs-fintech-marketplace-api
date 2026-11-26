import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { QuotationStatus, QuoteStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuotationDto, SubmitQuoteDto } from './dto/quotations.dto';

export const MAX_VENDOR_INVITES_PER_RFQ = 8;
export const RFQ_EXPIRY_HOURS = 48;
export const MAX_REQUIREMENTS_BYTES = 10_240;

@Injectable()
export class QuotationsService {
  constructor(private readonly prisma: PrismaService) {}

  async createRfq(buyerId: string, dto: CreateQuotationDto) {
    const reqBytes = Buffer.byteLength(JSON.stringify(dto.requirements), 'utf8');
    if (reqBytes > MAX_REQUIREMENTS_BYTES) {
      throw new BadRequestException('Requirements payload exceeds 10KB cap');
    }

    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    // Tiered matching: only verified vendors in category, capped at 8 ordered by response rate
    const matchedVendors = await this.prisma.vendorProfile.findMany({
      where: {
        verified: true,
        categories: { some: { id: dto.categoryId } },
      },
      orderBy: [{ responseRate: 'desc' }],
      take: MAX_VENDOR_INVITES_PER_RFQ,
      select: { id: true },
    });

    const expiresAt = new Date(Date.now() + RFQ_EXPIRY_HOURS * 3_600_000);

    return this.prisma.quotation.create({
      data: {
        buyerId,
        categoryId: dto.categoryId,
        title: dto.title,
        requirements: dto.requirements as object,
        expiresAt,
        invites: {
          createMany: {
            data: matchedVendors.map((vendor) => ({ vendorId: vendor.id })),
            skipDuplicates: true,
          },
        },
      },
      include: { invites: true },
    });
  }

  async submitQuote(
    vendorUserId: string,
    quotationId: string,
    dto: SubmitQuoteDto,
  ) {
    const vendor = await this.prisma.vendorProfile.findUnique({
      where: { userId: vendorUserId },
      select: { id: true, verified: true },
    });

    if (!vendor || !vendor.verified) {
      throw new ForbiddenException('Verified vendor profile required');
    }

    const rfq = await this.prisma.quotation.findUnique({
      where: { id: quotationId },
      include: { invites: { where: { vendorId: vendor.id } } },
    });

    if (!rfq) {
      throw new NotFoundException('Quotation not found');
    }

    if (rfq.invites.length === 0) {
      throw new ForbiddenException('Vendor was not invited to this RFQ');
    }

    if (
      rfq.expiresAt < new Date() ||
      (rfq.status !== QuotationStatus.OPEN &&
        rfq.status !== QuotationStatus.QUOTED)
    ) {
      throw new ConflictException('Quotation is closed or expired');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.quote.findUnique({
        where: {
          quotationId_vendorId: {
            quotationId,
            vendorId: vendor.id,
          },
        },
      });

      if (existing) {
        throw new ConflictException('Vendor has already submitted a quote');
      }

      const quote = await tx.quote.create({
        data: {
          quotationId,
          vendorId: vendor.id,
          amount: dto.amount,
          leadTimeDays: dto.leadTimeDays,
          notes: dto.notes,
        },
      });

      if (rfq.status === QuotationStatus.OPEN) {
        await tx.quotation.update({
          where: { id: quotationId },
          data: { status: QuotationStatus.QUOTED },
        });
      }

      return quote;
    });
  }

  async acceptQuote(buyerId: string, quotationId: string, quoteId: string) {
    return this.prisma.$transaction(async (tx) => {
      const rfq = await tx.quotation.findUnique({
        where: { id: quotationId },
        select: { id: true, buyerId: true, status: true, expiresAt: true },
      });

      if (!rfq) {
        throw new NotFoundException('Quotation not found');
      }
      if (rfq.buyerId !== buyerId) {
        throw new ForbiddenException('Only the RFQ owner can accept quotes');
      }
      if (
        rfq.expiresAt < new Date() ||
        (rfq.status !== QuotationStatus.OPEN &&
          rfq.status !== QuotationStatus.QUOTED)
      ) {
        throw new ConflictException('Quotation can no longer accept quotes');
      }

      const targetQuote = await tx.quote.findFirst({
        where: { id: quoteId, quotationId },
        select: { id: true },
      });

      if (!targetQuote) {
        throw new NotFoundException('Quote not found on this quotation');
      }

      const claimed = await tx.quotation.updateMany({
        where: {
          id: quotationId,
          status: { in: [QuotationStatus.OPEN, QuotationStatus.QUOTED] },
        },
        data: { status: QuotationStatus.ACCEPTED },
      });

      if (claimed.count === 0) {
        throw new ConflictException('Quotation has already been accepted');
      }

      const accepted = await tx.quote.update({
        where: { id: quoteId },
        data: { status: QuoteStatus.ACCEPTED },
      });

      await tx.quote.updateMany({
        where: {
          quotationId,
          id: { not: quoteId },
          status: QuoteStatus.SUBMITTED,
        },
        data: { status: QuoteStatus.REJECTED },
      });

      return accepted;
    });
  }
}
