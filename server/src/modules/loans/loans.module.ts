import { Module } from '@nestjs/common';

import { AuthorizationModule } from '../../core/authorization/authorization.module';
import { StockModule } from '../stock/stock.module';
import { BorrowedRecordListService } from './borrowed-record-list.service';
import { BorrowedRecordsController } from './borrowed-records.controller';
import { BorrowedRecordsService } from './borrowed-records.service';
import { CloseService } from './close.service';
import { HandOverService } from './hand-over.service';
import { LentRecordListService } from './lent-record-list.service';
import { LentRecordsController } from './lent-records.controller';
import { LentRecordsService } from './lent-records.service';
import { MoveDayService } from './move-day.service';
import { TakeBackService } from './take-back.service';

/**
 * Goods with another party (ADR-099): lent records, raised and moved by
 * their own steps, and borrowed goods kept outside stock.
 */
@Module({
  // For PermissionsService: whether the reader may see places (ADR-080);
  // for StockService: Hand over, Take back, Close and their undos write
  // movements (ADR-023).
  imports: [AuthorizationModule, StockModule],
  controllers: [LentRecordsController, BorrowedRecordsController],
  providers: [
    LentRecordsService,
    LentRecordListService,
    MoveDayService,
    HandOverService,
    TakeBackService,
    CloseService,
    BorrowedRecordsService,
    BorrowedRecordListService,
  ],
})
export class LoansModule {}
