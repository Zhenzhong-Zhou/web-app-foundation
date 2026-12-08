import type { PartnerKind } from '../../modules/partners/partner-kinds';
import type { Volume } from './scale';

/**
 * One customer in this many, and one supplier in this many, is ticked as
 * what it is (ADR-026, amended for #818, R13): about a third of each side,
 * as an organization that has begun to tick them has. The rest are left
 * unticked and count from their orders, which is most partners in a first
 * year; the draws of the year decide which orders name whom.
 */
export const MARKED_EVERY = 3;

/**
 * One partner in this many, of the directory, is made with no mark and
 * named by no order, so Partners and the pickers have some that count as
 * neither a customer nor a supplier, as a directory with prospects and
 * dormant accounts has.
 */
export const QUIET_EVERY = 20;

/**
 * The marks the partner at a position is made with, by position and never
 * from the random source, so the rest of the year is the year it was and
 * the budgets compare: every `MARKED_EVERY`th of its side ticked, the
 * others left as made.
 */
export function marksFor(
  side: PartnerKind,
  position: number,
): { isCustomer?: true; isSupplier?: true } {
  if (position % MARKED_EVERY !== 0) return {};
  return side === 'customer' ? { isCustomer: true } : { isSupplier: true };
}

/**
 * How many partners are made that no mark and no order names: one for every
 * `QUIET_EVERY` of the suppliers and customers together. They join neither
 * list the year's orders draw from, so nothing in the year names them.
 */
export function quietPartners(
  volume: Pick<Volume, 'suppliers' | 'customers'>,
): number {
  return Math.floor((volume.suppliers + volume.customers) / QUIET_EVERY);
}

/**
 * One production run in this many names a contract manufacturer, as a
 * works that has some made for it does, so the run's part of what a
 * partner counts as (ADR-026, amended for #818, R5) reads real rows.
 */
export const CONTRACTED_EVERY = 10;

/**
 * Who the run at a position is made by, by position and never from the
 * random source, so the rest of the year is the year it was: every
 * `CONTRACTED_EVERY`th run names one of the partners seeded as suppliers,
 * each in turn, and the others name none. Positions count the runs made,
 * from 1.
 */
export function contractManufacturerFor(
  position: number,
  suppliers: readonly string[],
): string | undefined {
  if (position % CONTRACTED_EVERY !== 0 || suppliers.length === 0) {
    return undefined;
  }

  return suppliers[(position / CONTRACTED_EVERY - 1) % suppliers.length];
}
