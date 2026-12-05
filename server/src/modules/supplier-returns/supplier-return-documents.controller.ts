import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import type { Response } from 'express';

import { PERMISSIONS } from '../../core/authorization/permissions';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { DocumentsService } from '../../core/documents/documents.service';
import {
  DownloadAsked,
  PdfResponse,
} from '../../core/documents/pdf-response.decorator';
import { printableSupplierReturn } from './supplier-return-document';
import { SupplierReturnPrintService } from './supplier-return-print.service';

/** A supplier return's own paper, to travel with the goods (ADR-098, R7). */
@Controller({ path: 'supplier-returns/:id/pdf', version: '1' })
export class SupplierReturnDocumentsController {
  constructor(
    private readonly returns: SupplierReturnPrintService,
    private readonly documents: DocumentsService,
  ) {}

  /**
   * The return as a PDF, under the permission that reads it: it has no
   * prices, so whoever may see the return may print it. Inline for Print,
   * an attachment with ?download=1.
   */
  @Get()
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  @PdfResponse('/supplier-returns/:id')
  async pdf(
    @Param('id', ParseUUIDPipe) id: string,
    @DownloadAsked() download: boolean,
    @Res() res: Response,
  ): Promise<void> {
    await this.documents.send(
      res,
      download,
      this.returns.read(id).then(printableSupplierReturn),
    );
  }
}
