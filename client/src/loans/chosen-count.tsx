import ErrorOutlined from '@mui/icons-material/ErrorOutlined';
import { Typography } from '@mui/material';
import { useIntl } from 'react-intl';

import { fromScaled, toScaled } from '../lib/decimal';
import { displayQuantity } from '../lib/format';

/**
 * How many of a line are chosen by hand, under its lots, as figures are
 * typed: Hand over's (2nd 4) and Report sold's alike (review 29). One that
 * does not add up says by how many, too many or more to choose, in the
 * error colour with its mark, the words carrying it (ADR-099, amended,
 * CS32a; words ⑯ and ⑰); one that does reads grey. `id` lets the save
 * button describe itself by it.
 */
export function ChosenCount({
  id,
  sum,
  quantity,
}: {
  id?: string;
  /** The figures chosen, added up, scaled as `toScaled` gives them. */
  sum: bigint;
  /** What they should add up to, as the API writes a quantity. */
  quantity: string;
}) {
  const intl = useIntl();
  const off = sum - (toScaled(quantity) ?? 0n);
  const figures = {
    sum: displayQuantity(fromScaled(sum)),
    quantity: displayQuantity(quantity),
  };
  if (off === 0n) {
    return (
      <Typography id={id} variant="body2" sx={{ color: 'text.secondary' }}>
        {intl.formatMessage(
          {
            id: 'loans.handOver.chosenOf',
            defaultMessage: '{sum} of {quantity} chosen',
          },
          figures,
        )}
      </Typography>
    );
  }
  return (
    <Typography
      id={id}
      variant="body2"
      sx={{
        color: 'error.main',
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
      }}
    >
      <ErrorOutlined fontSize="inherit" aria-hidden />
      {off > 0n
        ? intl.formatMessage(
            {
              id: 'loans.handOver.chosenOver',
              defaultMessage: '{sum} of {quantity} chosen: {over} too many',
            },
            { ...figures, over: displayQuantity(fromScaled(off)) },
          )
        : intl.formatMessage(
            {
              id: 'loans.handOver.chosenUnder',
              defaultMessage:
                '{sum} of {quantity} chosen: {under} more to choose',
            },
            { ...figures, under: displayQuantity(fromScaled(-off)) },
          )}
    </Typography>
  );
}
