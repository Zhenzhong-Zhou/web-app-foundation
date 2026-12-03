import { ConflictException } from '@nestjs/common';

import type { PickListsService } from '../../modules/orders/pick-lists.service';

/** Every second open sale has its list printed. */
export const PRINT_EVERY = 2;
/** And of those, every fifth is printed a second time. */
export const REPRINT_EVERY = 5;

/**
 * How many prints each open sale gets (ADR-097, R10), by position and
 * never from the random source, so the year before it is written as it
 * was: every `PRINT_EVERY`th sale, in the order given, one print, and
 * two for every `REPRINT_EVERY`th of those, a second print replacing the
 * first as a picker who found stock moved would make it.
 */
export function printsFor(position: number): number {
  if (position % PRINT_EVERY !== 0) return 0;
  return (position / PRINT_EVERY) % REPRINT_EVERY === 0 ? 2 : 1;
}

/**
 * The open sales at the year's end, each printed from the whole site, as
 * a person picking a warehouse's orders prints them, so each print walks
 * every shelf of the site: Ship follows the latest, and the order's page
 * and Ship from's read look it up (ADR-097, R8). Returns how many prints
 * were made and how many sales had nothing left that could be picked, a
 * refusal a real picker meets too, so it is counted and not a fault of
 * the seed.
 */
export async function writePickLists(
  pickLists: PickListsService,
  siteId: string,
  orderIds: readonly string[],
  actorId: string,
): Promise<{ printed: number; skipped: number }> {
  let printed = 0;
  let skipped = 0;

  for (const [position, orderId] of orderIds.entries()) {
    for (let print = 0; print < printsFor(position); print++) {
      try {
        await pickLists.print(orderId, { fromLocationId: siteId }, actorId);
        printed++;
      } catch (error) {
        if (!(error instanceof ConflictException)) throw error;
        skipped++;
        break;
      }
    }
  }

  return { printed, skipped };
}
