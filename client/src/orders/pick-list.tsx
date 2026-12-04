import { Link, TextField, Typography } from '@mui/material';
import { useIntl } from 'react-intl';

import type { PickList } from '../api/types.gen';
import { usePdfLinks } from '../components/pdf-links';
import { placeName } from '../inventory/stock-places';
import { formatWhen } from '../lib/format';

/** The place a print was made from, by its path (57a). */
function printedFromName(pickList: PickList): string {
  return placeName({ ...pickList, locationCode: null });
}

/**
 * A sale's latest pick list, under Pick list on its page (ADR-097, R6):
 * when it was printed, which print, from where, and Open it again, a
 * plain link to its PDF in a new tab, as every document's Print is, so a
 * refusal arrives as the page every document has (#526).
 */
export function PrintedPickList({
  orderId,
  pickList,
}: {
  orderId: string;
  pickList: PickList;
}) {
  const intl = useIntl();
  const links = usePdfLinks()(
    `/orders/${orderId}/pick-lists/${pickList.id}/pdf`,
  );

  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {intl.formatMessage(
        {
          id: 'orders.pickList.printed',
          defaultMessage:
            'Pick list printed {when} · Print {number} · from {place}',
        },
        {
          when: formatWhen(pickList.printedAt),
          number: pickList.number,
          place: printedFromName(pickList),
        },
      )}
      <Link
        href={links.print}
        target="_blank"
        rel="noopener"
        underline="always"
        // A space's width from the words before it, a link of its own.
        sx={{ ml: 0.5 }}
      >
        {intl.formatMessage({
          id: 'orders.pickList.openAgain',
          defaultMessage: 'Open it again',
        })}
      </Link>
    </Typography>
  );
}

/** A sale's picking note, for its own people (ADR-097, R7). */
export function PickingNote({ note }: { note: string }) {
  const intl = useIntl();

  return (
    <div>
      <Typography
        variant="caption"
        component="p"
        sx={{ fontWeight: 700, color: 'text.secondary' }}
      >
        {intl.formatMessage({
          id: 'orders.pickingNote',
          defaultMessage: 'Picking note',
        })}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
        {note}
      </Typography>
    </div>
  );
}

/**
 * The picking note's field, on a sale's form and its Edit (ADR-097, R7):
 * for the organization's own people, printed on the pick list and shown
 * in Ship, never on a customer's document. The Note beside it is the
 * order's own, and the packing slip's Note is Ship's.
 */
export function PickingNoteField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const intl = useIntl();

  return (
    <TextField
      id="order-picking-note"
      label={intl.formatMessage({
        id: 'orders.pickingNote',
        defaultMessage: 'Picking note',
      })}
      fullWidth
      multiline
      minRows={2}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      helperText={intl.formatMessage({
        id: 'orders.pickingNote.help',
        defaultMessage:
          'For your own people: printed on the pick list and shown in Ship. Never on a customer’s document.',
      })}
      slotProps={{ htmlInput: { maxLength: 1000 } }}
    />
  );
}
