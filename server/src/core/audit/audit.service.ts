import { Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, gte, lt, or, SQL, sql } from 'drizzle-orm';

import { reportFault } from '../../common/faults/tracker';
import { pageOf } from '../../common/keyset';
import type { Locale } from '../../common/locales';
import { auditLog, orders, users } from '../../database/schema';
import { getTenantContext } from '../../database/tenant-context';
import { TenantDb } from '../../database/tenant-db.service';
import { timeZoneOf } from '../organizations/time-zone';
import type { AuditAction } from './audit-actions';
import type { FieldValues } from './audit-context';
import {
  type Namer,
  namer,
  nameReferences,
  namerOnce,
} from './audit-references';
import { actionNameOf, wordEntry } from './audit-words';
import type { AuditActionName, AuditDetail } from './dto/audit-response.dto';
import type { ListAuditDto } from './dto/list-audit.dto';

export interface AuditEntry {
  actorId: string;
  action: AuditAction;
  resourceType?: string;
  resourceId?: string;
  /** Declared keys only (ADR-076), so an undeclared one fails to compile. */
  payload?: FieldValues;
  ip?: string;
  userAgent?: string;
}

export interface AuditRecord {
  id: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  /** What it was called at the time (ADR-038). Null on older rows. */
  resourceLabel: string | null;
  payload: Record<string, unknown> | null;
  actorId: string | null;
  /** Joined so the client is not left resolving UUIDs it cannot look up. */
  actorEmail: string | null;
  /** The actor's name and photo, for their face (ADR-063). */
  actorName: string | null;
  actorPhotoFileId: string | null;
  ip: string | null;
  userAgent: string | null;
  createdAt: Date;
  /** The entry in words, in the reader's language (ADR-076). */
  actionName: string;
  resourceTypeName: string | null;
  details: AuditDetail[];
}

export interface AuditPage {
  entries: AuditRecord[];
  /** Pass as `before` for the next page. Null when the log is exhausted. */
  nextCursor: string | null;
}

const DEFAULT_LIMIT = 50;

/** An entry as its row is written, each name as it is now (ADR-038). */
async function rowOf(entry: AuditEntry, names: Namer) {
  return {
    actorId: entry.actorId,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    resourceLabel: await names.label(entry.resourceType, entry.resourceId),
    // Each reference with the name it has now (ADR-076).
    payload: await nameReferences(names, entry.payload),
    ip: entry.ip,
    userAgent: entry.userAgent,
  };
}

