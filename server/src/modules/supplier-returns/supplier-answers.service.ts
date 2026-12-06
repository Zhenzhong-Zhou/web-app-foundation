import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { recordContext } from '../../core/audit/audit-context';
import {
  supplierReturnCredits,
  supplierReturnLines,
  supplierReturns,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import type { RecordSupplierAnswerDto } from './dto/answer.dto';
import { lockReturn, statusPhrase } from './lock-open';

const uuid = (id: string) => sql`${id}::uuid`;

/**
 * The supplier's answer (ADR-098, R5, 13a): a record, not payables (N1).
 * Each line says Credit, Replace or Nothing; for the lines that say Credit,
 * how the credit came, one row a currency, with their reference, its date,
 * its amount before tax and why it differs. Recorded on a return that is
 * sent, it closes the return; removed, the return waits again, and only
 * then may its ship back be undone (R4).
 */
@Injectable()
export class SupplierAnswersService {
  private readonly logger = new Logger(SupplierAnswersService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * Records the answer, every line's at once, and closes the return.
   *
   * Refused before any write, in order: a return not sent (409), saying
   * what to do; a line missing, named twice or not this return's (400); a
   * currency given twice; how the credit came where no line says Credit;
   * and none for a currency a line saying Credit is priced in, or none at
   * all where a line says Credit (400). An amount that differs from what
   * was expected is taken, with its note saying why if given.
   */
  async record(
    supplierReturnId: string,
    input: RecordSupplierAnswerDto,
    actorId: string,
  ): Promise<void> {
    const recorded = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockReturn(tx, organizationId, supplierReturnId);
        if (row.status !== 'sent') {
          throw new ConflictException(
            t(
              {
                id: 'supplierReturns.answer.notSent',
                defaultMessage:
                  '{number} is {status, select, open {open and not shipped back yet, so the supplier has nothing to answer. Ship it back first.} closed {closed with its answer recorded. Remove the answer first, then record it again.} other {cancelled, so it takes no answer.}}',
              },
              { number: row.number, status: row.status },
            ),
          );
        }

        const lines = await tx
          .select({
            id: supplierReturnLines.id,
            sku: supplierReturnLines.sku,
            currency: supplierReturnLines.currency,
          })
          .from(supplierReturnLines)
          .where(
            and(
              eq(supplierReturnLines.organizationId, organizationId),
              eq(supplierReturnLines.supplierReturnId, row.id),
            ),
          )
          .orderBy(supplierReturnLines.id);

        const answers = new Map(
          input.lines.map((line) => [line.lineId, line.answer]),
        );
        if (
          answers.size !== input.lines.length ||
          answers.size !== lines.length ||
          lines.some((line) => !answers.has(line.id))
        ) {
          throw new BadRequestException(
            t(
              {
                id: 'supplierReturns.answer.everyLine',
                defaultMessage:
                  'Give each line of {number} one answer: Credit, Replace or Nothing.',
              },
              { number: row.number },
            ),
          );
        }

        const credits = input.credits ?? [];
        const given = new Set<string>();
        for (const credit of credits) {
          if (given.has(credit.currency)) {
            throw new BadRequestException(
              t(
                {
                  id: 'supplierReturns.answer.currencyTwice',
                  defaultMessage:
                    'The credit in {currency} is given twice. Record one for each currency.',
                },
                { currency: credit.currency },
              ),
            );
          }
          given.add(credit.currency);
        }

        const credited = lines.filter(
          (line) => answers.get(line.id) === 'credit',
        );
        if (credited.length === 0 && credits.length > 0) {
          throw new BadRequestException(
            t({
              id: 'supplierReturns.answer.noCreditLine',
              defaultMessage:
                'No line says Credit, so there is no credit to record. Leave it out, or answer Credit on the line it pays for.',
            }),
          );
        }
        const missing = credited.find(
          (line) =>
            credits.length === 0 ||
            (line.currency !== null && !given.has(line.currency)),
        );
        if (missing) {
          throw new BadRequestException(
            t(
              {
                id: 'supplierReturns.answer.creditMissing',
                defaultMessage:
                  '{currency, select, none {{sku} says Credit. Say how the credit came.} other {{sku} says Credit in {currency}. Say how the {currency} credit came.}}',
              },
              {
                sku: missing.sku,
                currency:
                  credits.length === 0 ? 'none' : (missing.currency ?? 'none'),
              },
            ),
          );
        }

        // A credit in a currency no Credit line is in pays for nothing on
        // the return: it would show with nothing expected and no
        // difference. A Credit line with no price may be paid in any.
        const asked = new Set(credited.map((line) => line.currency));
        const stray = asked.has(null)
          ? undefined
          : credits.find((credit) => !asked.has(credit.currency));
        if (stray) {
          throw new BadRequestException(
            t(
              {
                id: 'supplierReturns.answer.creditNotAsked',
                defaultMessage:
                  'No line that says Credit is in {currency}. Leave the {currency} credit out, or record it in the currency of the line it pays for.',
              },
              { currency: stray.currency },
            ),
          );
        }

        const org = uuid(organizationId);
        await tx.execute(sql`
          update supplier_return_lines srl
          set answer = a.answer
          from (values ${sql.join(
            input.lines.map(
              (line) => sql`(${uuid(line.lineId)}, ${line.answer}::text)`,
            ),
            sql`, `,
          )}) as a(id, answer)
          where srl.organization_id = ${org}
            and srl.supplier_return_id = ${uuid(row.id)}
            and srl.id = a.id
        `);

        if (credits.length) {
          await tx.insert(supplierReturnCredits).values(
            credits.map((credit) => ({
              organizationId,
              supplierReturnId: row.id,
              currency: credit.currency,
              kind: credit.kind,
              reference: credit.reference || null,
              creditDate: credit.creditDate,
              amount: credit.amount,
              note: credit.note || null,
            })),
          );
        }

        await tx
          .update(supplierReturns)
          .set({ status: 'closed', closedAt: new Date(), closedBy: actorId })
          .where(
            and(
              eq(supplierReturns.organizationId, organizationId),
              eq(supplierReturns.id, row.id),
            ),
          );

        return {
          row,
          answers: lines.map((line) => ({
            sku: line.sku,
            answer: answers.get(line.id)!,
          })),
        };
      },
    );

    // What was answered, each line by its code, and how each credit came;
    // their reference is a number they gave, and why one differs is free
    // text, kept on the return and never in the payload (ADR-018).
    recordContext({
      answers: recorded.answers,
      credits: (input.credits ?? []).map((credit) => ({
        currency: credit.currency,
        creditKind: credit.kind,
        reference: credit.reference || null,
        creditDate: credit.creditDate,
        amount: credit.amount,
      })),
    });
    this.logger.log(`Supplier return ${recorded.row.number} answered`);
  }

  /**
   * Removes an answer recorded wrongly (R5): every line's, and how the
   * credit came; the return waits for its supplier again, and its ship
   * back may be undone. A return closed at Ship back, every line wanting
   * Nothing, has its answer removed the same way. Refused unless closed.
   */
  async remove(supplierReturnId: string): Promise<void> {
    const removed = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockReturn(tx, organizationId, supplierReturnId);
        if (row.status !== 'closed') {
          throw new ConflictException(
            t(
              {
                id: 'supplierReturns.answer.notClosed',
                defaultMessage:
                  '{number} is {status}, so it has no answer to remove.',
              },
              { number: row.number, status: statusPhrase(row.status) },
            ),
          );
        }

        await tx
          .update(supplierReturnLines)
          .set({ answer: null })
          .where(
            and(
              eq(supplierReturnLines.organizationId, organizationId),
              eq(supplierReturnLines.supplierReturnId, row.id),
            ),
          );
        await tx
          .delete(supplierReturnCredits)
          .where(
            and(
              eq(supplierReturnCredits.organizationId, organizationId),
              eq(supplierReturnCredits.supplierReturnId, row.id),
            ),
          );
        await tx
          .update(supplierReturns)
          .set({ status: 'sent', closedAt: null, closedBy: null })
          .where(
            and(
              eq(supplierReturns.organizationId, organizationId),
              eq(supplierReturns.id, row.id),
            ),
          );
        return row;
      },
    );
    this.logger.log(`Supplier return ${removed.number} answer removed`);
  }
}
