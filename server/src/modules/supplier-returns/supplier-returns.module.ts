import { Module } from '@nestjs/common';

import { AuthorizationModule } from '../../core/authorization/authorization.module';
import { StockModule } from '../stock/stock.module';
import { ShipBackService } from './ship-back.service';
import { SupplierAnswersService } from './supplier-answers.service';
import { SupplierReturnListService } from './supplier-return-list.service';
import { SupplierReturnsController } from './supplier-returns.controller';
import { SupplierReturnsService } from './supplier-returns.service';

@Module({
  // For PermissionsService: what of a return the reader may see (ADR-080);
  // for StockService: Ship back and its undo write movements (ADR-023).
  imports: [AuthorizationModule, StockModule],
  controllers: [SupplierReturnsController],
  providers: [
    SupplierReturnsService,
    SupplierReturnListService,
    ShipBackService,
    SupplierAnswersService,
  ],
})
export class SupplierReturnsModule {}
