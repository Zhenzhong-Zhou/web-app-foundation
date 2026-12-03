import { Button, Stack, TextField, Typography } from '@mui/material';
import { type RefObject, useId } from 'react';
import { useIntl } from 'react-intl';

import type { SignedNameField, SignedNames } from './signed-names';

/**
 * Picked by and Checked by, the names signed on the list a shipment
 * follows (ADR-097, R16), under one plain heading: typed as signed, never
 * chosen from the members, since a picker may have no account. Nothing is
 * filled in beforehand; where `ownName` is given, a button beside each
 * fills in the signed-in person's own. "(optional)" is written only beside
 * a field the organization lets be empty, by the server's flags; the
 * server alone decides, and a refusal is said under its field, which
 * takes the focus once (`focus`).
 */
export function SignedNamesFields({
  idPrefix,
  names,
  onChange,
  required,
  refused,
  focus,
  ownName,
}: {
  idPrefix: string;
  names: SignedNames;
  onChange: (names: SignedNames) => void;
  required: { pickedBy: boolean; checkedBy: boolean };
  /** The field a refusal is about, and its message. */
  refused: { field: SignedNameField; message: string } | null;
  /** Set where a refusal comes back: that field takes the focus once. */
  focus: RefObject<SignedNameField | null>;
  /** The signed-in person's name, for the button beside each field. */
  ownName?: string;
}) {
  const intl = useIntl();
  const headingId = useId();

  function field(name: SignedNameField) {
    const label =
      name === 'pickedBy'
        ? intl.formatMessage(
            {
              id: 'orders.signedNames.pickedBy',
              defaultMessage:
                '{optional, select, yes {Picked by (optional)} other {Picked by}}',
            },
            { optional: required.pickedBy ? 'no' : 'yes' },
          )
        : intl.formatMessage(
            {
              id: 'orders.signedNames.checkedBy',
              defaultMessage:
                '{optional, select, yes {Checked by (optional)} other {Checked by}}',
            },
            { optional: required.checkedBy ? 'no' : 'yes' },
          );
    const error = refused?.field === name ? refused.message : null;

    return (
      <Stack
        key={name}
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        sx={{ alignItems: { xs: 'stretch', sm: 'flex-start' } }}
      >
        <TextField
          id={`${idPrefix}-${name === 'pickedBy' ? 'picked-by' : 'checked-by'}`}
          label={label}
          fullWidth
          value={names[name]}
          onChange={(event) =>
            onChange({ ...names, [name]: event.target.value })
          }
          inputRef={(input: HTMLInputElement | null) => {
            // After its refusal, focus is here.
            if (input && focus.current === name) {
              focus.current = null;
              input.focus();
            }
          }}
          error={error !== null}
          helperText={
            error ??
            intl.formatMessage({
              id: 'orders.signedNames.hint',
              defaultMessage: 'Name as signed on the list',
            })
          }
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
        {ownName && (
          <Button
            variant="outlined"
            onClick={() => onChange({ ...names, [name]: ownName })}
            aria-label={intl.formatMessage(
              {
                id: 'orders.signedNames.ownNameAs',
                defaultMessage: '{name} (you), as {field}',
              },
              {
                name: ownName,
                field:
                  name === 'pickedBy'
                    ? intl.formatMessage({
                        id: 'orders.signedNames.pickedByField',
                        defaultMessage: 'Picked by',
                      })
                    : intl.formatMessage({
                        id: 'orders.signedNames.checkedByField',
                        defaultMessage: 'Checked by',
                      }),
              },
            )}
            sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
          >
            {intl.formatMessage(
              {
                id: 'orders.signedNames.ownName',
                defaultMessage: '{name} (you)',
              },
              { name: ownName },
            )}
          </Button>
        )}
      </Stack>
    );
  }

  return (
    <Stack spacing={1.5} role="group" aria-labelledby={headingId}>
      <Typography
        id={headingId}
        variant="body2"
        component="h3"
        sx={{ fontWeight: 600 }}
      >
        {intl.formatMessage({
          id: 'orders.signedNames.heading',
          defaultMessage: 'From the signed pick list',
        })}
      </Typography>
      {field('pickedBy')}
      {field('checkedBy')}
    </Stack>
  );
}
