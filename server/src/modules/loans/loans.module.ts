import { Module } from '@nestjs/common';

import { AuditModule } from '../../core/audit/audit.module';
import { AuthorizationModule } from '../../core/authorization/authorization.module';
import { DocumentsModule } from '../../core/documents/documents.module';
import { NotificationsModule } from '../../core/notifications/notifications.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { StockModule } from '../stock/stock.module';
import { BorrowedCorrectionsService } from './borrowed-corrections.service';
import { BorrowedRecordDocumentsController } from './borrowed-record-documents.controller';
import { BorrowedRecordListService } from './borrowed-record-list.service';
import { BorrowedRecordPrintService } from './borrowed-record-print.service';
import { BorrowedRecordsController } from './borrowed-records.controller';
import { BorrowedRecordsService } from './borrowed-records.service';
import { CloseService } from './close.service';
import { HandOverService } from './hand-over.service';
import { LateNoticesService } from './late-notices.service';
import { LateNoticesTimer } from './late-notices.timer';
import { LentRecordDocumentsController } from './lent-record-documents.controller';
import { LentRecordListService } from './lent-record-list.service';
import { LentRecordPrintService } from './lent-record-print.service';
import { LentRecordsController } from './lent-records.controller';
import { LentRecordsService } from './lent-records.service';
import { MoveDayService } from './move-day.service';
import { ReportSoldService } from './report-sold.service';
import { TakeBackService } from './take-back.service';

/**
 * Goods with another party (ADR-099): lent records, raised and moved by
 * their own steps, and borrowed goods kept outside stock.
 */
@Module({
  // For PermissionsService: whether the reader may see places (ADR-080);
  // for StockService: Hand over, Take back, Close, Report sold and their
  // undos write movements (ADR-023); for DocumentsService: Goods on loan (R9) and
  // Borrowed goods (R14); for NotificationsService: a record turned late,
  // in the bell (R14); for InvoiceDraftsService and AuditService: Report
  // sold's draft invoice and its own row in the log (CE11).
  imports: [
    AuthorizationModule,
    StockModule,
    DocumentsModule,
    NotificationsModule,
    InvoicesModule,
    AuditModule,
  ],
  controllers: [
    LentRecordsController,
    LentRecordDocumentsController,
    BorrowedRecordsController,
    BorrowedRecordDocumentsController,
  ],
  providers: [
    LentRecordsService,
    LentRecordListService,
    MoveDayService,
    HandOverService,
    TakeBackService,
    CloseService,
    ReportSoldService,
    LentRecordPrintService,
    BorrowedRecordsService,
    BorrowedRecordListService,
    BorrowedCorrectionsService,
    BorrowedRecordPrintService,
    LateNoticesService,
    LateNoticesTimer,
  ],
})
export class LoansModule {}
