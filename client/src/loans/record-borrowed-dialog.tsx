import CloseIcon from '@mui/icons-material/Close';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';

import type {
  BorrowedRecordDetail,
  BorrowedRecordEnvelope,
  Location,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { PartnerPicker } from '../components/partner-picker';
import { Reference } from '../components/reference';
import { VariantPicker } from '../components/variant-picker';
import { placePaths } from '../inventory/stock-places';
import { api } from '../lib/api';
import type { BorrowedPurpose } from '../lib/api-names';
import { formatQuantity } from '../lib/format';
import { organizationToday } from '../lib/time-zone';
import {
  type FieldMessages,
  unreadableEntry,
  useFormCheck,
} from '../lib/use-form-check';
import { useLocations } from '../lib/use-locations';
import { usePartners } from '../lib/use-partners';
import { useSubmit } from '../lib/use-submit';
import { useVariants } from '../lib/use-variants';
import { leavesOf } from '../locations/tree';
import { readQuantity } from '../supplier-returns/raise-body';
import { partnersRefused } from './partners-refused';
import { borrowedPurposeWord } from './words';

/** The fixed four, in the board's order (ADR-099, E12). */
const PURPOSES: BorrowedPurpose[] = [
  'to_use',
  'repair_or_test',
  'to_show',
  'other',
];

/** What a line is: a few words, or an item of ours (A6). */
type What = 'words' | 'item';

interface Line {
  key: number;
  /** The record's own line, kept by Edit… with its History (S19a). */
  id?: string;
  what: What;
  description: string;
  variantId: string;
  quantity: string;
  lotOrSerial: string;
  locationId: string;
}

type Field = 'partner' | 'purpose' | 'giveBackBy' | 'note';

/** Each field's id, in the dialog's order (useFormCheck). */
const FIELD_ID: Record<Field, string> = {
  partner: 'borrowed-from',
  purpose: 'borrowed-purpose',
  giveBackBy: 'borrowed-give-back-by',
  note: 'borrowed-note',
};

const whatId = (key: number) => `borrowed-what-${key}`;
const quantityId = (key: number) => `borrowed-quantity-${key}`;
const placeId = (key: number) => `borrowed-kept-at-${key}`;
const keptId = (key: number) => `borrowed-kept-${key}`;

/**
 * Record borrowed goods… (ADR-099, R7; v1's fifth board, the left):
 * another party's goods kept here, which never enter stock (Q2a). Whose
 * they are, a partner in use; why (E12); the day to give them back;
 * their condition on arrival (E6), their reference, a contact and a
 * note; and each thing, a few words or an item of ours (A6), how many,
 * its lot or serial as printed on it, and the place it is kept, one of
 * our own, so a count does not take it for ours.
 *
 * It checks itself (useFormCheck): no owner, no why, no day or one
 * already past, Other with no note, and a line with nothing said, no
 * quantity or no place, each refused at its field with nothing sent.
 * Focus on From as it opens (ADR-099's table); after Record, the
 * record's page, at its title.
 *
 * With `record`, the same dialog is Edit… (S19a), its fields filled in
 * and no day to give back, which Move the day… changes: while nothing
 * stands given back or lost, every field and the lines; after that, the
 * contact, their reference and the note alone, a line saying why.
 */
export function RecordBorrowedDialog({
  onClose,
  record,
  onSaved,
}: {
  onClose: () => void;
  /** A borrowed record to change; none records a new one. */
  record?: BorrowedRecordDetail;
  /** After a change is saved; a new record opens its page instead. */
  onSaved?: () => Promise<void>;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const seesPlaces = useCan()('locations.view');
  const { partners, answered, failure } = usePartners(true);
  const { variants, answered: variantsAnswered, failed } = useVariants(true);
  const { locations } = useLocations(seesPlaces);
  const places = useMemo(
    () => leavesOf(locations).filter((place) => place.isActive),
    [locations],
  );
  const pathOf = useMemo(() => placePaths(locations), [locations]);

  // Something given back or lost, still standing: Edit… changes the
  // contact, their reference and the note alone (S19a).
  const settled =
    record?.settlements.some((settlement) => !settlement.undoneAt) ?? false;
  // The lines a give-back or a loss names, undone ones among them: each
  // keeps what it is, and is never removed (2nd 5, C3, S46a, S47a).
  const namedByHistory = useMemo(
    () =>
      new Set(
        record?.settlements.flatMap((settlement) =>
          settlement.lines.map((line) => line.lineId),
        ) ?? [],
      ),
    [record],
  );
  const [partnerId, setPartnerId] = useState(record?.partnerId ?? '');
  const [purpose, setPurpose] = useState<BorrowedPurpose | ''>(
    record?.purpose ?? '',
  );
  const [giveBackBy, setGiveBackBy] = useState('');
  const [condition, setCondition] = useState(record?.conditionOnArrival ?? '');
  const [theirReference, setTheirReference] = useState(
    record?.theirReference ?? '',
  );
  const [contact, setContact] = useState(record?.contact ?? '');
  const [note, setNote] = useState(record?.note ?? '');
  const [nextKey, setNextKey] = useState(record?.lines.length ?? 1);
  const [lines, setLines] = useState<Line[]>(
    record
      ? record.lines.map((line, index) => ({
          key: index,
          id: line.id,
          what: line.variantId ? 'item' : 'words',
          description: line.variantId ? '' : line.description,
          variantId: line.variantId ?? '',
          quantity: formatQuantity(line.quantity),
          lotOrSerial: line.lotOrSerial ?? '',
          locationId: line.locationId,
        }))
      : [
          {
            key: 0,
            what: 'words',
            description: '',
            variantId: '',
            quantity: '',
            lotOrSerial: '',
            locationId: '',
          },
        ],
  );
  // A line's own refusal, by its field's id.
  const [lineErrors, setLineErrors] = useState<
    Record<string, string | undefined>
  >({});
  const fields = useFormCheck(FIELD_ID);
  const errors = fields.messages;
  const today = organizationToday();

  // Retired partners are never offered (ADR-026), but the one the record
  // being changed already names; the server refuses one.
  const owners = partners.filter(
    (partner) => partner.isActive || partner.id === record?.partnerId,
  );
  // The one place, chosen for a line that has none; else the person's.
  const onlyPlace = places.length === 1 ? places[0]!.id : '';
  const placeOf = (line: Line) => line.locationId || onlyPlace;

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit<BorrowedRecordEnvelope['borrowedRecord'] | null>(
    async (recorded) => {
      onClose();
      if (recorded) {
        void navigate(`/borrowed-records/${recorded.id}`, {
          state: { recorded: true },
        });
      } else {
        await onSaved?.();
      }
    },
    {
      success: (recorded) =>
        recorded
          ? intl.formatMessage(
              {
                id: 'loans.recordBorrowed.done',
                defaultMessage: 'Recorded {number}. Nothing has entered stock.',
              },
              { number: recorded.number },
            )
          : intl.formatMessage({
              id: 'loans.borrowed.edit.saved',
              defaultMessage: 'Borrowed record saved.',
            }),
    },
  );

  function close() {
    if (submitting) return;
    reset();
    onClose();
  }

  function changeLine(key: number, change: Partial<Line>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...change } : line)),
    );
    setLineErrors((current) => ({
      ...current,
      ...(('description' in change ||
        'variantId' in change ||
        'what' in change) && { [whatId(key)]: undefined }),
      ...('quantity' in change && { [quantityId(key)]: undefined }),
      ...('locationId' in change && { [placeId(key)]: undefined }),
    }));
  }

  /** Another line, kept where the one before it is. */
  function addLine() {
    setLines((current) => [
      ...current,
      {
        key: nextKey,
        what: 'words',
        description: '',
        variantId: '',
        quantity: '',
        lotOrSerial: '',
        locationId: current.at(-1) ? placeOf(current.at(-1)!) : '',
      },
    ]);
    setNextKey((key) => key + 1);
  }

  /** Edit… once something stands given back or lost: three fields alone. */
  function saveSettled() {
    if (!record) return;
    const found: FieldMessages<Field> = {};
    if (record.purpose === 'other' && !note.trim()) {
      found.note = intl.formatMessage({
        id: 'loans.recordBorrowed.otherNeedsNote',
        defaultMessage:
          'Why is Other, so say in the note why the goods are here.',
      });
    }
    if (!fields.check(found)) return;
    void submit(async () => {
      await api(`/borrowed-records/${record.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          contact: contact.trim(),
          theirReference: theirReference.trim(),
          note: note.trim(),
        }),
      });
      return null;
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (settled) {
      saveSettled();
      return;
    }
    const found: FieldMessages<Field> = {};
    if (!partnerId) {
      found.partner = intl.formatMessage({
        id: 'loans.recordBorrowed.ownerMissing',
        defaultMessage: 'Choose whose goods they are.',
      });
    }
    if (!purpose) {
      found.purpose = intl.formatMessage({
        id: 'loans.recordBorrowed.purposeMissing',
        defaultMessage: 'Choose why the goods are here.',
      });
    }
    if (record) {
      // Edit… leaves the day to Move the day… (S19a).
    } else if (unreadableEntry(FIELD_ID.giveBackBy)) {
      found.giveBackBy = intl.formatMessage({
        id: 'loans.lend.dayUnreadable',
        defaultMessage: 'Type the whole date.',
      });
    } else if (!giveBackBy) {
      found.giveBackBy = intl.formatMessage({
        id: 'loans.recordBorrowed.dayMissing',
        defaultMessage: 'Choose the day to give the goods back.',
      });
    } else if (giveBackBy < today) {
      found.giveBackBy = intl.formatMessage({
        id: 'loans.lend.dayPast',
        defaultMessage: 'Choose today or a later day.',
      });
    }
    if (purpose === 'other' && !note.trim()) {
      found.note = intl.formatMessage({
        id: 'loans.recordBorrowed.otherNeedsNote',
        defaultMessage:
          'Why is Other, so say in the note why the goods are here.',
      });
    }

    // Each line's own: what it is, how many, and where it is kept.
    const lineFound: Record<string, string> = {};
    const sent: {
      id?: string;
      variantId?: string;
      description?: string;
      quantity: string;
      lotOrSerial?: string;
      locationId: string;
    }[] = [];
    for (const line of lines) {
      const description = line.description.trim();
      if (line.what === 'words' && !description) {
        lineFound[whatId(line.key)] = intl.formatMessage({
          id: 'loans.recordBorrowed.whatMissing',
          defaultMessage: 'Say in a few words what it is.',
        });
      } else if (line.what === 'item' && !line.variantId) {
        lineFound[whatId(line.key)] = intl.formatMessage({
          id: 'loans.lend.itemMissing',
          defaultMessage: 'Choose the item.',
        });
      }
      const read = readQuantity(line.quantity);
      if (read.error) lineFound[quantityId(line.key)] = read.error;
      else if (!read.value) {
        lineFound[quantityId(line.key)] = intl.formatMessage({
          id: 'inventory.receive.quantityMissing',
          defaultMessage: 'Type a quantity.',
        });
      }
      const place = placeOf(line);
      if (!place) {
        lineFound[placeId(line.key)] = intl.formatMessage({
          id: 'loans.recordBorrowed.placeMissing',
          defaultMessage: 'Choose where the goods are kept.',
        });
      }
      const lotOrSerial = line.lotOrSerial.trim();
      sent.push({
        ...(line.id && { id: line.id }),
        ...(line.what === 'item'
          ? { variantId: line.variantId }
          : { description }),
        quantity: read.value ?? '',
        ...(lotOrSerial && { lotOrSerial }),
        locationId: place,
      });
    }
    setLineErrors(lineFound);
    const firstLine = Object.keys(lineFound)[0];
    // The record's fields first, in their order; then the first line refused.
    if (!fields.check(found)) return;
    if (firstLine) {
      document.getElementById(firstLine)?.focus();
      return;
    }

    void submit(async () => {
      if (record) {
        await api(`/borrowed-records/${record.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            partnerId,
            purpose,
            // Empty text clears it.
            contact: contact.trim(),
            theirReference: theirReference.trim(),
            conditionOnArrival: condition.trim(),
            note: note.trim(),
            lines: sent,
          }),
        });
        return null;
      }
      const { borrowedRecord } = await api<BorrowedRecordEnvelope>(
        '/borrowed-records',
        {
          method: 'POST',
          body: JSON.stringify({
            partnerId,
            purpose,
            giveBackBy,
            // Empty text is left out.
            ...(contact.trim() && { contact: contact.trim() }),
            ...(theirReference.trim() && {
              theirReference: theirReference.trim(),
            }),
            ...(condition.trim() && { conditionOnArrival: condition.trim() }),
            ...(note.trim() && { note: note.trim() }),
            lines: sent,
          }),
        },
      );
      return borrowedRecord;
    });
  }

  return (
    <Dialog
      open
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="md"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {record
            ? intl.formatMessage(
                { id: 'loans.edit.title', defaultMessage: 'Edit {number}' },
                { number: record.number },
              )
            : intl.formatMessage({
                id: 'loans.recordBorrowed.title',
                defaultMessage: 'Record borrowed goods',
              })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2.5}>
            {!record && (
              <DialogContentText>
                {intl.formatMessage({
                  id: 'loans.recordBorrowed.intro',
                  defaultMessage:
                    'Another party’s goods kept here. They never enter your stock, On hand or Stock value; this record alone holds them.',
                })}
              </DialogContentText>
            )}
            {settled && (
              <DialogContentText>
                {intl.formatMessage({
                  id: 'loans.borrowed.edit.settled',
                  defaultMessage:
                    'Something on it is given back or lost, so only the contact, their reference and the note can change. Undo that first to change the rest.',
                })}
              </DialogContentText>
            )}

            {refusal && <FormError message={refusal} />}
            {!seesPlaces && !settled && (
              <Alert severity="info">
                {intl.formatMessage({
                  id: 'locations.site.unreadable',
                  defaultMessage:
                    'You can’t see the organization’s locations, so you can’t choose one here.',
                })}
              </Alert>
            )}

            {!settled && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Box sx={{ flex: 1 }}>
                  <PartnerPicker
                    id={FIELD_ID.partner}
                    // Where the dialog starts (ADR-099's table).
                    autoFocus
                    label={intl.formatMessage({
                      id: 'loans.from',
                      defaultMessage: 'From',
                    })}
                    options={owners}
                    loading={!answered}
                    first="supplier"
                    refused={partnersRefused(failure, intl, false)}
                    value={partnerId}
                    onChange={(next) => {
                      setPartnerId(next);
                      fields.clear('partner');
                    }}
                    required
                    error={!!errors.partner}
                    helperText={errors.partner}
                  />
                </Box>
                <TextField
                  id={FIELD_ID.purpose}
                  select
                  required
                  label={intl.formatMessage({
                    id: 'loans.why',
                    defaultMessage: 'Why',
                  })}
                  value={purpose}
                  onChange={(event) => {
                    setPurpose(event.target.value as BorrowedPurpose);
                    fields.clear('purpose', 'note');
                  }}
                  error={!!errors.purpose}
                  helperText={errors.purpose}
                  sx={{ flex: 1 }}
                >
                  {PURPOSES.map((each) => (
                    <MenuItem key={each} value={each}>
                      {borrowedPurposeWord(each)}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
            )}

            {!record && (
              <TextField
                id={FIELD_ID.giveBackBy}
                type="date"
                required
                label={intl.formatMessage({
                  id: 'loans.giveBackBy',
                  defaultMessage: 'Give back by',
                })}
                value={giveBackBy}
                onChange={(event) => {
                  setGiveBackBy(event.target.value);
                  fields.clear('giveBackBy');
                }}
                error={!!errors.giveBackBy}
                helperText={errors.giveBackBy}
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { min: today },
                }}
                sx={{ maxWidth: { sm: '50%' } }}
              />
            )}

            {!settled &&
              lines.map((line) => (
                <LineFields
                  key={line.key}
                  line={line}
                  place={placeOf(line)}
                  places={places}
                  pathOf={pathOf}
                  seesPlaces={seesPlaces}
                  variants={variants}
                  variantsAnswered={variantsAnswered}
                  variantsFailed={failed}
                  removable={lines.length > 1}
                  holdsHistory={!!line.id && namedByHistory.has(line.id)}
                  errors={lineErrors}
                  onChange={(change) => changeLine(line.key, change)}
                  onRemove={() =>
                    setLines((current) =>
                      current.filter((each) => each.key !== line.key),
                    )
                  }
                />
              ))}
            {!settled && (
              <Box>
                <Button variant="text" onClick={addLine}>
                  {intl.formatMessage({
                    id: 'loans.recordBorrowed.addLine',
                    defaultMessage: 'Add another line',
                  })}
                </Button>
              </Box>
            )}

            {!settled && (
              <TextField
                id="borrowed-condition"
                label={intl.formatMessage({
                  id: 'loans.conditionOnArrival',
                  defaultMessage: 'Condition on arrival',
                })}
                multiline
                value={condition}
                onChange={(event) => setCondition(event.target.value)}
                helperText={intl.formatMessage({
                  id: 'loans.recordBorrowed.condition.help',
                  defaultMessage:
                    'How they were when they came, such as “Good, with its case and power cord.”',
                })}
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id="borrowed-their-reference"
                // Where Edit… starts once only three fields can change.
                autoFocus={settled}
                fullWidth
                label={intl.formatMessage({
                  id: 'loans.theirReference',
                  defaultMessage: 'Their reference',
                })}
                value={theirReference}
                onChange={(event) => setTheirReference(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 100 } }}
              />
              <TextField
                id="borrowed-contact"
                fullWidth
                label={intl.formatMessage({
                  id: 'loans.contact',
                  defaultMessage: 'Contact',
                })}
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
            </Stack>

            {/* The note, and the fields around it, are a copy of
                Lend's, kept so (review 52): the two dialogs' fields
                differ around them. Extracted with the loans' other
                copies, filed for branch 4. */}
            <TextField
              id={FIELD_ID.note}
              label={intl.formatMessage({
                id: 'inventory.note',
                defaultMessage: 'Note',
              })}
              multiline
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                fields.clear('note');
              }}
              error={!!errors.note}
              helperText={errors.note}
              slotProps={{ htmlInput: { maxLength: 1000 } }}
            />
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          disabled={!seesPlaces && !settled}
          label={
            record
              ? intl.formatMessage({
                  id: 'common.save',
                  defaultMessage: 'Save',
                })
              : intl.formatMessage({
                  id: 'loans.recordBorrowed.action',
                  defaultMessage: 'Record',
                })
          }
          pendingLabel={
            record
              ? intl.formatMessage({
                  id: 'common.saving',
                  defaultMessage: 'Saving…',
                })
              : intl.formatMessage({
                  id: 'loans.recordBorrowed.pending',
                  defaultMessage: 'Recording…',
                })
          }
        />
      </form>
    </Dialog>
  );
}

