import {
  Alert,
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, Fragment, type ReactNode, useState } from 'react';
import { useIntl } from 'react-intl';

import type {
  RecordSupplierAnswerDto,
  SupplierCreditDto,
  SupplierReturnDetail,
  SupplierReturnLine,
} from '../api/types.gen';
import { CurrencyField } from '../components/currency-field';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import type {
  SupplierCreditKind,
  SupplierReturnAnswer,
} from '../lib/api-names';
import { toScaled } from '../lib/decimal';
import {
  displayQuantity,
  formatMoney,
  NO_VALUE,
  toApiDecimal,
} from '../lib/format';
import { organizationToday } from '../lib/time-zone';
import { useSubmit } from '../lib/use-submit';
import { rem } from '../theme/rem';
import { ItemNameCode } from './raise-parts';
import { leavesPurchaseWaiting } from './replacement';
import { StillExpectedLine } from './replacement-lines';
import { answerLabel, ANSWERS, CREDIT_KINDS, creditKindLabel } from './words';

/** How the credit came in one currency, as it is typed. */
interface CreditDraft {
  kind: SupplierCreditKind;
  reference: string;
  creditDate: string;
  amount: string;
  /** The line's own, or typed where no line saying Credit has a price. */
  currency: string;
  note: string;
}

/**
 * The one credit whose currency is typed: where every line saying Credit
 * has no price, none names a currency, and the server takes one in any.
 */
const TYPED = '';

type CreditField = keyof CreditDraft;

/** In the order the form draws them, so the first refused is focused. */
const CHECKED: CreditField[] = ['creditDate', 'amount', 'currency'];

const fieldId = (key: string, field: CreditField) =>
  `answer-credit-${key || 'typed'}-${field}`;

/**
 * The credits the answers chosen ask for (R5, 13a): one for each currency
 * a line saying Credit is priced in, by the lines' order; or, where no
 * such line has a price, one whose currency is typed; none where no line
 * says Credit.
 */
function creditKeys(
  lines: SupplierReturnLine[],
  answers: Record<string, SupplierReturnAnswer>,
): string[] {
  const crediting = lines.filter((line) => answers[line.id] === 'credit');
  const currencies = [
    ...new Set(
      crediting.flatMap((line) => (line.currency ? [line.currency] : [])),
    ),
  ];
  if (currencies.length > 0) return currencies;
  return crediting.length > 0 ? [TYPED] : [];
}

/**
 * Record the supplier's answer… (ADR-098, R5; the fourth board), on a
 * return waiting for its supplier: each line's answer, Credit, Replace or
 * Nothing, proposed as it was asked; and for the lines that say Credit,
 * how the credit came in each currency, their reference, its date, its
 * amount before tax and why it differs. Saved whole, the return closes.
 *
 * What was expected is the server's figure, never added up here (ADR-055):
 * each line's amount, and the return's credit expected while the answers
 * are the ones it counted, or the one line saying Credit in a currency.
 * The typed amount is compared with it exactly, to say in amber that it
 * is less or more; how much is the page's once saved, from the server.
 * Under a line shipped back to be replaced, an answer other than Replace
 * says in amber that its purchase still expects the replacement (S19a).
 *
 * Opened only for whoever may change orders, who may see prices (ADR-080).
 * Keyed by the page on opening, so it starts from the return each time.
 */
