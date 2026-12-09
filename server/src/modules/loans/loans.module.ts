import { Module } from '@nestjs/common';

import { LentRecordsController } from './lent-records.controller';
import { LentRecordsService } from './lent-records.service';

/**
 * Goods with another party (ADR-099): lent records, raised and moved by
 * their own steps, and borrowed goods kept outside stock.
 */
@Module({
  controllers: [LentRecordsController],
  providers: [LentRecordsService],
})
export class LoansModule {}
