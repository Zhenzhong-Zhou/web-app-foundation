import { Typography } from '@mui/material';
import { useIntl } from 'react-intl';

import { Reference } from '../components/reference';
import { displayQuantity } from '../lib/format';
import type { WithThemRow } from './with-them';

/** "Vitamin C 500 mg VITC-100 · lot VC-0402 · 4 still with them". */
export function RowHeading({ row, id }: { row: WithThemRow; id?: string }) {
  const intl = useIntl();
  return (
    <Typography id={id} tabIndex={-1} variant="h6" component="h3">
      {intl.formatMessage(
        {
          id: 'loans.withThem.row',
          defaultMessage:
            '{item} {sku}{tracked, select, yes { · lot {lot}} other {}} · {count} still with them',
        },
        {
          item: row.line.description,
          sku: <Reference>{row.line.sku}</Reference>,
          tracked: row.lot.lotCode ? 'yes' : 'no',
          lot: <Reference>{row.lot.lotCode ?? ''}</Reference>,
          count: displayQuantity(row.lot.stillWithThem),
        },
      )}
    </Typography>
  );
}
