import { Module } from '@nestjs/common';

import { AuthorizationModule } from '../../core/authorization/authorization.module';
import { DocumentsModule } from '../../core/documents/documents.module';
import { StockModule } from '../stock/stock.module';
import { BorrowedCorrectionsService } from './borrowed-corrections.service';
import { BorrowedRecordListService } from './borrowed-record-list.service';
import { BorrowedRecordsController } from './borrowed-records.controller';
import { BorrowedRecordsService } from './borrowed-records.service';
import { CloseService } from './close.service';
import { HandOverService } from './hand-over.service';
import { LentRecordDocumentsController } from './lent-record-documents.controller';
import { LentRecordListService } from './lent-record-list.service';
import { LentRecordPrintService } from './lent-record-print.service';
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
  // movements (ADR-023); for DocumentsService: Goods on loan (R9).
  imports: [AuthorizationModule, StockModule, DocumentsModule],
  controllers: [
    LentRecordsController,
    LentRecordDocumentsController,
    BorrowedRecordsController,
  ],
  providers: [
    LentRecordsService,
    LentRecordListService,
    MoveDayService,
    HandOverService,
    TakeBackService,
    CloseService,
    LentRecordPrintService,
    BorrowedRecordsService,
    BorrowedRecordListService,
    BorrowedCorrectionsService,
  ],
})
export class LoansModule {}