/**
 * One thing borrowed (v1's fifth board): a few words, or an item of ours;
 * how many; its lot or serial as printed on it; and where it is kept.
 */
function LineFields({
  line,
  place,
  places,
  pathOf,
  seesPlaces,
  variants,
  variantsAnswered,
  variantsFailed,
  removable,
  holdsHistory,
  errors,
  onChange,
  onRemove,
}: {
  line: Line;
  /** The place chosen, or the one place where there is one. */
  place: string;
  places: Location[];
  pathOf: (id: string) => string | null;
  seesPlaces: boolean;
  variants: ReturnType<typeof useVariants>['variants'];
  variantsAnswered: boolean;
  variantsFailed: boolean;
  removable: boolean;
  /** History names the line: what it is stays, and it is never removed. */
  holdsHistory: boolean;
  errors: Record<string, string | undefined>;
  onChange: (change: Partial<Line>) => void;
  onRemove: () => void;
}) {
  const intl = useIntl();
  const whatLabel = intl.formatMessage({
    id: 'loans.borrowed.what',
    defaultMessage: 'What',
  });
  const whatHelp = intl.formatMessage({
    id: 'loans.recordBorrowed.what.help',
    defaultMessage: 'An item of yours, or a few words where it is not one',
  });
  const chosen = variants.find((variant) => variant.id === line.variantId);

  return (
    <Stack spacing={1.5} sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <RadioGroup
          row
          aria-label={intl.formatMessage({
            id: 'loans.recordBorrowed.whatKind',
            defaultMessage: 'What it is',
          })}
          value={line.what}
          onChange={(event) =>
            onChange({
              what: event.target.value as What,
              description: '',
              variantId: '',
            })
          }
          sx={{ flex: 1 }}
        >
          <FormControlLabel
            value="words"
            disabled={holdsHistory}
            control={<Radio />}
            label={intl.formatMessage({
              id: 'loans.recordBorrowed.inWords',
              defaultMessage: 'In a few words',
            })}
          />
          <FormControlLabel
            value="item"
            disabled={holdsHistory}
            control={<Radio />}
            label={intl.formatMessage({
              id: 'loans.recordBorrowed.anItem',
              defaultMessage: 'An item of yours',
            })}
          />
        </RadioGroup>
        {removable && (
          <IconButton
            aria-label={intl.formatMessage(
              {
                id: 'loans.lend.removeItem',
                defaultMessage: 'Remove {item}',
              },
              {
                item:
                  line.description.trim() ||
                  chosen?.sku ||
                  intl.formatMessage({
                    id: 'loans.lend.thisLine',
                    defaultMessage: 'this line',
                  }),
              },
            )}
            // Off, never `disabled`, so the keyboard still reaches it and
            // hears why (S46a).
            aria-disabled={holdsHistory || undefined}
            aria-describedby={holdsHistory ? keptId(line.key) : undefined}
            className={holdsHistory ? 'Mui-disabled' : undefined}
            onClick={holdsHistory ? undefined : onRemove}
          >
            <CloseIcon />
          </IconButton>
        )}
      </Box>
      {holdsHistory && (
        <Typography
          id={keptId(line.key)}
          variant="body2"
          sx={{ color: 'text.secondary' }}
        >
          {intl.formatMessage(
            {
              id: 'loans.lineHoldsHistory',
              defaultMessage:
                '{item} can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.',
            },
            {
              item: chosen ? (
                <Reference>{chosen.sku}</Reference>
              ) : (
                line.description
              ),
            },
          )}
        </Typography>
      )}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 9rem' },
          gap: 2,
          alignItems: 'start',
        }}
      >
        {line.what === 'item' ? (
          <VariantPicker
            id={whatId(line.key)}
            label={whatLabel}
            options={variants}
            loading={!variantsAnswered}
            failed={variantsFailed}
            value={line.variantId}
            readOnly={holdsHistory}
            onChange={(next) => onChange({ variantId: next })}
            required
            error={!!errors[whatId(line.key)]}
            helperText={errors[whatId(line.key)] ?? whatHelp}
          />
        ) : (
          <TextField
            id={whatId(line.key)}
            label={whatLabel}
            required
            value={line.description}
            onChange={(event) => onChange({ description: event.target.value })}
            error={!!errors[whatId(line.key)]}
            helperText={errors[whatId(line.key)] ?? whatHelp}
            slotProps={{
              htmlInput: { maxLength: 200, readOnly: holdsHistory },
            }}
          />
        )}
        <TextField
          id={quantityId(line.key)}
          label={intl.formatMessage({
            id: 'loans.borrowed.howMany',
            defaultMessage: 'How many',
          })}
          required
          value={line.quantity}
          onChange={(event) => onChange({ quantity: event.target.value })}
          error={!!errors[quantityId(line.key)]}
          helperText={errors[quantityId(line.key)]}
          slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 19 } }}
        />
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
          gap: 2,
          alignItems: 'start',
        }}
      >
        <TextField
          id={`borrowed-lot-${line.key}`}
          label={intl.formatMessage({
            id: 'loans.borrowed.lotOrSerial',
            defaultMessage: 'Lot or serial',
          })}
          value={line.lotOrSerial}
          onChange={(event) => onChange({ lotOrSerial: event.target.value })}
          helperText={intl.formatMessage({
            id: 'loans.recordBorrowed.lotOrSerial.help',
            defaultMessage: 'As printed on it',
          })}
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
        {seesPlaces && (
          <TextField
            id={placeId(line.key)}
            select
            required
            label={intl.formatMessage({
              id: 'loans.borrowed.keptAt',
              defaultMessage: 'Kept at',
            })}
            value={place}
            onChange={(event) => onChange({ locationId: event.target.value })}
            error={!!errors[placeId(line.key)]}
            helperText={
              errors[placeId(line.key)] ??
              intl.formatMessage({
                id: 'loans.recordBorrowed.keptAt.help',
                defaultMessage: 'So a count does not take it for yours',
              })
            }
          >
            {places.map((one) => (
              <MenuItem key={one.id} value={one.id}>
                <span translate="no">{pathOf(one.id)}</span>
              </MenuItem>
            ))}
          </TextField>
        )}
      </Box>
    </Stack>
  );
}
