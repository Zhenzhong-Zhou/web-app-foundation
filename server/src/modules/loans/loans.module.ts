import { Module } from '@nestjs/common';

import { AuthorizationModule } from '../../core/authorization/authorization.module';
import { StockModule } from '../stock/stock.module';
import { HandOverService } from './hand-over.service';
import { LentRecordsController } from './lent-records.controller';
import { LentRecordsService } from './lent-records.service';

/**
 * Goods with another party (ADR-099): lent records, raised and moved by
 * their own steps, and borrowed goods kept outside stock.
 */
@Module({
  // For PermissionsService: whether the reader may see places (ADR-080);
  // for StockService: Hand over and its undo write movements (ADR-023).
  imports: [AuthorizationModule, StockModule],
  controllers: [LentRecordsController],
  providers: [LentRecordsService, HandOverService],
})
export class LoansModule {}
