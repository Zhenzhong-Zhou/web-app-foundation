import { VOLUMES } from './scale';
import {
  CONTRACTED_EVERY,
  contractManufacturerFor,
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

  it('names a contract manufacturer on every tenth run, each supplier in turn, and none on the rest', () => {
    const suppliers = ['s1', 's2', 's3'];
    const named = Array.from({ length: 35 }, (_, at) => [
      at + 1,
      contractManufacturerFor(at + 1, suppliers),
    ]).filter(([, partner]) => partner !== undefined);

    expect(named).toEqual([
      [10, 's1'],
      [20, 's2'],
      [30, 's3'],
    ]);
  });

  it('comes back to the first supplier after the last', () => {
    const suppliers = ['s1', 's2'];

    expect(
      [10, 20, 30, 40].map((at) => contractManufacturerFor(at, suppliers)),
    ).toEqual(['s1', 's2', 's1', 's2']);
  });

  it('names nobody when there is no supplier to take', () => {
    expect(contractManufacturerFor(CONTRACTED_EVERY, [])).toBeUndefined();
  });

  it.each(Object.keys(VOLUMES) as (keyof typeof VOLUMES)[])(
    'names a contract manufacturer on one run in ten of %s’s year',
    (scale) => {
      const { productionRuns, suppliers } = VOLUMES[scale];
      const ids = Array.from({ length: suppliers }, (_, at) => `s${at}`);
      const named = Array.from({ length: productionRuns }, (_, at) =>
        contractManufacturerFor(at + 1, ids),
      ).filter((partner) => partner !== undefined);

      expect(named).toHaveLength(Math.floor(productionRuns / CONTRACTED_EVERY));
      expect(named.every((partner) => ids.includes(partner))).toBe(true);
    },
  );
});
