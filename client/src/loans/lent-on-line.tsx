import { Link, Typography } from '@mui/material';
import { Fragment } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { PileLentOn } from '../api/types.gen';
import { Reference } from '../components/reference';
import { listNameParts } from '../i18n/list-names';
import { SEPARATOR } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';

/**
 * "Lent on LN-000012 and LN-000014", each number a link to its record, in
 * the secondary tone a row's second line takes; our own people's words
 * after each, as they are kept on the record ("LN-000014 · Maria, sales
 * car").
 */
export function LentOnLine({ records }: { records: PileLentOn[] }) {
  const intl = useIntl();
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {intl.formatMessage(
        { id: 'loans.lentOn.line', defaultMessage: 'Lent on {records}' },
        {
          records: listNameParts(
            intl,
            records.map((on) => on.number),
            { type: 'conjunction' },
            (_, index) => (
              <Fragment key={records[index].lentRecordId}>
                <Link
                  component={RouterLink}
                  to={`/lent-records/${records[index].lentRecordId}`}
                  state={OFFER_BACK}
                  underline="always"
                >
                  <Reference>{records[index].number}</Reference>
                </Link>
                {!records[index].partnerId && (
                  <>
                    {SEPARATOR}
                    {records[index].holderName}
                  </>
                )}
              </Fragment>
            ),
          ),
        },
      )}
    </Typography>
  );
}

/**
 * "Take it back first", in place of a lent row's Actions (S5a): only its
 * record moves the goods.
 */
export function TakeItBackFirst() {
  const intl = useIntl();
  return (
    <Typography
      variant="body2"
      sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}
    >
      {intl.formatMessage({
        id: 'loans.lentOn.takeBackFirst',
        defaultMessage: 'Take it back first',
      })}
    </Typography>
  );
}
