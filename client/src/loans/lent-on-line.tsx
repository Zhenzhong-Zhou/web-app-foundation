import { Link, Typography } from '@mui/material';
import { Fragment } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { PileLentOn } from '../api/types.gen';
import { Reference } from '../components/reference';
import { listNameParts } from '../i18n/list-names';
import type { LentRecordKind } from '../lib/api-names';
import { SEPARATOR } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';

/**
 * "Lent on LN-000012 and LN-000014", each number a link to its record, in
 * the secondary tone a row's second line takes; our own people's words
 * after each, as they are kept on the record ("LN-000014 · Maria, sales
 * car"). A consignment record's goods read "On consignment on
 * CSG-000003" (ADR-099, amended, words ②), on a line of its own where a
 * store holds goods on both kinds.
 */
export function LentOnLine({ records }: { records: PileLentOn[] }) {
  const loans = records.filter((on) => on.kind !== 'consignment');
  const consigned = records.filter((on) => on.kind === 'consignment');
  return (
    <>
      {loans.length > 0 && <OnLine records={loans} kind="loan" />}
      {consigned.length > 0 && (
        <OnLine records={consigned} kind="consignment" />
      )}
    </>
  );
}

/** One kind's line, each record's number a link. */
function OnLine({
  records,
  kind,
}: {
  records: PileLentOn[];
  kind: LentRecordKind;
}) {
  const intl = useIntl();
  const values = {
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
  };
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {kind === 'consignment'
        ? intl.formatMessage(
            {
              id: 'loans.lentOn.consignmentLine',
              defaultMessage: 'On consignment on {records}',
            },
            values,
          )
        : intl.formatMessage(
            { id: 'loans.lentOn.line', defaultMessage: 'Lent on {records}' },
            values,
          )}
    </Typography>
  );
}

/**
 * "Take it back on LN-000012 first", in place of a lent row's Actions
 * (S5a): only its record moves the goods, so it says which, the number a
 * link to it (review 37); with several, "on its record", each linked on
 * the Lent on line beside it. Where the row's own Lent on line links the
 * record already (`beside`), the number is said and not linked again, so
 * a row never holds two links to one record (2nd 22).
 */
export function TakeItBackFirst({
  records,
  beside = false,
}: {
  records: PileLentOn[];
  beside?: boolean;
}) {
  const intl = useIntl();
  const [one] = records;
  return (
    <Typography
      variant="body2"
      // One line where the Actions column has room; wrapped on a phone,
      // never past a 320 px screen (2nd 22).
      sx={{
        color: 'text.secondary',
        whiteSpace: { xs: 'normal', sm: 'nowrap' },
      }}
    >
      {intl.formatMessage(
        {
          id: 'loans.lentOn.takeBackFirst',
          defaultMessage:
            '{count, select, one {Take it back on {number} first} other {Take it back on its record first}}',
        },
        {
          count: records.length === 1 ? 'one' : 'other',
          number:
            one &&
            (beside ? (
              <Reference>{one.number}</Reference>
            ) : (
              <Link
                component={RouterLink}
                to={`/lent-records/${one.lentRecordId}`}
                state={OFFER_BACK}
                underline="always"
              >
                <Reference>{one.number}</Reference>
              </Link>
            )),
        },
      )}
    </Typography>
  );
}
