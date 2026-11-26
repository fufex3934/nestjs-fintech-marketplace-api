import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  CreateTransactionDto,
  ListTransactionsQueryDto,
} from './dto/transactions.dto';
import { TransactionsService } from './transactions.service';

@ApiTags('Transactions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post()
  @Roles(Role.ADMIN, Role.OPERATOR, Role.BUYER)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Unique client key preventing duplicate charges on retries',
  })
  @ApiOperation({ summary: 'Create an idempotent financial transaction' })
  create(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() dto: CreateTransactionDto,
  ) {
    return this.transactionsService.createIdempotent(user.id, idempotencyKey, dto);
  }

  @Get()
  @Roles(Role.ADMIN, Role.OPERATOR, Role.BUYER, Role.VENDOR)
  @ApiOperation({
    summary: 'List transactions scoped by role (prevents IDOR)',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListTransactionsQueryDto,
  ) {
    return this.transactionsService.listScoped(user, query);
  }
}
