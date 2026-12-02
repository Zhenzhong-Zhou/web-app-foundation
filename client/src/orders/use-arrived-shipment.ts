import { useEffect } from 'react';
import { useIntl } from 'react-intl';

import type { Shipment } from '../api/types.gen';
import { useToast } from '../components/use-toast';

/**
 * The shipment just made, once its order's list has read it: what left,
 * "Shipped. 3 lines from 2 shelves.", each line a lot or an item off one
 * shelf, then focus on it (ADR-097's interaction table, Ship's last row).
 * Its list unread, Shipped alone. Said once: `onArrived` then clears it.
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
  arrived: string | null;
  read: { rows: Shipment[] | null } | null;
  focus: (shipmentId: string) => void;
  onArrived?: () => void;
}) {
  const intl = useIntl();
  const toast = useToast();

  useEffect(() => {
    if (!arrived || !read) return;
    const made = read.rows?.find((shipment) => shipment.id === arrived);
    if (made) {
      const shelves = made.items.flatMap((item) => item.shelves);
      toast(
        intl.formatMessage(
          {
            id: 'orders.shipments.shippedFrom',
            defaultMessage:
              'Shipped. {lines, plural, one {# line} other {# lines}} from {shelves, plural, one {# shelf} other {# shelves}}.',
          },
          {
            lines: shelves.length,
            shelves: new Set(shelves.map((shelf) => shelf.locationId)).size,
          },
        ),
      );
      focus(made.id);
    } else {
      toast(
        intl.formatMessage({
          id: 'orders.status.shipped',
          defaultMessage: 'Shipped',
        }),
      );
    }
    onArrived?.();
  }, [arrived, read, focus, onArrived, toast, intl]);
}
