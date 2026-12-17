import CloseIcon from '@mui/icons-material/Close';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormLabel,
  IconButton,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';

import type {
  LentItemOnHand,
  LentItemsOnHand,
  LentRecordDetail,
  LentRecordEnvelope,
  StockCodePage,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { PartnerPicker } from '../components/partner-picker';
import { Reference } from '../components/reference';
import { VariantPicker } from '../components/variant-picker';
import { placePaths } from '../inventory/stock-places';
import { api, withQuery } from '../lib/api';
import type { LentPurpose, LentRecordKind } from '../lib/api-names';
import { isZero } from '../lib/decimal';
import {
  displayQuantity,
  formatQuantity,
  itemName,
  NO_VALUE,
} from '../lib/format';
import { organizationToday } from '../lib/time-zone';
import {
  type FieldMessages,
  unreadableEntry,
  useFormCheck,
} from '../lib/use-form-check';
import { useLocations } from '../lib/use-locations';
import { usePartners } from '../lib/use-partners';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { useVariants } from '../lib/use-variants';
import { displayWithUnit } from '../products/units';
import { isMore, readQuantity } from '../supplier-returns/raise-body';
import { HandOverDialog, type HandOverDraft } from './hand-over-dialog';
import { partnersRefused, storesRefused } from './partners-refused';
import { lentPurposeWord } from './words';

/** The fixed four, in the board's order (ADR-099, A7). */
const PURPOSES: LentPurpose[] = ['try_or_use', 'show', 'repair', 'other'];

/** A lot asked for, from a lot's page (D7a, S18a). */
interface AskedLot {
  id: string;
  code: string;
}

/**
 * The item a way in brings: a Stock row's, or a lot's page's, with that
 * lot as asked for.
 */
export interface LentItem {
  variantId: string;
  sku: string;
  lot?: AskedLot;
  /**
   * The place of the row Lend… was opened from, a place's or a lot's
   * under one, kept on the record as the place asked for (S30a).
   */
  placeId?: string;
}

interface Line {
  key: number;
  /** The record's own line, kept at Edit with its History (review 2). */
  id?: string;
  variantId: string;
  sku: string;
  quantity: string;
  /** The lot asked for, which Hand over proposes first; none for most. */
  askedLot: AskedLot | null;
}

type Field =
  | 'holder'
  | 'partner'
  | 'whoAndWhere'
  | 'purpose'
  | 'expectedBack'
  | 'lines'
  | 'note';

/** Each field's id, in the dialog's order (useFormCheck). */
const FIELD_ID: Record<Field, string> = {
  holder: 'lend-holder-partner',
  partner: 'lend-partner',
  whoAndWhere: 'lend-who-and-where',
  purpose: 'lend-purpose',
  expectedBack: 'lend-expected-back',
  lines: 'lend-lines',
  note: 'lend-note',
};

const itemId = (key: number) => `lend-item-${key}`;
const quantityId = (key: number) => `lend-quantity-${key}`;
const askedId = (key: number) => `lend-asked-${key}`;
const keptId = (key: number) => `lend-kept-${key}`;

/** Days from the organization's today to a day, by the calendar alone. */
function daysTo(day: string, today: string): number {
  const ms = Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** An item twice, in the record's own word (the board's part ⑨). */
const ITEM_TWICE = defineMessages<LentRecordKind>({
  loan: {
    id: 'loans.lend.itemTwice',
    defaultMessage:
      '{sku} is on this record already. Put all of it on one line.',
  },
  consignment: {
    id: 'loans.lend.itemTwice.consignment',
    defaultMessage:
      '{sku} is on this record already. Put all of it on one line.',
  },
});

/**
 * Lend… (ADR-099, R2; the v2 board's middle): who holds the goods, a
 * partner or our own people in words (Q3a); why, the day expected back, a
 * contact, their reference and a note; and lines of an item and a
 * quantity, with what is free of each now beside it (D7a). No shelf, and
 * no lot but the one asked for from a lot's page, which Hand over proposes
 * first and the line can remove (S18a). More than is free is one amber line,
 * never a refusal, since what is on the shelf on the day of hand-over
 * decides. Nothing moves.
 *
 * It checks itself (useFormCheck): a day already past, an item twice, a
 * holder or why missing, each refused at its field with nothing sent; a
 * retired partner is never offered. Focus on Held by as it opens, the
 * interaction table's first two rows. With `record`, the same dialog
 * changes one still to hand over, its fields as they stand.
 *
 * With `kind` consignment, Consign… (ADR-099, amended, R9): the same
 * dialog for goods at a store, Held by a partner and required, no why,
 * the day worded Next report due, and no Raise and hand over now, since
 * that route stays a loan's; a consignment record's Edit is the same.
 */
export function LendDialog({
  item,
  record,
  kind = 'loan',
  onClose,
  onSaved,
}: {
  /** The item a Stock row or a lot's page brings, filled in. */
  item?: LentItem;
  /** A new record's kind; a record changed keeps its own. */
  kind?: LentRecordKind;
  /** A record to change, still to hand over; none raises a new one. */
  record?: LentRecordDetail;
  onClose: () => void;
  /** After a change is saved; a new record opens its page instead. */
  onSaved?: () => void | Promise<void>;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const { partners, answered, failure } = usePartners(true);
  const { variants, answered: variantsAnswered, failed } = useVariants(true);
  // What is on hand of each item at places of our own, for every line's
  // list, read once (S33a).
  const onHand = useItemsOnHand();
  // The place asked for (S30a): the row's Lend… was opened from, or the
  // record's; named from Locations for a reader who may see places.
  const [askedPlace, setAskedPlace] = useState<string | null>(
    (record ? record.askedLocationId : item?.placeId) ?? null,
  );
  const can = useCan();
  const { locations } = useLocations(
    can('locations.view') && askedPlace !== null,
  );
  const askedPlaceName = askedPlace && placePaths(locations)(askedPlace);

  const consignment = (record?.kind ?? kind) === 'consignment';
  const [ownPeople, setOwnPeople] = useState(
    record ? record.partnerId === null : false,
  );
  const [partnerId, setPartnerId] = useState(record?.partnerId ?? '');
  const [whoAndWhere, setWhoAndWhere] = useState(record?.whoAndWhere ?? '');
  const [purpose, setPurpose] = useState<LentPurpose | ''>(
    record?.purpose ?? '',
  );
  const [expectedBack, setExpectedBack] = useState(record?.expectedBack ?? '');
  const [contact, setContact] = useState(record?.contact ?? '');
  const [theirReference, setTheirReference] = useState(
    record?.theirReference ?? '',
  );
  const [note, setNote] = useState(record?.note ?? '');
  const [nextKey, setNextKey] = useState(1);
  // The lines a take-back or a close names, undone ones among them: each
  // keeps its item, and is never removed (2nd 5, S46a, S47a).
  const namedByHistory = useMemo(
    () =>
      new Set(
        record
          ? [
              ...record.takeBacks,
              ...record.undoneTakeBacks,
              ...record.closes,
              ...record.undoneCloses,
            ].flatMap((part) => part.piles.map((pile) => pile.lineId))
          : [],
      ),
    [record],
  );
  const [lines, setLines] = useState<Line[]>(() =>
    record
      ? record.lines.map((line, index) => ({
          key: 1000 + index,
          id: line.id,
          variantId: line.variantId,
          sku: line.sku,
          quantity: formatQuantity(line.quantity),
          askedLot:
            line.askedLotId && line.askedLotCode
              ? { id: line.askedLotId, code: line.askedLotCode }
              : null,
        }))
      : [
          {
            key: 0,
            variantId: item?.variantId ?? '',
            sku: item?.sku ?? '',
            quantity: '',
            askedLot: item?.lot ?? null,
          },
        ],
  );
  // A line's own refusal, by its key: its item or its quantity.
  const [lineErrors, setLineErrors] = useState<
    Record<string, string | undefined>
  >({});
  const fields = useFormCheck(FIELD_ID);
  const errors = fields.messages;
  // Raise and hand over now's second step, once the fields check (Q4b).
  const [now, setNow] = useState<HandOverDraft | null>(null);
  const today = organizationToday();

  // Retired partners are never offered (ADR-026), but for the one a
  // record being changed already names.
  const holders = partners.filter(
    (partner) => partner.isActive || partner.id === record?.partnerId,
  );

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit<LentRecordDetail | null>(
    async (raised) => {
      onClose();
      if (raised) {
        void navigate(`/lent-records/${raised.id}`, {
          state: { raised: true },
        });
      } else {
        await onSaved?.();
      }
    },
    {
      success: (raised) =>
        raised
          ? intl.formatMessage(
              {
                id: 'loans.lend.raised',
                defaultMessage: 'Raised {number}. Nothing has moved yet.',
              },
              { number: raised.number },
            )
          : consignment
            ? intl.formatMessage({
                id: 'loans.consign.saved',
                defaultMessage: 'Consignment record saved.',
              })
            : intl.formatMessage({
                id: 'loans.edit.saved',
                defaultMessage: 'Lent record saved.',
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
      ...('variantId' in change && { [itemId(key)]: undefined }),
      ...('quantity' in change && { [quantityId(key)]: undefined }),
    }));
    fields.clear('lines');
  }

  function addLine() {
    setLines((current) => [
      ...current,
      {
        key: nextKey,
        variantId: '',
        sku: '',
        quantity: '',
        askedLot: null,
      },
    ]);
    setNextKey((key) => key + 1);
  }

  function removeLine(key: number) {
    setLines((current) => current.filter((line) => line.key !== key));
  }

  /**
   * The body Raise sends, once every field and line checks; else null,
   * each refused at its field and focus on the first.
   */
  function checkedBody() {
    const found: FieldMessages<Field> = {};
    if (!ownPeople && !partnerId) {
      found.partner = intl.formatMessage({
        id: 'loans.lend.partnerMissing',
        defaultMessage: 'Choose who holds the goods.',
      });
    }
    if (ownPeople && !whoAndWhere.trim()) {
      found.whoAndWhere = intl.formatMessage({
        id: 'loans.lend.whoAndWhereMissing',
        defaultMessage:
          'Say who of our own people has the goods, and where, such as “Maria, sales car”.',
      });
    }
    if (!consignment && !purpose) {
      found.purpose = intl.formatMessage({
        id: 'loans.lend.purposeMissing',
        defaultMessage: 'Choose why the goods go.',
      });
    }
    if (unreadableEntry(FIELD_ID.expectedBack)) {
      found.expectedBack = intl.formatMessage({
        id: 'loans.lend.dayUnreadable',
        defaultMessage: 'Type the whole date.',
      });
    } else if (!expectedBack) {
      found.expectedBack = consignment
        ? intl.formatMessage({
            id: 'loans.consign.dayMissing',
            defaultMessage: 'Choose the day the store’s next report is due.',
          })
        : intl.formatMessage({
            id: 'loans.lend.dayMissing',
            defaultMessage: 'Choose the day the goods are expected back.',
          });
    } else if (expectedBack < today && expectedBack !== record?.expectedBack) {
      found.expectedBack = intl.formatMessage({
        id: 'loans.lend.dayPast',
        defaultMessage: 'Choose today or a later day.',
      });
    }
    if (purpose === 'other' && !note.trim()) {
      found.note = intl.formatMessage({
        id: 'loans.lend.otherNeedsNote',
        defaultMessage: 'Why is Other, so say in the note why the goods go.',
      });
    }

    // Each line's own: its item, once on the record (R2), and a quantity.
    const lineFound: Record<string, string> = {};
    const seen = new Set<string>();
    const sent: {
      id?: string;
      variantId: string;
      quantity: string;
      askedLotId?: string;
    }[] = [];
    for (const line of lines) {
      if (!line.variantId) {
        lineFound[itemId(line.key)] = intl.formatMessage({
          id: 'loans.lend.itemMissing',
          defaultMessage: 'Choose the item.',
        });
      } else if (seen.has(line.variantId)) {
        lineFound[itemId(line.key)] = intl.formatMessage(
          ITEM_TWICE[consignment ? 'consignment' : 'loan'],
          { sku: line.sku },
        );
      }
      seen.add(line.variantId);
      const read = readQuantity(line.quantity);
      if (read.error) lineFound[quantityId(line.key)] = read.error;
      else if (!read.value) {
        lineFound[quantityId(line.key)] = intl.formatMessage({
          id: 'inventory.receive.quantityMissing',
          defaultMessage: 'Type a quantity.',
        });
      } else if (line.variantId) {
        sent.push({
          ...(line.id && { id: line.id }),
          variantId: line.variantId,
          quantity: read.value,
          ...(line.askedLot && { askedLotId: line.askedLot.id }),
        });
      }
    }
    setLineErrors(lineFound);
    const firstLine = Object.keys(lineFound)[0];
    // The form's fields first, in their order; then the first line refused.
    if (!fields.check(found)) return null;
    if (firstLine) {
      document.getElementById(firstLine)?.focus();
      return null;
    }

    const holder = ownPeople
      ? { whoAndWhere: whoAndWhere.trim() }
      : { partnerId };
    return {
      ...holder,
      // A consignment record asks no why (ADR-099, amended, R2).
      ...(!consignment && { purpose }),
      expectedBack,
      contact: contact.trim(),
      theirReference: theirReference.trim(),
      note: note.trim(),
      lines: sent,
      ...(askedPlace && { askedLocationId: askedPlace }),
    };
  }

  /** A new record's body: empty text left out, as Raise sends it. */
  function newRecord(body: NonNullable<ReturnType<typeof checkedBody>>) {
    return {
      ...body,
      ...(body.contact === '' && { contact: undefined }),
      ...(body.theirReference === '' && { theirReference: undefined }),
      ...(body.note === '' && { note: undefined }),
    };
  }

  /**
   * Raise and hand over now (Q4b): once the fields check, Hand over's step
   * for the lines held here, each item named as its picker names it.
   */
  function handOverNow() {
    const body = checkedBody();
    if (!body) return;
    setNow({
      body: newRecord(body),
      items: Object.fromEntries(
        body.lines.map((line) => {
          const variant = variants.find((each) => each.id === line.variantId);
          return [
            line.variantId,
            variant ? itemName(variant.productName, variant.variantName) : '',
          ];
        }),
      ),
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const body = checkedBody();
    if (!body) return;
    void submit(async () => {
      if (record) {
        await api(`/lent-records/${record.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...body,
            ...(ownPeople && { partnerId: null }),
            // Removed, null; kept, the place it names (S30a).
            askedLocationId: askedPlace,
          }),
        });
        return null;
      }
      const { lentRecord } = await api<LentRecordEnvelope>('/lent-records', {
        method: 'POST',
        body: JSON.stringify({
          ...newRecord(body),
          ...(consignment && { kind: 'consignment' }),
        }),
      });
      return lentRecord;
    });
  }

  const days =
    expectedBack && expectedBack >= today ? daysTo(expectedBack, today) : null;

  // The second step of Raise and hand over now; Cancel comes back here,
  // every field as it was.
  if (now) {
    return (
      <HandOverDialog
        draft={now}
        onClose={() => setNow(null)}
        onHandedOver={async (raised) => {
          onClose();
          if (raised) {
            void navigate(`/lent-records/${raised.id}`, {
              state: { raised: true },
            });
          }
        }}
      />
    );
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
            : consignment
              ? intl.formatMessage({
                  id: 'loans.consign.title',
                  defaultMessage: 'Consign',
                })
              : intl.formatMessage({
                  id: 'loans.lend.title',
                  defaultMessage: 'Lend',
                })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2.5}>
            <DialogContentText>
              {intl.formatMessage({
                id: 'loans.lend.intro',
                defaultMessage:
                  'Name the items and how many. Nothing moves until Hand over, where the lots and shelves are chosen.',
              })}
            </DialogContentText>

            {refusal && <FormError message={refusal} />}

            {/* A store holds goods on consignment, never our own people. */}
            {!consignment && (
              <FormControl>
                <FormLabel id="lend-held-by">
                  {intl.formatMessage({
                    id: 'loans.heldBy',
                    defaultMessage: 'Held by',
                  })}
                </FormLabel>
                <RadioGroup
                  aria-labelledby="lend-held-by"
                  value={ownPeople ? 'own' : 'partner'}
                  onChange={(event) => {
                    setOwnPeople(event.target.value === 'own');
                    fields.clear('partner', 'whoAndWhere');
                  }}
                >
                  <FormControlLabel
                    value="partner"
                    control={
                      <Radio
                        id={FIELD_ID.holder}
                        // Where the dialog starts (ADR-099's table, rows 1, 2).
                        autoFocus
                      />
                    }
                    label={intl.formatMessage({
                      id: 'loans.lend.aPartner',
                      defaultMessage: 'A customer or supplier',
                    })}
                  />
                  <FormControlLabel
                    value="own"
                    control={<Radio />}
                    label={intl.formatMessage({
                      id: 'loans.lend.ownPeopleChoice',
                      defaultMessage:
                        'Our own people, at a show or on the road',
                    })}
                  />
                </RadioGroup>
              </FormControl>
            )}

            {ownPeople ? (
              <TextField
                id={FIELD_ID.whoAndWhere}
                label={intl.formatMessage({
                  id: 'loans.lend.whoAndWhere',
                  defaultMessage: 'Who and where',
                })}
                required
                value={whoAndWhere}
                onChange={(event) => {
                  setWhoAndWhere(event.target.value);
                  fields.clear('whoAndWhere');
                }}
                error={!!errors.whoAndWhere}
                helperText={
                  errors.whoAndWhere ??
                  intl.formatMessage({
                    id: 'loans.lend.whoAndWhere.help',
                    defaultMessage: 'A name and a place, in your words',
                  })
                }
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
            ) : (
              <PartnerPicker
                id={FIELD_ID.partner}
                label={
                  consignment
                    ? intl.formatMessage({
                        id: 'loans.heldBy',
                        defaultMessage: 'Held by',
                      })
                    : intl.formatMessage({
                        id: 'loans.lend.partner',
                        defaultMessage: 'Customer or supplier',
                      })
                }
                // Where Consign… starts (ADR-099's table, rows 1, 2).
                autoFocus={consignment}
                options={holders}
                loading={!answered}
                first="customer"
                refused={
                  consignment
                    ? storesRefused(failure, intl)
                    : partnersRefused(failure, intl, true)
                }
                value={partnerId}
                onChange={(next) => {
                  setPartnerId(next);
                  fields.clear('partner');
                }}
                required
                error={!!errors.partner}
                helperText={errors.partner}
              />
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {!consignment && (
                <TextField
                  id={FIELD_ID.purpose}
                  select
                  fullWidth
                  required
                  label={intl.formatMessage({
                    id: 'loans.why',
                    defaultMessage: 'Why',
                  })}
                  value={purpose}
                  onChange={(event) => {
                    setPurpose(event.target.value as LentPurpose);
                    fields.clear('purpose', 'note');
                  }}
                  error={!!errors.purpose}
                  helperText={errors.purpose}
                >
                  {PURPOSES.map((each) => (
                    <MenuItem key={each} value={each}>
                      {lentPurposeWord(each)}
                    </MenuItem>
                  ))}
                </TextField>
              )}
              <TextField
                id={FIELD_ID.expectedBack}
                type="date"
                fullWidth
                required
                label={
                  consignment
                    ? intl.formatMessage({
                        id: 'loans.nextReportDue',
                        defaultMessage: 'Next report due',
                      })
                    : intl.formatMessage({
                        id: 'loans.expectedBack',
                        defaultMessage: 'Expected back',
                      })
                }
                value={expectedBack}
                onChange={(event) => {
                  setExpectedBack(event.target.value);
                  fields.clear('expectedBack');
                }}
                error={!!errors.expectedBack}
                helperText={
                  errors.expectedBack ??
                  (days !== null
                    ? intl.formatMessage(
                        {
                          id: 'loans.lend.inDays',
                          defaultMessage:
                            '{days, plural, =0 {Today} one {In # day} other {In # days}}',
                        },
                        { days },
                      )
                    : undefined)
                }
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { min: today },
                }}
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id="lend-contact"
                fullWidth
                label={intl.formatMessage({
                  id: 'loans.contact',
                  defaultMessage: 'Contact',
                })}
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                helperText={intl.formatMessage({
                  id: 'loans.lend.contact.help',
                  defaultMessage: 'Who to call about these goods',
                })}
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
              <TextField
                id="lend-their-reference"
                fullWidth
                label={intl.formatMessage({
                  id: 'loans.theirReference',
                  defaultMessage: 'Their reference',
                })}
                value={theirReference}
                onChange={(event) => setTheirReference(event.target.value)}
                helperText={
                  consignment
                    ? intl.formatMessage({
                        id: 'loans.consign.theirReference.help',
                        defaultMessage:
                          'The store’s own reference, if it gave one',
                      })
                    : intl.formatMessage({
                        id: 'loans.lend.theirReference.help',
                        defaultMessage:
                          'A repair shop’s ticket, if they gave one',
                      })
                }
                slotProps={{ htmlInput: { maxLength: 100 } }}
              />
            </Stack>

            <Stack spacing={2} id={FIELD_ID.lines} tabIndex={-1}>
              {lines.map((line) => (
                <LineFields
                  key={line.key}
                  line={line}
                  variants={variants}
                  variantsAnswered={variantsAnswered}
                  variantsFailed={failed}
                  onHand={onHand}
                  removable={lines.length > 1}
                  holdsHistory={!!line.id && namedByHistory.has(line.id)}
                  itemError={lineErrors[itemId(line.key)]}
                  quantityError={lineErrors[quantityId(line.key)]}
                  onChange={(change) => changeLine(line.key, change)}
                  onRemove={() => removeLine(line.key)}
                />
              ))}
              <Box>
                <Button variant="text" onClick={addLine}>
                  {intl.formatMessage({
                    id: 'loans.lend.addItem',
                    defaultMessage: 'Add another item',
                  })}
                </Button>
              </Box>
            </Stack>

            {/* The place asked for (S30a), as a lot asked for is shown. */}
            {askedPlaceName && (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography id="lend-asked-place">
                  {intl.formatMessage(
                    {
                      id: 'loans.lend.askedPlace',
                      defaultMessage: 'Asked for: from {place}',
                    },
                    { place: <span translate="no">{askedPlaceName}</span> },
                  )}
                </Typography>
                <Button
                  variant="text"
                  aria-describedby="lend-asked-place"
                  onClick={() => setAskedPlace(null)}
                >
                  {intl.formatMessage({
                    id: 'loans.lend.askedLot.remove',
                    defaultMessage: 'Remove',
                  })}
                </Button>
              </Stack>
            )}

            {/* The note, and the fields around it, are a copy of
                Record borrowed's, kept so (review 52): the two dialogs' fields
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
          start={
            // A new loan only: one already raised has its own Hand over…,
            // and a consignment record is raised first (ADR-099, amended).
            !record &&
            !consignment && (
              <Button
                variant="text"
                onClick={handOverNow}
                disabled={submitting}
              >
                {intl.formatMessage({
                  id: 'loans.lend.handOverNow',
                  defaultMessage: 'Raise and hand over now',
                })}
              </Button>
            )
          }
          label={
            record
              ? intl.formatMessage({
                  id: 'common.save',
                  defaultMessage: 'Save',
                })
              : consignment
                ? intl.formatMessage({
                    id: 'loans.consign.raise',
                    defaultMessage: 'Raise',
                  })
                : intl.formatMessage({
                    id: 'loans.lend.raise',
                    defaultMessage: 'Raise',
                  })
          }
          pendingLabel={
            record
              ? intl.formatMessage({
                  id: 'common.saving',
                  defaultMessage: 'Saving…',
                })
              : intl.formatMessage({
                  id: 'orders.create.raising',
                  defaultMessage: 'Raising…',
                })
          }
        />
      </form>
    </Dialog>
  );
}

/**
 * One line: its item, chosen or filled in, what of it is free now, as
 * Stock's Free reads it, and how many; more than is free one amber line
 * under the quantity, never a refusal (R2).
 */
function LineFields({
  line,
  variants,
  variantsAnswered,
  variantsFailed,
  onHand,
  removable,
  holdsHistory,
  itemError,
  quantityError,
  onChange,
  onRemove,
}: {
  line: Line;
  variants: ReturnType<typeof useVariants>['variants'];
  variantsAnswered: boolean;
  variantsFailed: boolean;
  /** What is on hand of each item, once read (S33a). */
  onHand: ReadonlyMap<string, LentItemOnHand> | null;
  removable: boolean;
  /** History names the line: its item stays, and it is never removed. */
  holdsHistory: boolean;
  itemError?: string;
  quantityError?: string;
  onChange: (change: Partial<Line>) => void;
  onRemove: () => void;
}) {
  const intl = useIntl();
  const chosen = variants.find((variant) => variant.id === line.variantId);
  const free = useFreeNow(
    line.variantId,
    chosen?.productId ?? '',
    chosen?.sku ?? line.sku,
  );
  const read = readQuantity(line.quantity);
  const over = free && read.value && isMore(read.value, free.free);
  const figures = useMemo(
    () =>
      onHand &&
      new Map([...onHand].map(([id, item]) => [id, item.onHand] as const)),
    [onHand],
  );
  // On hand but not usable, said once the item is chosen (S33a).
  const notUsable = onHand?.get(line.variantId)?.notUsable ?? '0';

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: '1fr 9rem 9rem auto' },
        gap: 2,
        alignItems: 'start',
      }}
    >
      <VariantPicker
        id={itemId(line.key)}
        label={intl.formatMessage({
          id: 'inventory.item',
          defaultMessage: 'Item',
        })}
        options={variants}
        loading={!variantsAnswered}
        failed={variantsFailed}
        onHand={figures ?? undefined}
        value={line.variantId}
        readOnly={holdsHistory}
        onChange={(next) => {
          const chosen = variants.find((variant) => variant.id === next);
          // A lot asked for is the item's: another item asks for none.
          onChange({
            variantId: next,
            sku: chosen?.sku ?? '',
            ...(next !== line.variantId && { askedLot: null }),
          });
        }}
        required
        error={!!itemError}
        helperText={itemError}
      />
      <Stack spacing={0.5}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage({
            id: 'loans.freeNow',
            defaultMessage: 'Free now',
          })}
        </Typography>
        <Typography>
          {free ? displayWithUnit(free.free, free.unit, intl) : NO_VALUE}
        </Typography>
      </Stack>
      <TextField
        id={quantityId(line.key)}
        label={intl.formatMessage({
          id: 'inventory.quantity',
          defaultMessage: 'Quantity',
        })}
        required
        value={line.quantity}
        onChange={(event) => onChange({ quantity: event.target.value })}
        error={!!quantityError}
        helperText={quantityError}
        slotProps={{
          htmlInput: {
            inputMode: 'decimal',
            maxLength: 19,
            'aria-describedby': over
              ? `${quantityId(line.key)}-over`
              : undefined,
          },
        }}
      />
      <Box>
        {removable && (
          <IconButton
            aria-label={intl.formatMessage(
              {
                id: 'loans.lend.removeItem',
                defaultMessage: 'Remove {item}',
              },
              {
                item:
                  line.sku ||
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
          sx={{ gridColumn: '1 / -1', color: 'text.secondary' }}
        >
          {intl.formatMessage(
            {
              id: 'loans.lineHoldsHistory',
              defaultMessage:
                '{item} can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.',
            },
            { item: <Reference>{line.sku}</Reference> },
          )}
        </Typography>
      )}
      {line.variantId && !isZero(notUsable) && (
        <Typography
          variant="body2"
          sx={{ gridColumn: '1 / -1', color: 'text.secondary' }}
        >
          {intl.formatMessage(
            {
              id: 'loans.lend.notUsable',
              defaultMessage:
                '{count} more on hand but not usable: expired, or at a place not available.',
            },
            { count: displayQuantity(notUsable) },
          )}
        </Typography>
      )}
      {line.variantId && free && !isZero(free.held) && (
        // Why less is free than is on hand (review 43's 15, K31).
        <Typography
          variant="body2"
          sx={{ gridColumn: '1 / -1', color: 'text.secondary' }}
        >
          {intl.formatMessage(
            {
              id: 'loans.lend.heldForOrders',
              defaultMessage:
                '{held} {held, select, 1 {is} other {are}} held for confirmed orders, so {held, select, 1 {it is} other {they are}} not free.',
            },
            { held: displayQuantity(free.held) },
          )}
        </Typography>
      )}
      {line.askedLot && (
        <Stack
          direction="row"
          spacing={1}
          sx={{ gridColumn: '1 / -1', alignItems: 'center' }}
        >
          <Typography id={askedId(line.key)}>
            {intl.formatMessage(
              {
                id: 'loans.lend.askedLot',
                defaultMessage: 'Asked for: lot {lot}',
              },
              { lot: <Reference>{line.askedLot.code}</Reference> },
            )}
          </Typography>
          <Button
            variant="text"
            aria-describedby={askedId(line.key)}
            onClick={() => onChange({ askedLot: null })}
          >
            {intl.formatMessage({
              id: 'loans.lend.askedLot.remove',
              defaultMessage: 'Remove',
            })}
          </Button>
        </Stack>
      )}
      {over && free && (
        <Alert
          id={`${quantityId(line.key)}-over`}
          severity="warning"
          sx={{ gridColumn: '1 / -1' }}
        >
          {intl.formatMessage(
            {
              id: 'loans.lend.moreThanFree',
              defaultMessage:
                'Only {free} of {sku} are free now. It can still be raised: what is on the shelf at hand-over decides.',
            },
            {
              free: displayWithUnit(free.free, free.unit, intl),
              sku: <Reference>{line.sku}</Reference>,
            },
          )}
        </Alert>
      )}
    </Box>
  );
}

/**
 * What is on hand of each item at places of our own, and what of it is
 * not usable, by its id (ADR-099, S33a): one read for every line's list;
 * none until it answers, the lists saying each item's type meanwhile.
 */
function useItemsOnHand(): ReadonlyMap<string, LentItemOnHand> | null {
  const { data } = useResource<LentItemsOnHand>('/lent-records/items-on-hand');
  return useMemo(
    () =>
      data &&
      new Map(data.items.map((item) => [item.variantId, item] as const)),
    [data],
  );
}

/**
 * What of an item is free now (R2), as Stock's Free reads it: usable less
 * what confirmed sales hold, the server's own figure (ADR-055). Asked by
 * its code within its product, so a product of more than 100 codes still
 * answers it; where the answer does not reach it and more follow, it is
 * not known, never "0 free" (review 54). None of it stocked, the whole
 * answer read, reads as none free.
 */
function useFreeNow(
  variantId: string,
  productId: string,
  sku: string,
): { free: string; held: string; unit: string } | null {
  const { data } = useResource<StockCodePage>(
    variantId && productId
      ? withQuery('/stock/by-code', {
          productId,
          ...(sku && { search: sku }),
          limit: '100',
        })
      : null,
  );
  if (!data) return null;
  const row = data.entries.find((entry) => entry.variantId === variantId);
  if (row) return { free: row.free, held: row.held, unit: row.unitOfMeasure };
  return data.nextCursor ? null : { free: '0', held: '0', unit: '' };
}