/**
 * Writes audit rows through TenantDb, so organization_id is stamped from
 * tenant context rather than passed in — an audit row attributed to the wrong
 * organization is worse than no row.
 *
 * ADR-012 requires ip and user_agent to be captured **at event time**: the
 * user row is anonymised on deletion and stops identifying anyone, so what the
 * audit row holds is all that survives.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.tenantDb.insert(
      auditLog,
      await rowOf(entry, namer(this.tenantDb)),
    );
  }

  /**
   * Several rows of one request, in order, in one statement, each name
   * read once however many rows name it: Report sold's sale and a void's
   * cancel (review 25). Their order is their ids', uuidv7 rising in one
   * statement, as the log and History read it.
   */
  async recordAll(entries: AuditEntry[]): Promise<void> {
    if (!entries.length) return;
    const names = namerOnce(this.tenantDb);
    const rows: Awaited<ReturnType<typeof rowOf>>[] = [];
    for (const entry of entries) rows.push(await rowOf(entry, names));
    await this.tenantDb.insertAll(auditLog, rows);
  }

  /**
   * recordAll for the rows a controller writes once its save has
   * committed, each with the request's IP and user agent (ADR-012). As
   * the interceptor does for an @Audited route, a failed write is logged
   * and reported as a fault, never as a failed request, since the save it
   * records stands: Report sold's sale and a void's cancel (second
   * review 2-7).
   */
  async recordAllAfter(
    entries: AuditEntry[],
    context: { ip?: string; userAgent?: string },
  ): Promise<void> {
    try {
      await this.recordAll(
        entries.map((entry) => ({
          ...entry,
          ip: context.ip,
          userAgent: context.userAgent,
        })),
      );
    } catch (error) {
      this.logger.error(`Audit write failed: ${String(error)}`);
      reportFault(error, { failed: 'an audit write' });
    }
  }

  /**
   * A page of the log, each entry worded in the reader's language
   * (ADR-076), for the screens and the CSV alike.
   */
  async list(query: ListAuditDto, locale: Locale): Promise<AuditPage> {
    const limit = query.limit ?? DEFAULT_LIMIT;
    // Whether the record is a purchase, whose History holds its supplier
    // returns too: one look-up by its key, so no other record's History
    // asks the log for returns it cannot have.
    const purchase = query.resourceId
      ? (
          await this.tenantDb.select(
            orders,
            and(
              eq(orders.id, query.resourceId),
              eq(orders.direction, 'purchase'),
            ),
          )
        ).length > 0
      : false;

    const filters = [
      // The cursor. `lt` on a UUIDv7 is "created before", because the
      // timestamp is in the most significant bits (ADR-010).
      query.before ? lt(auditLog.id, query.before) : undefined,
      query.actorId ? eq(auditLog.actorId, query.actorId) : undefined,
      query.action ? eq(auditLog.action, query.action) : undefined,
      query.resourceId ? ofRecord(query.resourceId, purchase) : undefined,
      query.from ? gte(auditLog.createdAt, query.from) : undefined,
      query.until ? lt(auditLog.createdAt, query.until) : undefined,
    ].filter((f): f is SQL => f !== undefined);

    // The actor may be a tombstone (ADR-012) — anonymised, still a valid FK
    // target. innerJoin would then drop the row, which is exactly the history
    // the RESTRICT constraints exist to preserve, so this join is left.
    const rows = await this.tenantDb.selectJoinedLeft(
      auditLog,
      users,
      eq(users.id, auditLog.actorId),
      {
        id: auditLog.id,
        action: auditLog.action,
        resourceType: auditLog.resourceType,
        resourceId: auditLog.resourceId,
        resourceLabel: auditLog.resourceLabel,
        // What a field was set to, for routes that name fields (ADR-018). Small
        // — an allow-list of two or three values — so it costs little on a list.
        payload: auditLog.payload,
        actorId: auditLog.actorId,
        actorEmail: users.email,
        // Who, as a face and a name (ADR-063).
        actorName: users.name,
        actorPhotoFileId: users.photoFileId,
        ip: auditLog.ip,
        userAgent: auditLog.userAgent,
        createdAt: auditLog.createdAt,
      },
      filters.length > 0 ? and(...filters) : undefined,
      // One extra row, to know whether another page exists without a count(*).
      { orderBy: desc(auditLog.id), limit: limit + 1 },
    );

    // The driving table's columns are never actually null; LeftJoinedRow
    // cannot express that, so the narrowing happens once, here.
    type Unworded = Omit<
      AuditRecord,
      'actionName' | 'resourceTypeName' | 'details'
    >;
    // Whose days a filter on moments names (ADR-072).
    const timeZone = await this.tenantDb.transaction((tx, organizationId) =>
      timeZoneOf(tx, organizationId),
    );
    const reading = {
      locale,
      timeZone,
      readerId: getTenantContext()?.userId ?? null,
    };
    const worded = (rows as unknown as Unworded[]).map((row) => ({
      ...row,
      ...wordEntry(row, reading),
    }));
    return pageOf(worded, limit);
  }

  /**
   * The actions that have actually occurred here, for the filter.
   *
   * From the data rather than a constant, because the client cannot import the
   * server's AUDIT_ACTIONS and a duplicated list drifts. It also offers only
   * what exists, so the filter never contains an option that returns nothing.
   *
   * Through transaction rather than TenantDb.select: there is no distinct
   * helper, and adding one for a single caller is more surface than a scoped
   * query here.
   */
  async listActions(locale: Locale): Promise<AuditActionName[]> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const rows = await tx
        .selectDistinct({ action: auditLog.action })
        .from(auditLog)
        .where(eq(auditLog.organizationId, organizationId))
        .orderBy(asc(auditLog.action));

      // Named for the filter, in the reader's language (ADR-076).
      return rows.map((row) => ({
        action: row.action,
        name: actionNameOf(row.action, locale),
      }));
    });
  }
}

/**
 * A record's History (ADR-076): its own entries, and for a purchase those
 * of its supplier returns too, which ship its goods back and raise its
 * Returned (ADR-098, R8), as a sale's History holds its shipments and
 * returns, recorded against the order itself. The returns are found
 * first, as an array, so both arms read the log's resource index. Any
 * other record reads its own entries alone.
 */
function ofRecord(resourceId: string, purchase: boolean): SQL {
  if (!purchase) return eq(auditLog.resourceId, resourceId);
  const org = sql`${getTenantContext()?.organizationId ?? null}::uuid`;
  return or(
    eq(auditLog.resourceId, resourceId),
    and(
      eq(auditLog.resourceType, 'supplier_return'),
      sql`${auditLog.resourceId} = any(array(
        select sr.id from supplier_returns sr
        where sr.organization_id = ${org}
          and sr.order_id = ${resourceId}::uuid
      ))`,
    ),
  )!;
}
