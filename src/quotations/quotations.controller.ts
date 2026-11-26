import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateQuotationDto, SubmitQuoteDto } from './dto/quotations.dto';
import { QuotationsService } from './quotations.service';

@ApiTags('Quotations (RFQ)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('quotations')
export class QuotationsController {
  constructor(private readonly quotationsService: QuotationsService) {}

  @Post()
  @Roles(Role.BUYER, Role.ADMIN)
  @ApiOperation({ summary: 'Create an RFQ and invite up to 8 verified vendors' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateQuotationDto) {
    return this.quotationsService.createRfq(user.id, dto);
  }

  @Post(':id/quotes')
  @Roles(Role.VENDOR)
  @ApiOperation({ summary: 'Submit a vendor quote for an invited RFQ' })
  submitQuote(
    @CurrentUser() user: AuthUser,
    @Param('id') quotationId: string,
    @Body() dto: SubmitQuoteDto,
  ) {
    return this.quotationsService.submitQuote(user.id, quotationId, dto);
  }

  @Post(':id/quotes/:quoteId/accept')
  @Roles(Role.BUYER, Role.ADMIN)
  @ApiOperation({
    summary: 'Atomically accept one quote and reject competing quotes',
  })
  acceptQuote(
    @CurrentUser() user: AuthUser,
    @Param('id') quotationId: string,
    @Param('quoteId') quoteId: string,
  ) {
    return this.quotationsService.acceptQuote(user.id, quotationId, quoteId);
  }
}
