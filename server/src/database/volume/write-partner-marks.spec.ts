import { VOLUMES } from './scale';
import {
  MARKED_EVERY,
  marksFor,
  QUIET_EVERY,
  quietPartners,
} from './write-partner-marks';

describe('the volume seed’s partner marks', () => {
  it('ticks every third customer as a customer and every third supplier as a supplier, by position', () => {
    const customers = Array.from({ length: 7 }, (_, at) =>
      marksFor('customer', at + 1),
    );
    const suppliers = Array.from({ length: 7 }, (_, at) =>
      marksFor('supplier', at + 1),
    );

    expect(customers).toEqual([
      {},
      {},
      { isCustomer: true },
      {},
      {},
      { isCustomer: true },
      {},
    ]);
    expect(suppliers).toEqual([
      {},
      {},
      { isSupplier: true },
      {},
      {},
      { isSupplier: true },
      {},
    ]);
  });

  it.each(Object.keys(VOLUMES) as (keyof typeof VOLUMES)[])(
    'ticks a third of each side at %s',
    (scale) => {
      const { customers, suppliers } = VOLUMES[scale];
      const marked = (side: 'customer' | 'supplier', count: number) =>
        Array.from({ length: count }, (_, at) => marksFor(side, at + 1)).filter(
          (marks) => Object.keys(marks).length > 0,
        );

      expect(marked('customer', customers)).toHaveLength(
        Math.floor(customers / MARKED_EVERY),
      );
      expect(marked('supplier', suppliers)).toHaveLength(
        Math.floor(suppliers / MARKED_EVERY),
      );
    },
  );

  it.each(Object.keys(VOLUMES) as (keyof typeof VOLUMES)[])(
    'makes one partner in %s’s directory that no mark and no order names, in every twenty',
    (scale) => {
      const volume = VOLUMES[scale];
      const quiet = quietPartners(volume);

      expect(quiet).toBe(
        Math.floor((volume.suppliers + volume.customers) / QUIET_EVERY),
      );
      expect(quiet).toBeGreaterThan(0);
    },
  );
});