export function SupplierAnswerDialog({
  open,
  supplierReturn,
  onClose,
  onAnswered,
}: {
  open: boolean;
  supplierReturn: SupplierReturnDetail;
  onClose: () => void;
  onAnswered: () => Promise<void>;
}) {
  const intl = useIntl();
  const { lines } = supplierReturn;
  const [answers, setAnswers] = useState<Record<string, SupplierReturnAnswer>>(
    () =>
      Object.fromEntries(
        lines.map((line) => [line.id, line.answer ?? line.answerWanted]),
      ),
  );
  const [drafts, setDrafts] = useState<Record<string, CreditDraft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [today] = useState(organizationToday);

  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onAnswered();
    },
    {
      success: intl.formatMessage(
        {
          id: 'supplierReturns.answer.saved',
          defaultMessage: 'Answer recorded. {number} is closed.',
        },
        { number: supplierReturn.number },
      ),
    },
  );

  const keys = creditKeys(lines, answers);

  /** A credit not yet touched: a credit note, dated today, its currency. */
  function fresh(key: string): CreditDraft {
    return {
      kind: 'credit_note',
      reference: '',
      creditDate: today,
      amount: '',
      // The organization's, the value that left being in it, to change.
      currency:
        key === TYPED ? (supplierReturn.valueLeft?.currency ?? '') : key,
      note: '',
    };
  }

  const draftOf = (key: string) => drafts[key] ?? fresh(key);

  function change(key: string, next: Partial<CreditDraft>) {
    setDrafts((all) => ({
      ...all,
      [key]: { ...(all[key] ?? fresh(key)), ...next },
    }));
    // A field's refusal goes as it changes.
    setErrors((all) =>
      Object.fromEntries(
        Object.entries(all).filter(
          ([id]) =>
            !Object.keys(next).some(
              (field) => id === fieldId(key, field as CreditField),
            ),
        ),
      ),
    );
  }

  /**
   * The credit expected in a currency, as the server sent it: the return's
   * own figure while every answer is the one it counted, the answer wanted
   * until one is recorded; otherwise the one line saying Credit in it.
   * Null where neither holds, nothing being added up here.
   */
  function expectedIn(currency: string): string | null {
    const counted = lines.every(
      (line) => answers[line.id] === (line.answer ?? line.answerWanted),
    );
    if (counted) {
      return (
        supplierReturn.creditExpected?.find(
          (money) => money.currency === currency,
        )?.amount ?? null
      );
    }
    const crediting = lines.filter(
      (line) => answers[line.id] === 'credit' && line.currency === currency,
    );
    return crediting.length === 1 ? (crediting[0]!.amount ?? null) : null;
  }

  function close() {
    reset();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const credits: SupplierCreditDto[] = [];
    for (const key of keys) {
      const draft = draftOf(key);
      const amount = toApiDecimal(draft.amount);
      if (!draft.creditDate) {
        found[fieldId(key, 'creditDate')] = intl.formatMessage({
          id: 'supplierReturns.answer.dateMissing',
          defaultMessage: 'Give the day the credit came, such as 2026-12-17.',
        });
      }
      if (
        draft.amount.trim() === '' ||
        amount === null ||
        toScaled(amount) === null
      ) {
        found[fieldId(key, 'amount')] = intl.formatMessage({
          id: 'supplierReturns.answer.amountInvalid',
          defaultMessage:
            'Type the amount they credited, before tax, as a number such as 45.40.',
        });
      }
      if (!/^[A-Z]{3}$/.test(draft.currency)) {
        found[fieldId(key, 'currency')] = intl.formatMessage({
          id: 'supplierReturns.answer.currencyMissing',
          defaultMessage: 'Give the credit’s currency, such as CAD.',
        });
      }
      credits.push({
        currency: draft.currency,
        kind: draft.kind,
        ...(draft.reference.trim() && { reference: draft.reference.trim() }),
        creditDate: draft.creditDate,
        amount: amount ?? '',
        ...(draft.note.trim() && { note: draft.note.trim() }),
      });
    }
    setErrors(found);
    const first = keys
      .flatMap((key) => CHECKED.map((field) => fieldId(key, field)))
      .find((id) => found[id]);
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }

    const body: RecordSupplierAnswerDto = {
      lines: lines.map((line) => ({
        lineId: line.id,
        answer: answers[line.id]!,
      })),
      ...(credits.length > 0 && { credits }),
    };
    void submit(() =>
      api(`/supplier-returns/${supplierReturn.id}/answer`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    );
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            {
              id: 'supplierReturns.answer.title',
              defaultMessage: 'Record the supplier’s answer · {number}',
            },
            { number: <Reference>{supplierReturn.number}</Reference> },
          )}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2.5}>
            <DialogContentText>
              {intl.formatMessage(
                {
                  id: 'supplierReturns.answer.intro',
                  defaultMessage:
                    '{supplier}. What they agreed, for each line.',
                },
                { supplier: supplierReturn.partnerName },
              )}
            </DialogContentText>

            {error && <FormError message={error} />}

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>
                      {intl.formatMessage({
                        id: 'inventory.item',
                        defaultMessage: 'Item',
                      })}
                    </TableCell>
                    <TableCell align="right">
                      {intl.formatMessage({
                        id: 'supplierReturns.shippedBack',
                        defaultMessage: 'Shipped back',
                      })}
                    </TableCell>
                    <TableCell>
                      {intl.formatMessage({
                        id: 'supplierReturns.answerColumn',
                        defaultMessage: 'Answer',
                      })}
                    </TableCell>
                    <TableCell align="right">
                      {intl.formatMessage({
                        id: 'supplierReturns.answer.expected',
                        defaultMessage: 'Expected',
                      })}
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lines.map((line, index) => (
                    <Fragment key={line.id}>
                      <TableRow
                        sx={
                          leavesPurchaseWaiting(line, answers[line.id]!)
                            ? { '& > td': { borderBottom: 0 } }
                            : undefined
                        }
                      >
                        <TableCell>
                          <ItemNameCode
                            name={line.description}
                            code={line.sku}
                          />
                        </TableCell>
                        <TableCell align="right">
                          {displayQuantity(line.quantity)}
                        </TableCell>
                        <TableCell sx={{ minWidth: rem(140) }}>
                          <TextField
                            select
                            size="small"
                            fullWidth
                            // The first answer, where the dialog begins
                            // (ADR-098's table, row 11).
                            autoFocus={index === 0}
                            value={answers[line.id]}
                            onChange={(event) =>
                              setAnswers((all) => ({
                                ...all,
                                [line.id]: event.target
                                  .value as SupplierReturnAnswer,
                              }))
                            }
                            slotProps={{
                              htmlInput: {
                                'aria-label': intl.formatMessage(
                                  {
                                    id: 'supplierReturns.answer.lineAnswer',
                                    defaultMessage: 'Answer, {item}',
                                  },
                                  { item: line.sku },
                                ),
                              },
                            }}
                          >
                            {ANSWERS.map((answer) => (
                              <MenuItem key={answer} value={answer}>
                                {answerLabel(answer)}
                              </MenuItem>
                            ))}
                          </TextField>
                        </TableCell>
                        <TableCell align="right">
                          <LineExpected
                            line={line}
                            answer={answers[line.id]!}
                          />
                        </TableCell>
                      </TableRow>
                      {/* Shipped back to be replaced, answered otherwise: the
                        purchase still waits, said and never holding back
                        the save (S19a). */}
                      {leavesPurchaseWaiting(line, answers[line.id]!) && (
                        <TableRow>
                          <TableCell colSpan={4}>
                            <StillExpectedLine
                              supplierReturn={supplierReturn}
                              line={line}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            {keys.map((key) => (
              <CreditFields
                key={key || 'typed'}
                creditKey={key}
                draft={draftOf(key)}
                several={keys.length > 1}
                expected={key === TYPED ? null : expectedIn(key)}
                errors={errors}
                onChange={(next) => change(key, next)}
              />
            ))}
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'supplierReturns.answer.save',
            defaultMessage: 'Save the answer',
          })}
          pendingLabel={intl.formatMessage({
            id: 'common.saving',
            defaultMessage: 'Saving…',
          })}
        />
      </form>
    </Dialog>
  );
}

