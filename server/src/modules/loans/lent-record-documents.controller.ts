import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { PERMISSIONS } from '../../core/authorization/permissions';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { DocumentsService } from '../../core/documents/documents.service';
import {
  DownloadAsked,
  PdfResponse,
} from '../../core/documents/pdf-response.decorator';
import { noteDocumentKind } from '../../core/documents/refusal-page.filter';
import { printableLentRecord } from './lent-record-document';
import { LentRecordPrintService } from './lent-record-print.service';

/**
 * A lent record's paper, Goods on loan, or Goods on consignment for a
 * consignment record, to travel with the goods (ADR-099, R9; amended, R10).
 */
@Controller({ path: 'lent-records/:id/pdf', version: '1' })
export class LentRecordDocumentsController {
  constructor(
    private readonly records: LentRecordPrintService,
    private readonly documents: DocumentsService,
  ) {}

  /**
   * The record as a PDF, under the permission that reads it: it has no
   * prices, so whoever may see the record may print it (ADR-099, A3).
   * Inline for Print, an attachment with ?download=1.
   */
  @Get()
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  @PdfResponse('/lent-records/:id')
  async pdf(
    @Param('id', ParseUUIDPipe) id: string,
    @DownloadAsked() download: boolean,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.documents.send(
      res,
      download,
      this.records.read(id).then((record) => {
        // Known from here, so a refusal after it says which (CS47a).
        noteDocumentKind(req, record.kind);
        return printableLentRecord(record);
      }),
    );
  }
}
