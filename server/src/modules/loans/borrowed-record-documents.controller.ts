import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import type { Response } from 'express';

import { PERMISSIONS } from '../../core/authorization/permissions';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { DocumentsService } from '../../core/documents/documents.service';
import {
  DownloadAsked,
  PdfResponse,
} from '../../core/documents/pdf-response.decorator';
import { printableBorrowedRecord } from './borrowed-record-document';
import { BorrowedRecordPrintService } from './borrowed-record-print.service';

/**
 * A borrowed record's paper, Borrowed goods, to travel with the goods when
 * they are given back (ADR-099, R14).
 */
@Controller({ path: 'borrowed-records/:id/pdf', version: '1' })
export class BorrowedRecordDocumentsController {
  constructor(
    private readonly records: BorrowedRecordPrintService,
    private readonly documents: DocumentsService,
  ) {}

  /**
   * The record as a PDF, under the permission that reads it: it has no
   * prices, so whoever may see the record may print it (ADR-099, A3).
   * Inline for Print, an attachment with ?download=1.
   */
  @Get()
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  @PdfResponse('/borrowed-records/:id')
  async pdf(
    @Param('id', ParseUUIDPipe) id: string,
    @DownloadAsked() download: boolean,
    @Res() res: Response,
  ): Promise<void> {
    await this.documents.send(
      res,
      download,
      this.records.read(id).then(printableBorrowedRecord),
    );
  }
}
