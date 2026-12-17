import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { reportFault } from '../../common/faults/tracker';
import { todayIn } from '../../common/today';
import { TOLD } from '../../core/authorization/permissions';
import { NOTIFICATION_TYPES } from '../../core/notifications/notification-types';
import {
  type Emission,
  NotificationsService,
} from '../../core/notifications/notifications.service';
import type { Database } from '../../database/database.module';
import { UNSAFE_GLOBAL_DB } from '../../database/database.tokens';
import type { LentRecordKind } from '../../database/schema';
import { t } from '../../i18n/translate';
import { lateBorrowed, lateLent } from './due-back';
import { ofKind } from './loans-only';

/**
 * The numbers a notice about several records names before "and 3 more";
 * all of them when one more would be all, as low stock's does.
 */
const NAMED = 2;

/** A record claimed as turned late, as the claim returns it. */
type Claimed = {
  id: string;
  number: string;
  /** Who holds it, or whose it is: a partner's name, or our own people's words. */
  who: string;
};

/** Lent records, or borrowed ones: what is told, and where it opens. */
type Kind = 'lent' | 'borrowed';

/**
 * A record turned late, in the bell (ADR-099, R14; amended, R15), by
 * ADR-085's timer, over every organization: no request and so no tenant,
 * hence the global database, as low stock's notices have it. Each record
 * that turned late is claimed on its row before anyone is told, so two
 * instances or two runs never tell it twice, and its claim cleared once it
 * is not late, so a day moved and passed again is told again; a claim
 * whose telling fails is not retried (ADR-036). Late is the list's own
 * Late (lateLent, lateBorrowed), by each organization's today (ADR-072):
 * a consignment record's day is its next report's.
 */
@Injectable()
export class LateNoticesService {
  private readonly logger = new Logger(LateNoticesService.name);

