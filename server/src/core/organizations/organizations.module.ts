import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { AuthorizationModule } from '../authorization/authorization.module';
import { FilesModule } from '../files/files.module';
import { ExportContributions } from './export-contributions';
import { OrganizationExportService } from './organization-export.service';
import { OrganizationController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { PriceListChecks } from './price-list-checks';
import { TimeZoneChanges } from './time-zone-changes';

@Module({
  // FilesService attaches and releases the logo (ADR-060); the storage and
  // AuditService for the export, and PermissionsService for who sees the
  // last one (ADR-070).
  imports: [AuditModule, AuthorizationModule, FilesModule],
  controllers: [OrganizationController],
  providers: [
    OrganizationsService,
    OrganizationExportService,
    ExportContributions,
    TimeZoneChanges,
    PriceListChecks,
  ],
  // Exported for invoicing, which adds its documents to the export
  // (ADR-071); and for stock, which fills its kept facts again after a
  // change of time zone (ADR-095, E13); and for price lists, which check
  // a default sale list may be named (ADR-049, #730).
  exports: [ExportContributions, TimeZoneChanges, PriceListChecks],
})
export class OrganizationsModule {}
