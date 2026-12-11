import { describe, expect, it, vi } from 'vitest';

import type { Transaction } from '../../database/database.module';
import { assertOwnPlaces } from './hand-over.service';

/**
 * assertOwnPlaces is the body's ids checked as every module checks them
 * (own-ids.ts; review 53): no places asks nothing, never `in ()`.
 */
describe('assertOwnPlaces', () => {
  it('asks nothing where no place is named, as assertOwnIds', async () => {
    const execute = vi.fn();
    const select = vi.fn();
    const tx = { execute, select } as unknown as Transaction;

    await assertOwnPlaces(tx, 'organization', []);

    expect(execute).not.toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
  });
});