/**
 * What a line expects of the supplier, by the answer chosen: for Credit
 * its amount as the server sent it, for Replace its quantity to come
 * again, for Nothing nothing.
 */
function LineExpected({
  line,
  answer,
}: {
  line: SupplierReturnLine;
  answer: SupplierReturnAnswer;
}) {
  const intl = useIntl();
  if (answer === 'credit' && line.amount) {
    return <>{formatMoney(line.amount, line.currency ?? null)}</>;
  }
  if (answer === 'replace') {
    return (
      <>
        {intl.formatMessage(
          {
            id: 'supplierReturns.answer.toComeAgain',
            defaultMessage: '{quantity} to come again',
          },
          { quantity: displayQuantity(line.quantity) },
        )}
      </>
    );
  }
  return <>{NO_VALUE}</>;
}

/**
 * How the credit came in one currency (13a): a credit note, a refund or
 * an amount taken off their invoice, their reference, its date, its amount
 * before tax in the line's own currency, and why it differs; in amber
 * where the amount typed is less or more than the server expected.
 */
function CreditFields({
  creditKey,
  draft,
  several,
  expected,
  errors,
  onChange,
}: {
  creditKey: string;
  draft: CreditDraft;
  /** More than one currency: each named above its fields. */
  several: boolean;
  /** The server's figure in its currency; null where it is not known. */
  expected: string | null;
  errors: Record<string, string>;
  onChange: (next: Partial<CreditDraft>) => void;
}) {
  const intl = useIntl();
  const id = (field: CreditField) => fieldId(creditKey, field);
  const typed = creditKey === TYPED;
  const named = intl.formatMessage(
    {
      id: 'supplierReturns.answer.creditIn',
      defaultMessage: 'Credit in {currency}',
    },
    { currency: draft.currency },
  );

  // Compared exactly, nothing subtracted (ADR-025, ADR-055).
  const amount = toApiDecimal(draft.amount);
  const given =
    draft.amount.trim() === '' || amount === null ? null : toScaled(amount);
  const wanted = expected === null ? null : toScaled(expected);
  const differs =
    given === null || wanted === null || given === wanted
      ? null
      : given < wanted
        ? 'less'
        : 'more';
  const expectedMoney =
    expected === null ? null : formatMoney(expected, draft.currency);

  return (
    <Stack
      spacing={2}
      role="group"
      aria-label={
        typed
          ? intl.formatMessage({
              id: 'supplierReturns.credit.label',
              defaultMessage: 'Credit',
            })
          : named
      }
    >
      {several && (
        <Typography component="h3" variant="body1" sx={{ fontWeight: 600 }}>
          {named}
        </Typography>
      )}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField
          id={id('kind')}
          select
          fullWidth
          label={intl.formatMessage({
            id: 'supplierReturns.answer.kind',
            defaultMessage: 'How the credit came',
          })}
          value={draft.kind}
          onChange={(event) =>
            onChange({ kind: event.target.value as SupplierCreditKind })
          }
          helperText={intl.formatMessage({
            id: 'supplierReturns.answer.kind.help',
            defaultMessage: 'Credit note, Refund, or Taken off their invoice',
          })}
        >
          {CREDIT_KINDS.map((kind) => (
            <MenuItem key={kind} value={kind}>
              {creditKindLabel(kind)}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          id={id('reference')}
          fullWidth
          label={intl.formatMessage({
            id: 'orders.theirReference',
            defaultMessage: 'Their reference',
          })}
          value={draft.reference}
          onChange={(event) => onChange({ reference: event.target.value })}
          helperText={intl.formatMessage({
            id: 'supplierReturns.answer.reference.help',
            defaultMessage:
              'The number on their credit note, refund or invoice',
          })}
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
      </Stack>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField
          id={id('creditDate')}
          type="date"
          required
          fullWidth
          label={intl.formatMessage({
            id: 'invoices.date',
            defaultMessage: 'Date',
          })}
          value={draft.creditDate}
          onChange={(event) => onChange({ creditDate: event.target.value })}
          error={!!errors[id('creditDate')]}
          helperText={errors[id('creditDate')]}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          id={id('amount')}
          required
          fullWidth
          label={intl.formatMessage({
            id: 'supplierReturns.answer.amount',
            defaultMessage: 'Amount, before tax',
          })}
          value={draft.amount}
          onChange={(event) => onChange({ amount: event.target.value })}
          error={!!errors[id('amount')]}
          helperText={
            errors[id('amount')] ??
            (expectedMoney &&
              intl.formatMessage(
                {
                  id: 'supplierReturns.answer.amount.help',
                  defaultMessage: 'Expected {expected}',
                },
                { expected: expectedMoney },
              ))
          }
          slotProps={{ htmlInput: { inputMode: 'decimal' } }}
        />
        <CurrencyField
          id={id('currency')}
          fullWidth
          disabled={!typed}
          required={typed}
          value={draft.currency}
          onChange={(currency) => onChange({ currency })}
          error={!!errors[id('currency')]}
          helperText={
            errors[id('currency')] ??
            (typed
              ? intl.formatMessage({
                  id: 'supplierReturns.answer.currency.typed',
                  defaultMessage: 'The credit’s currency, such as CAD',
                })
              : intl.formatMessage({
                  id: 'supplierReturns.answer.currency.help',
                  defaultMessage: 'The line’s own',
                }))
          }
        />
      </Stack>

      {differs && expectedMoney && (
        <Alert severity="warning">
          {/* The amount typed against the server's figure (13a). */}
          {intl.formatMessage(
            {
              id: 'supplierReturns.answer.differs',
              defaultMessage:
                '{differs, select, less {<b>Less than expected.</b>} other {<b>More than expected.</b>}} Expected {expected}.',
            },
            {
              b: (chunks: ReactNode[]) => <strong>{chunks}</strong>,
              differs,
              expected: expectedMoney,
            },
          )}
        </Alert>
      )}

      <TextField
        id={id('note')}
        fullWidth
        multiline
        label={intl.formatMessage({
          id: 'supplierReturns.answer.why',
          defaultMessage: 'Why it differs',
        })}
        value={draft.note}
        onChange={(event) => onChange({ note: event.target.value })}
        helperText={intl.formatMessage({
          id: 'supplierReturns.shipBack.optional',
          defaultMessage: 'Optional',
        })}
        slotProps={{ htmlInput: { maxLength: 1000 } }}
      />
    </Stack>
  );
}
