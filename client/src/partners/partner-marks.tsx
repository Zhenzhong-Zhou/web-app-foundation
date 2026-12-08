import {
  Box,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormHelperText,
  FormLabel,
  Stack,
  Typography,
} from '@mui/material';
import { useId } from 'react';
import { useIntl } from 'react-intl';

import type { Partner } from '../api/types.gen';
import type { PartnerKind } from '../lib/api-names';

/** A partner's two marks, as Add a partner and Edit hold them. */
export type Marks = Pick<Partner, 'isCustomer' | 'isSupplier'>;

const MARK_OF: Record<PartnerKind, keyof Marks> = {
  customer: 'isCustomer',
  supplier: 'isSupplier',
};

/**
 * "They are" (ADR-026, amended for #818, R4): a partner's two marks,
 * Customer and Supplier, each a tick with what it means under it, both,
 * one or neither. A mark only puts a partner first in the pickers; it
 * hides and refuses nothing, which the line under them says.
 *
 * `counted`, in Edit, is what the partner counts as by its orders or
 * runs while its mark is off as saved (countsAsCustomer without
 * isCustomer): while its tick stays off, a line says why its label shows
 * (R11), so a label beside an empty tick never reads as a tick that
 * failed to save. A reader who may not see orders or runs is sent the
 * marks alone, so the line never tells them of one.
 */
export function PartnerMarks({
  value,
  onChange,
  counted,
}: {
  value: Marks;
  onChange: (marks: Marks) => void;
  counted?: Record<PartnerKind, boolean>;
}) {
  const intl = useIntl();
  const id = useId();

  const why: Record<PartnerKind, string> = {
    customer: intl.formatMessage({
      id: 'partners.marks.countsCustomer',
      defaultMessage:
        'Counts as a customer already: a confirmed sale names them.',
    }),
    supplier: intl.formatMessage({
      id: 'partners.marks.countsSupplier',
      defaultMessage:
        'Counts as a supplier already: a confirmed purchase or a run names them.',
    }),
  };
  const shown = (kind: PartnerKind) =>
    !!counted?.[kind] && !value[MARK_OF[kind]];

  const tick = (kind: PartnerKind, name: string, line: string) => (
    <FormControlLabel
      sx={{ alignItems: 'flex-start', mr: 0 }}
      control={
        <Checkbox
          checked={value[MARK_OF[kind]]}
          onChange={(event) =>
            onChange({ ...value, [MARK_OF[kind]]: event.target.checked })
          }
          slotProps={{
            input: {
              'aria-describedby': shown(kind) ? `${id}-${kind}` : undefined,
            },
          }}
        />
      }
      label={
        <Box sx={{ pt: 1 }}>
          <Typography variant="body1" component="span">
            {name}
          </Typography>
          <Typography
            variant="body2"
            component="span"
            sx={{ display: 'block', color: 'text.secondary' }}
          >
            {line}
          </Typography>
        </Box>
      }
    />
  );

  return (
    // The optional line read with the group, as New order's Direction
    // reads its words (review 44).
    <FormControl component="fieldset" aria-describedby={`${id}-help`}>
      <FormLabel component="legend" sx={{ mb: 0.5 }}>
        {intl.formatMessage({
          id: 'partners.marks.legend',
          defaultMessage: 'They are',
        })}
      </FormLabel>
      <Stack spacing={0.5}>
        {tick(
          'customer',
          intl.formatMessage({
            id: 'partners.marks.customer',
            defaultMessage: 'A customer',
          }),
          intl.formatMessage({
            id: 'partners.marks.customer.line',
            defaultMessage: 'We sell to them.',
          }),
        )}
        {tick(
          'supplier',
          intl.formatMessage({
            id: 'partners.marks.supplier',
            defaultMessage: 'A supplier',
          }),
          intl.formatMessage({
            id: 'partners.marks.supplier.line',
            defaultMessage: 'We buy from them, or they make goods for us.',
          }),
        )}
      </Stack>
      {(['customer', 'supplier'] as const).map(
        (kind) =>
          shown(kind) && (
            <FormHelperText key={kind} id={`${id}-${kind}`}>
              {why[kind]}
            </FormHelperText>
          ),
      )}
      <FormHelperText id={`${id}-help`}>
        {intl.formatMessage({
          id: 'partners.marks.help',
          defaultMessage:
            'Optional. A mark only puts them first in the lists; anyone can still be chosen.',
        })}
      </FormHelperText>
    </FormControl>
  );
}
