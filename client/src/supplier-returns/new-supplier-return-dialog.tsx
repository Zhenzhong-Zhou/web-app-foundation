import {
  Autocomplete,
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  FormHelperText,
  Radio,
  RadioGroup,
  Stack,
  TextField,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { OrderPage, OrderSummary } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { withQuery } from '../lib/api';
import { SEPARATOR } from '../lib/format';
import { useDebouncedRead } from '../lib/use-debounced-read';
import { NoPurchaseReturnDialog } from './no-purchase-return-dialog';
import { ReturnToSupplierDialog } from './return-to-supplier-dialog';

type From = 'purchase' | 'none';

/**
 * Returns' New supplier return (ADR-098; the second board's fourth way in):
 * asks first which purchase the goods came on, found by its number or its
 * supplier, or No purchase order; then the dialog for that.
 */
export function NewSupplierReturnDialog({
  canSeePrices,
  onClose,
}: {
  canSeePrices: boolean;
  onClose: () => void;
}) {
  const intl = useIntl();
  // Neither chosen for the person (review 79): the choice is theirs.
  const [from, setFrom] = useState<From | null>(null);
  const [fromError, setFromError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [purchase, setPurchase] = useState<OrderSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<From | null>(null);

  // The server's own rule for what goods may go back from: a purchase
  // confirmed or closed with something received on it, so the twenty it
  // sends are twenty that can be chosen.
  const answer = useDebouncedRead<OrderPage>(
    from === 'purchase'
      ? {
          path: withQuery('/orders', {
            direction: 'purchase',
            status: 'all',
            returnable: 'true',
            search: search.trim() || undefined,
            limit: '20',
          }),
        }
      : null,
  );
  const purchases = answer?.value?.entries ?? [];

  if (chosen === 'purchase' && purchase) {
    return (
      <ReturnToSupplierDialog
        open
        orderId={purchase.id}
        canSeePrices={canSeePrices}
        onClose={onClose}
      />
    );
  }
  if (chosen === 'none') {
    return (
      <NoPurchaseReturnDialog canSeePrices={canSeePrices} onClose={onClose} />
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!from) {
      setFromError(
        intl.formatMessage({
          id: 'supplierReturns.new.fromMissing',
          defaultMessage: 'Choose From a purchase, or No purchase order.',
        }),
      );
      document.getElementById('new-return-from-purchase')?.focus();
      return;
    }
    if (from === 'purchase' && !purchase) {
      setError(
        intl.formatMessage({
          id: 'supplierReturns.new.purchaseMissing',
          defaultMessage:
            'Choose the purchase the goods came on, or No purchase order.',
        }),
      );
      document.getElementById('new-return-purchase')?.focus();
      return;
    }
    setChosen(from);
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'supplierReturns.new.title',
            defaultMessage: 'New supplier return',
          })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <DialogContentText>
              {intl.formatMessage({
                id: 'supplierReturns.new.intro',
                defaultMessage:
                  'Which purchase did the goods come on? Only what it received can go back on it.',
              })}
            </DialogContentText>
            <RadioGroup
              aria-label={intl.formatMessage({
                id: 'supplierReturns.new.from',
                defaultMessage: 'Where the goods came from',
              })}
              value={from ?? ''}
              onChange={(event) => {
                setFrom(event.target.value as From);
                setFromError(null);
              }}
            >
              <FormControlLabel
                value="purchase"
                control={<Radio id="new-return-from-purchase" autoFocus />}
                label={intl.formatMessage({
                  id: 'supplierReturns.new.fromPurchase',
                  defaultMessage: 'From a purchase',
                })}
              />
              <FormControlLabel
                value="none"
                control={<Radio />}
                label={intl.formatMessage({
                  id: 'supplierReturns.noPurchaseOrder',
                  defaultMessage: 'No purchase order',
                })}
              />
            </RadioGroup>
            {fromError && <FormHelperText error>{fromError}</FormHelperText>}
            {from === 'purchase' && (
              <Autocomplete
                options={purchases}
                value={purchase}
                onChange={(_, next) => {
                  setPurchase(next);
                  setError(null);
                }}
                onInputChange={(_, text, reason) => {
                  if (reason === 'input') setSearch(text);
                }}
                filterOptions={(options) => options}
                getOptionLabel={(order) =>
                  `${order.number}${SEPARATOR}${order.partnerName}`
                }
                isOptionEqualToValue={(a, b) => a.id === b.id}
                loading={!answer}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    id="new-return-purchase"
                    autoFocus
                    label={intl.formatMessage({
                      id: 'supplierReturns.new.purchase',
                      defaultMessage: 'Purchase',
                    })}
                    error={!!error}
                    helperText={
                      error ??
                      intl.formatMessage({
                        id: 'supplierReturns.new.purchase.help',
                        defaultMessage: 'Its number or its supplier.',
                      })
                    }
                  />
                )}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={false}
          onCancel={onClose}
          label={intl.formatMessage({
            id: 'supplierReturns.new.continue',
            defaultMessage: 'Continue',
          })}
          pendingLabel={intl.formatMessage({
            id: 'supplierReturns.new.continue',
            defaultMessage: 'Continue',
          })}
        />
      </form>
    </Dialog>
  );
}
