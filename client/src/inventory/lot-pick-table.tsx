import {
  Alert,
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { IssuePlanLot } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { ExpiryChip } from '../components/expiry-chip';
import { LotLink } from '../components/lot-link';
import { Reference } from '../components/reference';
import { displayQuantity, NO_VALUE } from '../lib/format';
import { TO_RETURN_TO_SUPPLIER } from '../supplier-returns/to-return-to-supplier';
import { paletteOf } from '../theme/palette-of';
import { rem } from '../theme/rem';

/**
 * The Lot column held in view on a phone, where the table is wider than
 * the dialog and scrolls (review 2), so two lots never look alike while
 * a quantity is typed. The other columns pass under it: a body cell is
 * the panel's colour, the head keeps its own, and a line marks its edge.
 * Not cards: the table stays one table at every width.
 */
const lotPinned = (ground: 'head' | 'paper') => (theme: Theme) => {
  const palette = paletteOf(theme);
  return {
    [theme.breakpoints.only('xs')]: {
      position: 'sticky',
      left: 0,
      zIndex: 1,
      ...(ground === 'paper' && {
        backgroundColor: palette.background.paper,
      }),
      // MUI's own theme, which a component test renders with, has no
      // surface tokens.
      ...('surface' in palette && {
        boxShadow: `inset -1px 0 0 ${palette.surface.edge}`,
      }),
    },
  };
};

/**
 * What the table reads of a lot: Ship's preview and Release's plan alike;
 * Ship's alone says whether it is short of the customer's days (2a). Ship
 * back's shelves (ADR-098, R3) are piles, an item without lots among them,
 * with no lot and an expiry it does not know the kind of.
 */
type PickableLot = Pick<IssuePlanLot, 'expiresAt' | 'onHand' | 'expired'> & {
  lotId: string | null;
  code: string | null;
  expiry: IssuePlanLot['expiry'] | null;
  shortDated?: boolean;
};

/**
 * Choose lots, as Ship and Release both draw it (#282): a line's lots, each
 * a link to its trace, with its expiry, what is on hand and a field for how
 * much to take; the action's column and each field's name are the
 * caller's. An expired lot is listed so it is seen, "Expired N days ago",
 * takes no quantity, and the line under the table says why and what to do
 * (ADR-097, R3). Whether a lot has expired is the server's `expired`, never
 * a day count of the screen's own, so the dialog and what the server takes
 * cannot disagree. A lot with fewer days left than the customer needs,
 * the server's `shortDated`, says so under its expiry and may still be
 * taken (2a, A8).
 *
 * Ship back takes an expired lot, its way out (ADR-098, R3): with
 * `takesExpired` it has a field like any other and no line says it cannot
 * go. Piles of an item without lots, Ship back's alone, draw no Lot and no
 * Expires column.
 */
export function LotPickTable<L extends PickableLot>({
  lots,
  keyOf,
  shelf,
  values,
  onChange,
  column,
  held,
  fieldLabel,
  focusFirst = false,
  minDaysLeft = null,
  takesExpired = false,
  errors = {},
  idOf,
}: {
  lots: L[];
  /** What a lot's quantity is kept under: its id, or its id and shelf. */
  keyOf: (lot: L) => string;
  /** Each lot's shelf, a column of its own, from a whole site (R4). */
  shelf?: (lot: L) => ReactNode;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  /** The action's column: Ship, Use. */
  column: string;
  /**
   * What the lot's figure is, where it is not what is on hand: Report
   * sold's Still with them, at a store (ADR-099, amended, R4).
   */
  held?: string;
  /**
   * Each field's name to a screen reader, from its lot: "Use from lot
   * L-0412", or with its shelf where one lot sits on two, "Ship from lot
   * F-2609, Shelf 1-A", so no two fields share a name.
   */
  fieldLabel: (lot: L) => string;
  /** The first lot that may be taken has focus as the table opens. */
  focusFirst?: boolean;
  /** The customer's minimum shelf life, for a sale's lots (2a). */
  minDaysLeft?: number | null;
  /** An expired lot may be taken: Ship back's (ADR-098, R3). */
  takesExpired?: boolean;
  /**
   * A field's refusal, by its key, said at the field (the design
   * language's "Refusals at their field"); `idOf` names the field so the
   * caller can put the focus on the first refused.
   */
  errors?: Record<string, string>;
  idOf?: (lot: L) => string;
}) {
  const intl = useIntl();
  const mayReturn = useCan()('orders.update');
  const firstOpen = lots.find((lot) => takesExpired || !lot.expired);
  // Said once for a lot, though it sits on two shelves of a site.
  const expired = takesExpired
    ? []
    : lots.filter(
        (lot, index) =>
          lot.expired &&
          lots.findIndex((each) => each.lotId === lot.lotId) === index,
      );
  // An item without lots: its shelves alone.
  const lotless = lots.every((lot) => lot.lotId === null);

  return (
    <>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              {!lotless && (
                <TableCell sx={lotPinned('head')}>
                  {intl.formatMessage({
                    id: 'inventory.lot',
                    defaultMessage: 'Lot',
                  })}
                </TableCell>
              )}
              {shelf && (
                <TableCell>
                  {intl.formatMessage({
                    id: 'orders.ship.shelf',
                    defaultMessage: 'Shelf',
                  })}
                </TableCell>
              )}
              {!lotless && (
                <TableCell>
                  {intl.formatMessage({
                    id: 'inventory.lot.expires',
                    defaultMessage: 'Expires',
                  })}
                </TableCell>
              )}
              <TableCell align="right">
                {held ??
                  intl.formatMessage({
                    id: 'common.onHand',
                    defaultMessage: 'On hand',
                  })}
              </TableCell>
              <TableCell align="right">{column}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {lots.map((lot) => (
              <TableRow key={keyOf(lot)}>
                {!lotless && (
                  <TableCell sx={lotPinned('paper')}>
                    {lot.lotId && lot.code ? (
                      <LotLink id={lot.lotId} code={lot.code} />
                    ) : (
                      NO_VALUE
                    )}
                  </TableCell>
                )}
                {shelf && <TableCell>{shelf(lot)}</TableCell>}
                {!lotless && (
                  <TableCell>
                    <ExpiryChip expiresAt={lot.expiresAt} expiry={lot.expiry} />
                    {lot.shortDated && minDaysLeft !== null && (
                      <Typography
                        variant="caption"
                        component="div"
                        sx={{ color: 'text.secondary' }}
                      >
                        {intl.formatMessage(
                          {
                            id: 'orders.ship.fewerDaysLeft',
                            defaultMessage:
                              'Fewer than {days, plural, one {# day} other {# days}} left',
                          },
                          { days: minDaysLeft },
                        )}
                      </Typography>
                    )}
                  </TableCell>
                )}
                <TableCell align="right">
                  {displayQuantity(lot.onHand)}
                </TableCell>
                <TableCell align="right" sx={{ width: rem(140) }}>
                  {/* Listed so it is seen, never taken (ADR-097, R3), but
                      by Ship back, its way out (ADR-098, R3). */}
                  {lot.expired && !takesExpired ? (
                    NO_VALUE
                  ) : (
                    <TextField
                      size="small"
                      id={idOf?.(lot)}
                      autoFocus={focusFirst && lot === firstOpen}
                      error={!!errors[keyOf(lot)]}
                      helperText={errors[keyOf(lot)]}
                      value={values[keyOf(lot)] ?? ''}
                      onChange={(event) =>
                        onChange(keyOf(lot), event.target.value)
                      }
                      slotProps={{
                        htmlInput: {
                          inputMode: 'decimal',
                          maxLength: 19,
                          'aria-label': fieldLabel(lot),
                        },
                      }}
                      // Room for 12000.0000 at any text size; a narrow
                      // table scrolls in its box rather than squeezing the
                      // field.
                      sx={{ minWidth: rem(120) }}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {expired.map((lot) => (
        <Alert key={lot.lotId ?? ''} severity="warning">
          {/* Sending it back is orders.update's: a role without it is told
              whom it is for, never offered a link it would be refused at
              (the design language's "A main action the role cannot use"). */}
          {!mayReturn
            ? intl.formatMessage(
                {
                  id: 'orders.ship.lotExpiredAsk',
                  defaultMessage:
                    '{code} has expired, so it cannot ship or go into a run. Write it off on Inventory with Correct the count, or ask whoever may change orders to send it back to its supplier.',
                },
                { code: <Reference>{lot.code}</Reference> },
              )
            : intl.formatMessage(
                {
                  id: 'orders.ship.lotExpired',
                  defaultMessage:
                    '{code} has expired, so it cannot ship or go into a run. Write it off on Inventory with Correct the count, or <link>send it back to its supplier</link>.',
                },
                {
                  code: <Reference>{lot.code}</Reference>,
                  // The lot's page, focus on Return to supplier… (ADR-098, R9).
                  link: (chunks: ReactNode[]) => (
                    <Link
                      component={RouterLink}
                      to={`/lots/${lot.lotId}`}
                      state={TO_RETURN_TO_SUPPLIER}
                      underline="always"
                    >
                      {chunks}
                    </Link>
                  ),
                },
              )}
        </Alert>
      ))}
    </>
  );
}
