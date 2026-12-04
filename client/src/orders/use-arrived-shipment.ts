import { useEffect } from 'react';
import { useIntl } from 'react-intl';

import type { Shipment, ShippedCounts } from '../api/types.gen';
import { useToast } from '../components/use-toast';

/** A shipment just made, and what Ship's answer counted it moved. */
export interface Arrived {
  id: string;
  counts: ShippedCounts;
}

/**
 * The shipment just made, once its order's list has read it: what left,
 * "Shipped. 2 lines from 3 shelves.", the order lines and the shelves as
 * Ship's answer counted them (ADR-055), then focus on it, where the list
 * holds it (ADR-097's interaction table, Ship's last row). With nothing
 * counted, Shipped alone. Said once: `onArrived` then clears it.
 *
 * `read` is the list read after the shipment, null until it answers, and
 * its rows, null when it failed; an earlier read cannot hold it.
 */
export function useArrivedShipment({
  arrived,
  read,
  focus,
  onArrived,
}: {
  arrived: Arrived | null;
  read: { rows: Shipment[] | null } | null;
  focus: (shipmentId: string) => void;
  onArrived?: () => void;
}) {
  const intl = useIntl();
  const toast = useToast();

  useEffect(() => {
    if (!arrived || !read) return;
    const { counts } = arrived;
    toast(
      counts.orderLines > 0
        ? intl.formatMessage(
            {
              id: 'orders.shipments.shippedFrom',
              defaultMessage:
                'Shipped. {lines, plural, one {# line} other {# lines}} from {shelves, plural, one {# shelf} other {# shelves}}.',
            },
            { lines: counts.orderLines, shelves: counts.shelves },
          )
        : intl.formatMessage({
            id: 'orders.status.shipped',
            defaultMessage: 'Shipped',
          }),
    );
    if (read.rows?.some((shipment) => shipment.id === arrived.id)) {
      focus(arrived.id);
    }
    onArrived?.();
  }, [arrived, read, focus, onArrived, toast, intl]);
}