  constructor(
    @Inject(UNSAFE_GLOBAL_DB) private readonly db: Database,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Tells what turned late since the last check; returns how many records
   * were told about. Each organization on its own: one that fails is
   * logged and reported without holding up the rest.
   */
  async check(now: Date = new Date()): Promise<number> {
    const { rows: holding } = await this.db.execute<{
      id: string;
      time_zone: string;
    }>(sql`
      select o.id, o.time_zone
      from organizations o
      where exists (
          select 1 from lent_records r where r.organization_id = o.id
        )
        or exists (
          select 1 from borrowed_records b where b.organization_id = o.id
        )
    `);

    let told = 0;
    for (const organization of holding) {
      try {
        const today = todayIn(organization.time_zone, now);
        const lent = await this.claimLent(organization.id, today, 'loan');
        const consigned = await this.claimLent(
          organization.id,
          today,
          'consignment',
        );
        const borrowed = await this.claimBorrowed(organization.id, today);
        const count = lent.length + consigned.length + borrowed.length;
        if (count === 0) continue;

        await this.tell(organization.id, lent, borrowed, consigned);
        told += count;
      } catch (error) {
        this.logger.error(
          `Could not tell organization ${organization.id} of its late records`,
          error instanceof Error ? error.stack : String(error),
        );
        reportFault(error, {
          failed: "an organization's late lent and borrowed check",
        });
      }
    }

    if (told > 0) this.logger.log(`Late records: ${told} told`);
    return told;
  }

  /**
   * In one statement, for one kind: claims each record of it late and not
   * yet told, and clears the claim of each no longer late, its day moved,
   * taken back, closed, sold or its hand-over undone. A loan's by
   * LOANS_ONLY, so a consignment record is never told as late back (CS2a);
   * a consignment record's apart, past its next report's day (R15). The
   * longest late first.
   */
  private async claimLent(
    organizationId: string,
    today: string,
    kind: LentRecordKind,
  ): Promise<Claimed[]> {
    const org = sql`${organizationId}::uuid`;
    const { rows } = await this.db.execute<Claimed>(sql`
      with cleared as (
        update lent_records r
        set late_notified_at = null
        where r.organization_id = ${org}
          and r.late_notified_at is not null
          and ${ofKind(kind)}
          and not ${lateLent(today)}
      ),
      claimed as (
        update lent_records r
        set late_notified_at = now()
        where r.organization_id = ${org}
          and r.late_notified_at is null
          and ${ofKind(kind)}
          and ${lateLent(today)}
        returning r.id, r.number, r.partner_id, r.who_and_where,
          r.expected_back
      )
      select c.id, c.number, coalesce(p.name, c.who_and_where, '') as who
      from claimed c
      left join partners p
        on p.id = c.partner_id and p.organization_id = ${org}
      order by c.expected_back, c.number
    `);
    return rows;
  }

  /** The same for borrowed records late to give back (R7, as R6). */
  private async claimBorrowed(
    organizationId: string,
    today: string,
  ): Promise<Claimed[]> {
    const org = sql`${organizationId}::uuid`;
    const { rows } = await this.db.execute<Claimed>(sql`
      with cleared as (
        update borrowed_records b
        set late_notified_at = null
        where b.organization_id = ${org}
          and b.late_notified_at is not null
          and not ${lateBorrowed(today)}
      ),
      claimed as (
        update borrowed_records b
        set late_notified_at = now()
        where b.organization_id = ${org}
          and b.late_notified_at is null
          and ${lateBorrowed(today)}
        returning b.id, b.number, b.partner_id, b.give_back_by
      )
      select c.id, c.number, coalesce(p.name, '') as who
      from claimed c
      left join partners p
        on p.id = c.partner_id and p.organization_id = ${org}
      order by c.give_back_by, c.number
    `);
    return rows;
  }

  /**
   * To whoever may take back, give back or move the day (TOLD.late),
   * each person: one notice for each kind of loan or borrowed
   * record that turned late, one record by its number and who, opening
   * it, several by how many and their numbers, opening the tab with Late
   * chosen; and one notice for each consignment record past its day,
   * opening it (R15), written least late first, so the bell, newest
   * first, reads the longest late at the top.
   */
  private async tell(
    organizationId: string,
    lent: Claimed[],
    borrowed: Claimed[],
    consigned: Claimed[],
  ): Promise<void> {
    const people = await this.notifications.recipientsWith(
      organizationId,
      TOLD.late,
    );
    if (people.length === 0) return;

    const notices = [
      ...(lent.length > 0 ? [noticeOf('lent', lent)] : []),
      ...(borrowed.length > 0 ? [noticeOf('borrowed', borrowed)] : []),
      ...consigned.toReversed().map(consignmentNoticeOf),
    ];
    await this.notifications.emit(
      people.flatMap((userId) =>
        notices.map((notice) => ({ userId, organizationId, ...notice })),
      ),
    );
  }
}

/**
 * A consignment record past its next report's day (ADR-099, amended,
 * R15): always about one record, held by a store, a partner.
 */
function consignmentNoticeOf(
  record: Claimed,
): Omit<Emission, 'userId' | 'organizationId'> {
  return {
    type: NOTIFICATION_TYPES.CONSIGNMENT_RECORD_LATE,
    title: t(
      {
        id: 'notifications.consignmentLate.title',
        defaultMessage: '{number} is past its report day',
      },
      { number: record.number },
    ),
    body: t(
      {
        id: 'notifications.consignmentLate.body',
        defaultMessage: '{who}. Report what the store sold, or move the day.',
      },
      { who: record.who },
    ),
    resourceType: 'lent_record',
    resourceId: record.id,
  };
}

/** A kind's notice: about one record, or about several. */
function noticeOf(
  kind: Kind,
  records: Claimed[],
): Omit<Emission, 'userId' | 'organizationId'> {
  const type =
    kind === 'lent'
      ? NOTIFICATION_TYPES.LENT_RECORD_LATE
      : NOTIFICATION_TYPES.BORROWED_RECORD_LATE;

  if (records.length === 1) {
    const [record] = records;
    return {
      type,
      title: t(
        {
          id: 'notifications.loanLate.one',
          defaultMessage:
            '{kind, select, borrowed {{number} is late to give back} other {{number} is late back}}',
        },
        { kind, number: record.number },
      ),
      body: t(
        {
          id: 'notifications.loanLate.oneBody',
          defaultMessage:
            '{kind, select, borrowed {{who}. Give it back, or move the day.} other {{who}. Take it back, or move the day.}}',
        },
        { kind, who: record.who },
      ),
      resourceType: kind === 'lent' ? 'lent_record' : 'borrowed_record',
      resourceId: record.id,
    };
  }

  const shown = records.length <= NAMED + 1 ? records : records.slice(0, NAMED);
  const more = records.length - shown.length;
  return {
    type,
    title: t(
      {
        id: 'notifications.loanLate.several',
        defaultMessage:
          '{kind, select, borrowed {{count, plural, one {# borrowed record is late to give back} other {# borrowed records are late to give back}}} other {{count, plural, one {# lent record is late back} other {# lent records are late back}}}}',
      },
      { kind, count: records.length },
    ),
    body: t(
      {
        id: 'notifications.loanLate.severalBody',
        defaultMessage: '{records}. See them under Late in Lent and borrowed.',
      },
      {
        records: [
          ...shown.map((record) => record.number),
          ...(more > 0
            ? [
                t(
                  {
                    id: 'notifications.stockLow.more',
                    defaultMessage: '{count} more',
                  },
                  { count: more },
                ),
              ]
            : []),
        ],
      },
    ),
    // The tab, which the bell opens with Late chosen: no row of its own.
    resourceType: kind === 'lent' ? 'lent_records' : 'borrowed_records',
  };
}
