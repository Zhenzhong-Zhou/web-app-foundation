import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';

import { csvFile, everyRow, exportFilters } from '../../common/export';
import { reportFault } from '../../common/faults/tracker';
import { type AuditEntry, AuditService } from '../../core/audit/audit.service';
import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { recordContext } from '../../core/audit/audit-context';
import { Audited } from '../../core/audit/audited.decorator';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import type { RequestContext } from '../../core/auth/request-context';
import { PERMISSIONS } from '../../core/authorization/permissions';
import { PermissionsService } from '../../core/authorization/permissions.service';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { localeOf } from '../../i18n/translate';
import { CloseService } from './close.service';
import { CloseDto, UndoCloseDto } from './dto/close.dto';
import {
  HandOverDetailsDto,
  HandOverDto,
  HandOverNowDto,
  HandOverNowPlacesDto,
  HandOverNowPlanDto,
  HandOverPlanQueryDto,
  UndoHandOverDto,
} from './dto/hand-over.dto';
import type {
  HandOverPlaces,
  LentItemsOnHand,
  LentRecordEnvelope,
  LentRecordHandOverEnvelope,
  LentRecordMoveDayEnvelope,
  LentRecordPage,
  LentRecordTabCounts,
} from './dto/lent-record-response.dto';
import { ListLentRecordsDto } from './dto/list-lent-records.dto';
import { MoveDayDto, MoveDayPreviewQueryDto } from './dto/move-day.dto';
import { RaiseLentRecordDto } from './dto/raise-lent-record.dto';
import { ReportSoldDto, ReportSoldQueryDto } from './dto/report-sold.dto';
import type {
  ReportedSaleEnvelope,
  ReportSoldPlanEnvelope,
} from './dto/report-sold-response.dto';
import { TakeBackDto, UndoTakeBackDto } from './dto/take-back.dto';
import { UpdateLentRecordDto } from './dto/update-lent-record.dto';
import { HandOverService } from './hand-over.service';
import { lentRecordColumns, lentRecordLines } from './lent-record-exports';
import { LentRecordListService } from './lent-record-list.service';
import { LentRecordsService } from './lent-records.service';
import { MoveDayService } from './move-day.service';
import { type ReportSoldDone, ReportSoldService } from './report-sold.service';
import { TakeBackService } from './take-back.service';

/**
 * Lent records (ADR-099): raised, read, changed and cancelled while to
 * hand over; handed over, taken back, closed, and each undone. No
 * permission of their own (A3): seeing one is stock.view; closing what
 * will not come back, and its undo, stock.adjust, the right that corrects
 * a count; every other route stock.move, whoever moves stock.
 *
 * Cancel is a POST to an action, as a supplier return's is: an event, not
 * a status someone edits.
 */
@Controller({ path: 'lent-records', version: '1' })
export class LentRecordsController {
  private readonly logger = new Logger(LentRecordsController.name);

  constructor(
    private readonly records: LentRecordsService,
    private readonly list: LentRecordListService,
    private readonly dayMoves: MoveDayService,
    private readonly handOvers: HandOverService,
    private readonly takeBacks: TakeBackService,
    private readonly closes: CloseService,
    private readonly reports: ReportSoldService,
    private readonly permissions: PermissionsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Lent and borrowed, Lent, or On consignment by its kind (R6, R8;
   * amended, R9): a page, the longest late first or by the day sent,
   * with the quick filters' counts beside the first, and for a reader
   * with costs.view the value lent of every record kept (R14, E9). Its
   * query in the address, so a filtered list is a link and Back restores
   * it.
   */
  @Get()
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  async listRecords(
    @Query() query: ListLentRecordsDto,
    @CurrentUser() user: RequestContext,
  ): Promise<LentRecordPage> {
    const held = await this.permissions.heldBy(user.membershipId);
    return this.list.list(query, held.has(PERMISSIONS.COSTS_VIEW));
  }

  /**
   * How many open records each tab of Lent and borrowed holds, in one
   * read (ADR-099, amended, R9; #873's 17).
   */
  @Get('tab-counts')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  tabCounts(): Promise<LentRecordTabCounts> {
    return this.list.tabCounts();
  }

  /**
   * What is on hand of each item at places of our own, read once for
   * Lend's item list (ADR-099, S33a). Under stock.move, as Lend's raise.
   */
  @Get('items-on-hand')
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  itemsOnHand(): Promise<LentItemsOnHand> {
    return this.records.itemsOnHand();
  }

  /**
   * Every record the filters keep, as CSV (ADR-057): the list's own
   * query, every page, a line for each unit a record lends in; On
   * consignment's with its own columns and file name (ADR-099, amended).
   */
  @Get('export')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  @Audited({
    action: AUDIT_ACTIONS.LIST_EXPORTED,
    resourceType: 'lent_records',
  })
  async exportRecords(
    @Query() query: ListLentRecordsDto,
    @Res({ passthrough: true }) res: Response,
    @AcceptLanguage() acceptLanguage?: string,
  ) {
    const rows = await everyRow(async (before, limit) => {
      const page = await this.list.list({ ...query, cursor: before, limit });
      return { entries: page.entries, nextCursor: page.nextCursor };
    });
    recordContext({
      list: 'lent_records',
      filters: exportFilters({ ...query, cursor: undefined }),
      rows: rows.length,
    });
    return csvFile(
      res,
      query.kind === 'consignment' ? 'consignment-records' : 'lent-records',
      lentRecordColumns(query.kind),
      lentRecordLines(rows),
      localeOf(acceptLanguage),
    );
  }

  /** The record; the value lent for a reader with costs.view (R14, E9). */
  @Get(':id')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<LentRecordEnvelope> {
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      lentRecord: await this.records.findById(
        id,
        localeOf(acceptLanguage),
        held.has(PERMISSIONS.COSTS_VIEW),
      ),
    };
  }

