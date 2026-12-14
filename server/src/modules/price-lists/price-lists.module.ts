import { Module } from '@nestjs/common';

import { OrganizationsModule } from '../../core/organizations/organizations.module';
import { PriceListsController } from './price-lists.controller';
import { PriceListsService } from './price-lists.service';

/**
 * Price lists (ADR-049). The functions that resolve a line's default price
 * and check a list may be assigned live in list-price.ts and are imported
 * directly by orders and partners: they run inside those modules'
 * transactions, so a provider would only add wiring. Core may not import
 * a module, so organizations' check of its default sale list is
 * registered in core's PriceListChecks instead (#730).
 */
@Module({
  imports: [OrganizationsModule],
  controllers: [PriceListsController],
  providers: [PriceListsService],
})
export class PriceListsModule {}
