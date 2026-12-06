import { Box, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useIntl } from 'react-intl';

import type { SupplierReturnCreditPreview } from '../api/types.gen';
import type {
  SupplierReturnAnswer,
  SupplierReturnReason,
} from '../lib/api-names';
import { NO_VALUE, SEPARATOR } from '../lib/format';
import { type LineTerms, moneyList } from './raise-body';
import { answerLabel, ANSWERS, reasonLabel, REASONS } from './words';

/**
 * The name first and its code grey after (the design language's Rows):
 * "Vitamin C 500 mg · VITC-100".
 */
export function ItemNameCode({ name, code }: { name: string; code: string }) {
  return (
    <>
      {name}
      <Typography
        component="span"
        variant="body2"
        sx={{ color: 'text.secondary' }}
      >
        {SEPARATOR}
        {code}
      </Typography>
    </>
  );
}

/**
 * Why a line goes back and what is asked of the supplier, side by side
 * (A4; the second board): the fixed six, and Credit, Replace or Nothing.
 */
export function TermsFields({
  idPrefix,
  label,
  terms,
  errors = {},
  onChange,
}: {
  idPrefix: string;
  /** What the fields are for, said in their names: "Reason, VITC-100". */
  label: string;
  terms: LineTerms;
  /** Each field's refusal, by its id, said at it. */
  errors?: Record<string, string>;
  onChange: (terms: LineTerms) => void;
}) {
  const intl = useIntl();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
      <TextField
        id={`${idPrefix}-reason`}
        select
        fullWidth
        label={intl.formatMessage(
          {
            id: 'supplierReturns.raise.reason',
            defaultMessage: 'Reason, {item}',
          },
          { item: label },
        )}
        value={terms.reason ?? ''}
        error={!!errors[`${idPrefix}-reason`]}
        helperText={errors[`${idPrefix}-reason`]}
        onChange={(event) =>
          onChange({
            ...terms,
            reason: event.target.value as SupplierReturnReason,
          })
        }
      >
        {REASONS.map((reason) => (
          <MenuItem key={reason} value={reason}>
            {reasonLabel(reason)}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        id={`${idPrefix}-answer`}
        select
        fullWidth
        label={intl.formatMessage(
          {
            id: 'supplierReturns.raise.answerWanted',
            defaultMessage: 'Answer wanted, {item}',
          },
          { item: label },
        )}
        value={terms.answerWanted ?? ''}
        error={!!errors[`${idPrefix}-answer`]}
        onChange={(event) =>
          onChange({
            ...terms,
            answerWanted: event.target.value as SupplierReturnAnswer,
          })
        }
        helperText={
          errors[`${idPrefix}-answer`] ??
          intl.formatMessage({
            id: 'supplierReturns.raise.answerWanted.help',
            defaultMessage: 'Credit, Replace or Nothing',
          })
        }
      >
        {ANSWERS.map((answer) => (
          <MenuItem key={answer} value={answer}>
            {answerLabel(answer)}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  );
}

/**
 * Credit expected, before tax, as the preview sent it: greyed while the
 * next is worked out, and a preview that failed said beside the figure,
 * never holding back Raise return, since raising works it out again.
 */
export function CreditExpected({
  preview,
  working,
  failure,
}: {
  preview: SupplierReturnCreditPreview | null;
  working: boolean;
  failure: string | null;
}) {
  const intl = useIntl();
  return (
    <Box>
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', gap: 2, alignItems: 'baseline' }}
      >
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage({
            id: 'supplierReturns.creditExpected',
            defaultMessage: 'Credit expected, before tax',
          })}
        </Typography>
        <Typography
          data-testid="credit-expected"
          aria-busy={working}
          sx={{ color: working ? 'text.disabled' : undefined }}
        >
          {preview ? moneyList(preview.creditExpected) : NO_VALUE}
        </Typography>
      </Stack>
      {failure && (
        <Typography
          variant="caption"
          component="p"
          role="status"
          sx={{ color: 'warning.main', textAlign: 'right' }}
        >
          {intl.formatMessage(
            {
              id: 'supplierReturns.creditExpected.failed',
              defaultMessage:
                'Not worked out: {reason} Raising works it out again.',
            },
            { reason: failure },
          )}
        </Typography>
      )}
    </Box>
  );
}
