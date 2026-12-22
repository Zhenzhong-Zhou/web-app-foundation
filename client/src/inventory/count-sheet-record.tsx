import { Link, Stack, Typography } from '@mui/material';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { CountSheetDetail } from '../api/types.gen';
import { LabelledValue } from '../components/labelled-value';
import { formatWhen, NO_VALUE, SEPARATOR } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';
import { CountResults } from './count-results';
import { accuracyOf, countedWords, differs } from './count-sheet-words';
import { movementsPath } from './movements-path';

/**
 * A submitted sheet (ADR-101, R8; board 2's ④): who counted and who
 * submitted it, its accuracy, its movements, and its lines as they were
 * submitted. Nothing here changes it.
 */
export function CountSheetRecord({
  sheet,
  hasShelves,
}: {
  sheet: CountSheetDetail;
  hasShelves: boolean;
}) {
  const intl = useIntl();
  const { lines } = sheet;
  const corrections = lines.filter(differs).length;
  const accuracy = accuracyOf(
    { countedCount: sheet.countedCount, differences: corrections },
    intl,
  );
  const counters = [
    ...new Set(lines.flatMap((line) => line.countedByName ?? [])),
  ];
  const lastCounted = lines
    .flatMap((line) => line.countedAt ?? [])
    .toSorted()
    .at(-1);

  return (
    <>
      <Stack
        direction="row"
        useFlexGap
        sx={{ flexWrap: 'wrap', columnGap: 4, rowGap: 2 }}
      >
        <LabelledValue
          label={intl.formatMessage({
            id: 'countSheets.list.counted',
            defaultMessage: 'Counted',
          })}
          value={countedWords(sheet, intl)}
        />
        <LabelledValue
          label={intl.formatMessage({
            id: 'countSheets.accuracy',
            defaultMessage: 'Accuracy',
          })}
          value={
            accuracy === null
              ? NO_VALUE
              : intl.formatMessage(
                  {
                    id: 'countSheets.accuracy.of',
                    defaultMessage:
                      '{accuracy} ({matches} of {counted, plural, one {# line counted matches} other {# lines counted match}})',
                  },
                  {
                    accuracy,
                    matches: sheet.countedCount - corrections,
                    counted: sheet.countedCount,
                  },
                )
          }
        />
        <LabelledValue
          label={intl.formatMessage({
            id: 'countSheets.countedBy',
            defaultMessage: 'Counted by',
          })}
          value={
            lastCounted ? (
              <>
                <span translate="no">
                  {intl.formatList(counters, { type: 'conjunction' })}
                </span>
                {SEPARATOR}
                {formatWhen(lastCounted)}
              </>
            ) : (
              NO_VALUE
            )
          }
        />
        <LabelledValue
          label={intl.formatMessage({
            id: 'countSheets.submittedBy',
            defaultMessage: 'Submitted by',
          })}
          value={
            <>
              <span translate="no">{sheet.submittedByName}</span>
              {SEPARATOR}
              {sheet.submittedAt && formatWhen(sheet.submittedAt)}
            </>
          }
        />
      </Stack>
      {sheet.countedAndSubmittedByOne && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage({
            id: 'countSheets.onePerson',
            defaultMessage: 'Counted and submitted by the same person.',
          })}
        </Typography>
      )}
      {corrections > 0 && (
        <Link
          component={RouterLink}
          to={movementsPath({ countSheetId: sheet.id })}
          state={OFFER_BACK}
          sx={{ alignSelf: 'flex-start' }}
        >
          {intl.formatMessage(
            {
              id: 'countSheets.itsMovements',
              defaultMessage:
                '{count, plural, one {Its # movement} other {Its # movements}}',
            },
            { count: corrections },
          )}
        </Link>
      )}

      <CountResults
        label={intl.formatMessage({
          id: 'countSheets.record.lines',
          defaultMessage: 'Lines submitted',
        })}
        lines={lines}
        hasShelves={hasShelves}
        sheetId={sheet.id}
      />
    </>
  );
}
