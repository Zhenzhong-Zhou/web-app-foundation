import {
  Dialog,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';

import type {
  CountSheetDetail,
  CountSheetLine,
  CountSheetLineEnvelope,
  Location,
  Lot,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { ListError } from '../components/list-error';
import { SelectField } from '../components/select-field';
import { VariantPicker } from '../components/variant-picker';
import { messageFor } from '../lib/api';
import { SEPARATOR } from '../lib/format';
import { treeOf } from '../lib/tree';
import { useFormCheck } from '../lib/use-form-check';
import { useLocations } from '../lib/use-locations';
import { useResource } from '../lib/use-resource';
import { useVariants } from '../lib/use-variants';
import { leavesOf } from '../locations/tree';
import { lotExpiry } from './lot-expiry';
import { placePaths } from './stock-places';
import { type SheetRefusal, useSheetAction } from './use-sheet-action';

const SHELF = 'count-add-shelf';
const ITEM = 'count-add-item';
const LOT = 'count-add-lot';

/** The shelves in use of a place: itself, or each under it. */
function shelvesOf(locations: Location[], placeId: string): Location[] {
  const leaves = new Set(leavesOf(locations).map((leaf) => leaf.id));
  const childrenOf = treeOf(locations);
  const walk = (place: Location): Location[] => [
    place,
    ...childrenOf(place.id).flatMap(walk),
  ];
  return locations
    .filter((place) => place.id === placeId)
    .flatMap(walk)
    .filter((place) => leaves.has(place.id) && place.isActive);
}

/**
 * Add a line (ADR-101, R17): stock found while counting that the sheet
 * does not list, an item and, where it tracks lots, one of its lots, at a
 * shelf of the sheet's place. The line is then counted as any other. A lot
 * the item does not have yet stays Count it in…'s.
 *
 * What the sheet lists already, or a sheet no longer Counting, is the
 * page's to say, naming the line to count.
 */
export function CountAddLineDialog({
  sheet,
  onAdded,
  onRefused,
  onClose,
}: {
  sheet: CountSheetDetail;
  onAdded: (line: CountSheetLine) => void | Promise<void>;
  onRefused: (refusal: SheetRefusal) => void | Promise<void>;
  onClose: () => void;
}) {
  const intl = useIntl();
  const { locations, answered, failure: unread, retry } = useLocations(true);
  const shelves = useMemo(
    () => shelvesOf(locations, sheet.locationId),
    [locations, sheet.locationId],
  );
  const pathOf = useMemo(() => placePaths(locations), [locations]);
  const { variants, answered: catalogued, failed } = useVariants(true);

  const [chosenShelf, setChosenShelf] = useState('');
  const [variantId, setVariantId] = useState('');
  const [lotId, setLotId] = useState('');
  const fields = useFormCheck({ item: ITEM, lot: LOT, shelf: SHELF });

  // A sheet of one shelf has nothing to choose, and names it at its head.
  const asksShelf = answered && unread === null && shelves.length !== 1;
  const shelfId = shelves.length === 1 ? shelves[0].id : chosenShelf;
  const tracksLots =
    variants.find((variant) => variant.id === variantId)?.tracksLots ?? false;
  const lots = useResource<Lot[]>(
    tracksLots ? `/stock/lots?variantId=${variantId}` : null,
  );
  const noLots = tracksLots && lots.data?.length === 0;

  const lotHelp = noLots
    ? intl.formatMessage({
        id: 'countSheets.add.noLots',
        defaultMessage:
          'This item has no lot yet. A new lot goes in by Count it in… on Stock.',
      })
    : intl.formatMessage({
        id: 'countSheets.add.newLot',
        defaultMessage:
          'A lot not in this list goes in by Count it in… on Stock.',
      });

  const { submitting, error, reset, post } =
    useSheetAction<CountSheetLineEnvelope>(
      ({ line }) => onAdded(line),
      onRefused,
    );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const ready = fields.check({
      ...(!shelfId && {
        shelf: intl.formatMessage({
          id: 'countSheets.add.shelfMissing',
          defaultMessage: 'Choose the shelf it is on.',
        }),
      }),
      ...(!variantId && {
        item: intl.formatMessage({
          id: 'countSheets.add.itemMissing',
          defaultMessage: 'Choose the item you found.',
        }),
      }),
      ...(tracksLots &&
        !lotId && {
          lot: intl.formatMessage({
            id: 'countSheets.add.lotMissing',
            defaultMessage: 'Choose one of its lots.',
          }),
        }),
    });
    if (!ready) return;
    void post(`/count-sheets/${sheet.id}/lines`, {
      locationId: shelfId,
      variantId,
      lotId: tracksLots ? lotId : null,
    });
  }

  return (
    <Dialog
      open
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'countSheets.add.title',
            defaultMessage: 'Add a line',
          })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {unread !== null && (
              <ListError error={messageFor(unread)} onRetry={retry} />
            )}
            {lots.error && (
              <ListError
                error={lots.error}
                onRetry={() => void lots.reload()}
              />
            )}
            {error && <FormError message={error} />}
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {intl.formatMessage({
                id: 'countSheets.add.what',
                defaultMessage:
                  'For stock you found here that this sheet does not list. Count it on its line once it is added.',
              })}
            </Typography>

            <VariantPicker
              id={ITEM}
              autoFocus
              required
              label={intl.formatMessage({
                id: 'inventory.item',
                defaultMessage: 'Item',
              })}
              options={variants}
              loading={!catalogued}
              failed={failed}
              value={variantId}
              onChange={(id) => {
                fields.clear('item', 'lot');
                reset();
                setVariantId(id);
                setLotId('');
              }}
              error={!!fields.messages.item}
              helperText={fields.messages.item}
            />

            {tracksLots && (
              <SelectField
                id={LOT}
                required
                fullWidth
                label={intl.formatMessage({
                  id: 'inventory.lot',
                  defaultMessage: 'Lot',
                })}
                emptyLabel={intl.formatMessage({
                  id: 'countSheets.add.chooseLot',
                  defaultMessage: 'Choose a lot',
                })}
                value={lotId}
                onChange={(event) => {
                  fields.clear('lot');
                  reset();
                  setLotId(event.target.value);
                }}
                error={!!fields.messages.lot}
                helperText={
                  <span aria-live="polite">
                    {[fields.messages.lot, lotHelp].filter(Boolean).join(' ')}
                  </span>
                }
              >
                {(lots.data ?? []).map((lot) => (
                  <MenuItem key={lot.id} value={lot.id}>
                    {lot.code}
                    {SEPARATOR}
                    {lotExpiry(lot, intl)}
                  </MenuItem>
                ))}
              </SelectField>
            )}

            {asksShelf && (
              <SelectField
                id={SHELF}
                required
                fullWidth
                label={intl.formatMessage({
                  id: 'orders.ship.shelf',
                  defaultMessage: 'Shelf',
                })}
                emptyLabel={intl.formatMessage({
                  id: 'countSheets.add.chooseShelf',
                  defaultMessage: 'Choose a shelf',
                })}
                value={chosenShelf}
                onChange={(event) => {
                  fields.clear('shelf');
                  reset();
                  setChosenShelf(event.target.value);
                }}
                error={!!fields.messages.shelf}
                helperText={fields.messages.shelf}
                // A long path wraps, so its shelf is never cut off (#702);
                // the class twice, over the library's own rule.
                sx={{
                  '& .MuiSelect-select.MuiSelect-select': {
                    whiteSpace: 'normal',
                  },
                }}
              >
                {shelves.map((shelf) => (
                  <MenuItem
                    key={shelf.id}
                    value={shelf.id}
                    sx={{ whiteSpace: 'normal' }}
                  >
                    {pathOf(shelf.id)}
                  </MenuItem>
                ))}
              </SelectField>
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={onClose}
          label={intl.formatMessage({
            id: 'countSheets.add.save',
            defaultMessage: 'Add line',
          })}
          pendingLabel={intl.formatMessage({
            id: 'countSheets.add.saving',
            defaultMessage: 'Adding…',
          })}
        />
      </form>
    </Dialog>
  );
}
