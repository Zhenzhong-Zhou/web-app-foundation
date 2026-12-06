import { Module } from '@nestjs/common';

import { AuthorizationModule } from '../../core/authorization/authorization.module';
import { DocumentsModule } from '../../core/documents/documents.module';
import { StockModule } from '../stock/stock.module';
import { ShipBackService } from './ship-back.service';
import { SupplierAnswersService } from './supplier-answers.service';
import { SupplierReturnDocumentsController } from './supplier-return-documents.controller';
import { SupplierReturnListService } from './supplier-return-list.service';
import { SupplierReturnPrintService } from './supplier-return-print.service';
import { SupplierReturnsController } from './supplier-returns.controller';
import { SupplierReturnsService } from './supplier-returns.service';

@Module({
  // For PermissionsService: what of a return the reader may see (ADR-080);
  // for StockService: Ship back and its undo write movements (ADR-023);
  // for DocumentsService: its paper (R7).
  imports: [AuthorizationModule, StockModule, DocumentsModule],
  controllers: [SupplierReturnsController, SupplierReturnDocumentsController],
  providers: [
    SupplierReturnsService,
    SupplierReturnListService,
    ShipBackService,
    SupplierAnswersService,
    SupplierReturnPrintService,
  ],
})
export class SupplierReturnsModule {}