  /** Raised, to hand over: nothing moves (R2). The read's own detail. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_CREATED,
    resourceType: 'lent_record',
    resourceId: (response: { lentRecord: { id: string } }) =>
      response.lentRecord.id,
    // Not the note, the contact or our own people's words: free text stays
    // on the record (ADR-018).
    fields: [
      'partnerId',
      'purpose',
      'expectedBack',
      'theirReference',
      'lines',
      'askedLocationId',
    ],
  })
  async raise(
    @Body() dto: RaiseLentRecordDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<LentRecordEnvelope> {
    const { id } = await this.records.raise(dto, user.userId);
    return this.get(id, user, acceptLanguage);
  }

  /**
   * Raise and hand over now's proposal (Q4b): Hand over's, for the lines
   * the Lend dialog holds, before the record exists. A read, by POST for
   * its lines, as Ship's preview is; nothing is written.
   */
  @Post('hand-over-now/preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  async handOverNowPlan(
    @Body() dto: HandOverNowPlanDto,
    @CurrentUser() user: RequestContext,
  ): Promise<LentRecordHandOverEnvelope> {
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      handOver: await this.handOvers.planNow(
        dto,
        held.has(PERMISSIONS.LOCATIONS_VIEW),
        held.has(PERMISSIONS.ORDERS_VIEW),
      ),
    };
  }

  /**
   * Take from's places for Raise and hand over now (S27a): Take from's
   * read for the lines the Lend dialog holds, before the record exists. A
   * read, by POST for its lines, as the preview is; nothing is written.
   * Each place's name for a reader with locations.view (96a).
   */
  @Post('hand-over-now/places')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  async handOverNowPlaces(
    @Body() dto: HandOverNowPlacesDto,
    @CurrentUser() user: RequestContext,
  ): Promise<HandOverPlaces> {
    const held = await this.permissions.heldBy(user.membershipId);
    return this.handOvers.placesNow(dto, held.has(PERMISSIONS.LOCATIONS_VIEW));
  }

  /**
   * Raise and hand over now (ADR-099, Q4b): raised and handed over in one
   * save, each with its own refusals, nothing kept where either refuses.
   * The read's own detail, as a raise answers.
   */
  @Post('hand-over-now')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_RAISED_AND_HANDED_OVER,
    resourceType: 'lent_record',
    resourceId: (response: { lentRecord: { id: string } }) =>
      response.lentRecord.id,
    // As a raise's and a hand-over's: not the note, the contact or our own
    // people's words (ADR-018); Received by as Hand over keeps it.
    fields: [
      'partnerId',
      'purpose',
      'expectedBack',
      'theirReference',
      'lines',
      'askedLocationId',
      'receivedBy',
    ],
  })
  async raiseAndHandOver(
    @Body() dto: HandOverNowDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<LentRecordEnvelope> {
    const held = await this.permissions.heldBy(user.membershipId);
    const { id } = await this.handOvers.raiseAndHandOver(
      dto,
      user.userId,
      held.has(PERMISSIONS.ORDERS_VIEW),
    );
    return this.get(id, user, acceptLanguage);
  }

  /** Its holder, why, day, contact, reference, note or lines (R2). */
  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_UPDATED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
    // The lines are the service's to record, as a person sees them before
    // and after, never the body's with its ids (C1).
    fields: [
      'partnerId',
      'purpose',
      'expectedBack',
      'theirReference',
      'askedLocationId',
    ],
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLentRecordDto,
  ): Promise<void> {
    await this.records.update(id, dto);
  }

  /**
   * Hand over's proposal (R3): each line's lots and shelves from the place
   * chosen, a shelf's name for a reader with locations.view (ADR-093, 96a).
   */
  @Get(':id/hand-over')
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  async handOverPlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: HandOverPlanQueryDto,
    @CurrentUser() user: RequestContext,
  ): Promise<LentRecordHandOverEnvelope> {
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      handOver: await this.handOvers.plan(
        id,
        query.fromLocationId,
        held.has(PERMISSIONS.LOCATIONS_VIEW),
        held.has(PERMISSIONS.ORDERS_VIEW),
      ),
    };
  }

  /**
   * Take from's places (ADR-099, S27a), as Ship from lists them: each
   * place of our own that holds some of the record, with what Hand over
   * would take there of each line, the one that hands over the most first.
   * Under stock.move, as Hand over; each place's name for a reader with
   * locations.view (96a).
   */
  @Get(':id/hand-over/places')
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  async handOverPlaces(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<HandOverPlaces> {
    const held = await this.permissions.heldBy(user.membershipId);
    return this.handOvers.places(id, held.has(PERMISSIONS.LOCATIONS_VIEW));
  }

  /**
   * Hand over (R3): each lot to the holder's place, once and whole; the
   * page reads the record again. Received by is the name signed on the
   * paper, kept in the payload as Picked by is (ADR-097, R16).
   */
  @Post(':id/hand-over')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_HANDED_OVER,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
    fields: ['receivedBy'],
  })
  async handOver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HandOverDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    const held = await this.permissions.heldBy(user.membershipId);
    await this.handOvers.handOver(
      id,
      dto,
      user.userId,
      held.has(PERMISSIONS.ORDERS_VIEW),
    );
  }

  /** Received by corrected, once handed over (E4). */
  @Patch(':id/hand-over')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_HAND_OVER_UPDATED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
    fields: ['receivedBy'],
  })
  async updateHandOver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HandOverDetailsDto,
  ): Promise<void> {
    await this.handOvers.updateDetails(id, dto);
  }

  /**
   * Undo hand-over (R3, E11): each lot back on the shelf it left, the
   * record to hand over again. Why stays on the record, out of the payload
   * (ADR-018).
   */
  @Post(':id/undo-hand-over')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_HAND_OVER_UNDONE,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async undoHandOver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoHandOverDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.handOvers.undo(id, dto, user.userId);
  }

  /**
   * Take back (R4): each pile from the holder's place to its shelf, Good
   * or Damaged; the record closes itself at none still with them, and the
   * page reads it again. What is wrong stays on the record and the
   * movement, out of the payload (ADR-018).
   */
  @Post(':id/take-back')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_TAKEN_BACK,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async takeBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TakeBackDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.takeBacks.takeBack(id, dto, user.userId);
  }

  /**
   * Undo the last take-back (R4, E11): its goods to the holder's place
   * again. Why stays on the take-back, out of the payload (ADR-018).
   */
  @Post(':id/undo-take-back')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_TAKE_BACK_UNDONE,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async undoTakeBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoTakeBackDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.takeBacks.undo(id, dto, user.userId);
  }

  /**
   * Close what will not come back (R5): each pile out of the holder's
   * place at its cost, lost or damaged, or handed out; the record closes
   * itself at none still with them, and the page reads it again. What
   * happened stays on the record and the movement, out of the payload
   * (ADR-018).
   */
  @Post(':id/close')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_GOODS_CLOSED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.closes.close(id, dto, user.userId);
  }

  /**
   * Undo a close (R5; S13a): what it took back at the holder's place, at
   * the value that left. Why stays on the close, out of the payload
   * (ADR-018).
   */
  @Post(':id/undo-close')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_CLOSE_UNDONE,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async undoClose(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoCloseDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.closes.undo(id, dto, user.userId);
  }

  /**
   * Report sold's read (ADR-099, amended, R4, CE10): each line with what
   * is still with the store, its lots there and its price proposed, and
   * whether the report number asked of was recorded before for the store,
   * and who may make the draft invoice where the reader may not (CE11).
   * Nothing is written. A sale is made, so whoever may make and ship one.
   */
  @Get(':id/report-sold')
  @RequirePermissions(
    PERMISSIONS.STOCK_MOVE,
    PERMISSIONS.ORDERS_CREATE,
    PERMISSIONS.ORDERS_SHIP,
  )
  async reportSoldPlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReportSoldQueryDto,
    @CurrentUser() user: RequestContext,
  ): Promise<ReportSoldPlanEnvelope> {
    return {
      reportSold: await this.reports.plan(
        id,
        query.reportNumber,
        user.membershipId,
      ),
    };
  }

  /**
   * Report sold (R4, A2): a confirmed sale to the store at the prices
   * given, its shipment out of the store's place, its draft invoice for
   * a member who may create invoices (CE11), and the record's figures;
   * the record closes itself at none still with the store. What it made,
   * for the message; the page reads the record again. The store's report
   * number is in the payload, as an order's reference is (CS37b).
   */
  @Post(':id/report-sold')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(
    PERMISSIONS.STOCK_MOVE,
    PERMISSIONS.ORDERS_CREATE,
    PERMISSIONS.ORDERS_SHIP,
  )
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_SOLD_REPORTED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
    fields: ['soldThrough', 'reportNumber'],
  })
  async reportSold(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportSoldDto,
    @CurrentUser() user: RequestContext,
  ): Promise<ReportedSaleEnvelope> {
    const done = await this.reports.report(
      id,
      dto,
      user.userId,
      user.membershipId,
    );
    await this.saleRows(user, id, done);
    return { reportedSale: done.reportedSale };
  }

  /**
   * The sale's own rows, as a sale made by hand has them (CS9a): Order
   * created, its confirmation as Order updated, and Shipped, each as its
   * route writes it and naming the record; then the draft's Invoice
   * created, as POST /invoices writes it (CE11). The decorator writes the
   * record's row alone. Each carries the request's actor, IP and user
   * agent (ADR-012), and all are written once the save has committed, so a
   * refused report writes none. As the interceptor does, a failed write is
   * logged rather than reported as a failed report, which has happened.
   */
  private async saleRows(
    user: RequestContext,
    lentRecordId: string,
    done: ReportSoldDone,
  ): Promise<void> {
    const { orderId, shipmentId, invoiceId } = done.reportedSale;
    const rows: AuditEntry[] = [
      {
        actorId: user.userId,
        action: AUDIT_ACTIONS.ORDER_CREATED,
        resourceType: 'order',
        resourceId: orderId,
        payload: { lentRecordId },
      },
      {
        actorId: user.userId,
        action: AUDIT_ACTIONS.ORDER_UPDATED,
        resourceType: 'order',
        resourceId: orderId,
        payload: { status: 'confirmed', lentRecordId },
      },
      {
        actorId: user.userId,
        action: AUDIT_ACTIONS.ORDER_SHIPPED,
        resourceType: 'order',
        resourceId: orderId,
        payload: { ...done.shipped, lentRecordId },
      },
      ...(invoiceId
        ? [
            {
              actorId: user.userId,
              action: AUDIT_ACTIONS.INVOICE_CREATED,
              resourceType: 'invoice',
              resourceId: invoiceId,
              payload: { shipmentId },
            },
          ]
        : []),
    ];
    try {
      for (const row of rows) {
        await this.audit.record({
          ...row,
          ip: user.ip,
          userAgent: user.userAgent,
        });
      }
    } catch (error) {
      this.logger.error(`Audit write failed: ${String(error)}`);
      reportFault(error, { failed: 'an audit write' });
    }
  }

  /**
   * Move the day…'s preview (R6, S12a): each lot still with the holder
   * that would expire before the new day. Nothing is written.
   */
  @Get(':id/move-day')
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  async moveDayPreview(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: MoveDayPreviewQueryDto,
  ): Promise<LentRecordMoveDayEnvelope> {
    return {
      moveDay: await this.dayMoves.preview(id, query.expectedBack),
    };
  }

  /**
   * Move the day… (R6, E8): the new day, kept in History with why, which
   * stays out of the payload (ADR-018). 204: the page reads the record
   * again, whose lots say what the preview warned of (ADR-068; review 58).
   */
  @Post(':id/move-day')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_DAY_MOVED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
    fields: ['expectedBack'],
  })
  async moveDay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveDayDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.dayMoves.move(id, dto, user.userId);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_CANCELLED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.records.cancel(id, user.userId);
  }
}
