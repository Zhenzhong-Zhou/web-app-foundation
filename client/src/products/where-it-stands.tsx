import {
  Box,
  Button,
  Link,
  Paper,
  Skeleton,
  Stack,
  type SxProps,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  type Theme,
  Typography,
} from '@mui/material';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  CodeStanding,
  ProductDetail,
  ProductStock,
  StockPile,
  Variant,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { ExpiryChip } from '../components/expiry-chip';
import { ListError } from '../components/list-error';
import { LotLink } from '../components/lot-link';
import { Reference } from '../components/reference';
import { TableOrCards } from '../components/table-or-cards';
import type { MovementColumns } from '../inventory/describe-movement';
import { EditLotDialog } from '../inventory/edit-lot-dialog';
import { SupplierLotLine } from '../inventory/lot-marks';
import { type MoveMode, MoveStockDialog } from '../inventory/move-stock-dialog';
import { MoveToLotDialog } from '../inventory/move-to-lot-dialog';
import {
  MovementCard,
  MovementCells,
  MovementHeads,
  MovementWhen,
} from '../inventory/movement-cells';
import { MOVEMENT_HEADINGS } from '../inventory/movement-reasons';
import { movementsPath } from '../inventory/movements-path';
import { notUsableWhy } from '../inventory/not-usable';
import { PlacePath } from '../inventory/place-path';
import { PlacesHidden } from '../inventory/places-hidden';
import {
  type ReorderOpening,
  ReorderPointDialog,
} from '../inventory/reorder-point-dialog';
import { fieldQuantity } from '../inventory/reorder-points';
import { LeftLine, ReorderStatusChip } from '../inventory/reorder-status';
import { StockActions } from '../inventory/stock-actions';
import { whenRange } from '../lib/date-range';
import { isZero } from '../lib/decimal';
import { displayQuantity, formatDay, NO_VALUE, SEPARATOR } from '../lib/format';
import { HIDDEN } from '../lib/hidden';
import { OFFER_BACK } from '../lib/offer-back';
import { openDialog } from '../lib/open-dialog';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useLocations } from '../lib/use-locations';
import { useResource } from '../lib/use-resource';
import { wholeOnFocus } from '../lib/whole-on-focus';
import { withHolder } from '../loans/lent-on';
import { LentOnLine, TakeItBackFirst } from '../loans/lent-on-line';
import { leavesOf } from '../locations/tree';
import { fillState } from '../orders/order-fill';
import { CreateRunDialog } from '../production/create-run-dialog';
import { BIG_FIGURE } from '../theme/figure';
import { rem } from '../theme/rem';
import { NO_RECEIVE } from './receive-line';
import { displayWithUnit } from './units';

/** The part of Where it stands a link opens: Stock's rows and Items'. */
const PARTS = ['#stock', '#held'] as const;

/** A main action the role cannot use: whom to ask (the design language). */
const NO_BUY = defineMessages({
  ask: {
    id: 'products.stock.buyAsk',
    defaultMessage:
      'Your role does not include buying. To do more, ask {names}.',
  },
  none: {
    id: 'products.stock.buyNone',
    defaultMessage: 'Your role does not include buying.',
  },
});

const NO_MAKE = defineMessages({
  ask: {
    id: 'products.stock.makeAsk',
    defaultMessage:
      'Your role does not include planning runs. To do more, ask {names}.',
  },
  none: {
    id: 'products.stock.makeNone',
    defaultMessage: 'Your role does not include planning runs.',
  },
});

const NO_POINT = defineMessages({
  ask: {
    id: 'products.stock.pointAsk',
    defaultMessage:
      'Your role does not include setting reorder points. To do more, ask {names}.',
  },
  none: {
    id: 'products.stock.pointNone',
    defaultMessage: 'Your role does not include setting reorder points.',
  },
});

const WORDS = defineMessages({
  title: { id: 'products.stock.title', defaultMessage: 'Where it stands' },
  onHand: { id: 'common.onHand', defaultMessage: 'On hand' },
  free: { id: 'inventory.stock.free', defaultMessage: 'Free' },
  held: { id: 'inventory.stock.held', defaultMessage: 'Held' },
  coming: { id: 'inventory.stock.coming', defaultMessage: 'Coming' },
  left: { id: 'products.stock.left', defaultMessage: 'Left' },
  place: { id: 'inventory.location', defaultMessage: 'Location' },
  lot: { id: 'inventory.lot', defaultMessage: 'Lot' },
  expires: { id: 'products.stock.expires', defaultMessage: 'Expires' },
  actions: { id: 'common.actions', defaultMessage: 'Actions' },
});

/**
 * Where it stands (ADR-093, R8): the item's page's first section under
 * its title, for a reader with stock.view. Per code, the low first, as
 * the server orders them: its status and "10 left · reorder at 36"; On
 * hand with what is not usable and why; Free; Held with its orders; Coming
 * with its purchases and runs; Left with its sum in words; By place and
 * lot; and its latest movements, with All movements of it. Each part is
 * drawn only when the answer has it, since the server leaves out what
 * the reader may not see (ADR-080); each action
 * by its own permission, a main action the role cannot use naming whom to
 * ask. `#stock` and `#held` in the address put focus on the section, or
 * on Held, as Stock's "10 left" and "20 short" open it. A code not
 * tracked by lot ends with a line that offers Start tracking lots… to
 * whoever may start it (ADR-094, T3).
 */
export function WhereItStands({
  product,
  onStartTracking,
}: {
  product: ProductDetail;
  /**
   * Start tracking lots… for a code not tracked: given as the Variants
   * table's button is, to whoever may change items and correct counts,
   * never for equipment.
   */
  onStartTracking?: (variant: Variant) => void;
}) {
  const can = useCan();
  if (!can('stock.view')) return null;
  return <Standing product={product} onStartTracking={onStartTracking} />;
}

function Standing({
  product,
  onStartTracking,
}: {
  product: ProductDetail;
  onStartTracking?: (variant: Variant) => void;
}) {
  const intl = useIntl();
  const can = useCan();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { data, error, loading, reload } = useResource<ProductStock>(
    `/products/${product.id}/stock`,
  );
  const showSkeleton = useDelayedFlag(loading);
  const [opening, setOpening] = useState<ReorderOpening | null>(null);
  const [planning, setPlanning] = useState<CodeStanding | null>(null);
  const [moving, setMoving] = useState<{
    mode: MoveMode;
    row: StockPile;
  } | null>(null);
  const [editingLot, setEditingLot] = useState<StockPile | null>(null);
  const [movingToLot, setMovingToLot] = useState<StockPile | null>(null);
  // The places read once a lot's Move, Ship out, Send sample or Correct
  // the count first opens, then kept, never on a visit that moves nothing
  // (review 47); the dialog waits for their answer.
  const [movedOnce, setMovedOnce] = useState(false);
  const { locations, answered: placesAnswered } = useLocations(
    movedOnce && can('locations.view'),
  );

  const codes = (data?.codes ?? []).filter(
    (code) =>
      code.isActive ||
      !isZero(code.onHand) ||
      !isZero(code.coming) ||
      !isZero(code.stillNeeded),
  );
  // Stock's "20 short" opens Held: the code short, else the one holding.
  const heldAt =
    codes.find((code) => !isZero(code.short)) ??
    codes.find((code) => !isZero(code.held)) ??
    codes[0];

  // Arrived at a part: focus on it once it is drawn, once per arrival.
  const arrived = useRef<string | null>(null);
  useEffect(() => {
    if (!data || arrived.current === hash) return;
    if (!(PARTS as readonly string[]).includes(hash)) return;
    arrived.current = hash;
    document.getElementById(hash.slice(1))?.focus();
  }, [data, hash]);

  if (loading) {
    return showSkeleton ? <Skeleton height={160} /> : null;
  }
  if (error && !data) {
    return <ListError error={error} onRetry={() => void reload()} />;
  }
  if (codes.length === 0) return null;

  const handlers: Handlers = {
    onPoint: (code) =>
      setOpening({
        kind: 'find',
        item: {
          variantId: code.variantId,
          sku: code.sku,
          productName: product.displayName,
          variantName: code.variantName,
          unitOfMeasure: code.unitOfMeasure,
        },
      }),
    onBuy: (code) =>
      void navigate('/orders/new', {
        state: fillState({
          lines: [{ variantId: code.variantId, quantity: code.suggestion! }],
        }),
      }),
    onMake: setPlanning,
    lot: {
      canMove: can('stock.move'),
      canAdjust: can('stock.adjust'),
      onMove: (mode, row) => {
        setMovedOnce(true);
        setMoving({ mode, row });
      },
      onEditLot: setEditingLot,
      onMoveToLot: setMovingToLot,
    },
  };
  // Start tracking lots… for a code whose variant tracks no lots, where
  // the reader may start it (T3).
  const startTrackingOf = (code: CodeStanding) => {
    if (!onStartTracking) return undefined;
    const variant = product.variants.find(
      (each) => each.id === code.variantId && !each.tracksLots,
    );
    return variant && (() => onStartTracking(variant));
  };
  // One code: the section's title inside its card, beside its actions
  // (v2's board); several, the section's title above them, each card
  // titled by its code.
  const single = codes.length === 1;
  // Without locations.view, why no place is named, once, in the first
  // card with stock, where its places would be (review 3, 115).
  const hiddenAt = can('locations.view')
    ? undefined
    : codes.find(
        (code) =>
          code.lots && (code.lots.length > 0 || !isZero(code.notUsable)),
      )?.variantId;

  return (
    <Box component="section" aria-labelledby="stock">
      {!single && <SectionTitle sx={{ mb: 2 }} />}

      <Stack spacing={3}>
        {codes.map((code) => (
          <CodeBlock
            key={code.variantId}
            code={code}
            single={single}
            heldId={code === heldAt ? 'held' : undefined}
            handlers={handlers}
            placesHidden={code.variantId === hiddenAt}
            onStartTracking={startTrackingOf(code)}
          />
        ))}
      </Stack>

      {opening && (
        <ReorderPointDialog
          opening={opening}
          onClose={() => setOpening(null)}
          onSaved={() => {
            setOpening(null);
            void reload();
          }}
        />
      )}

      {planning && (
        <CreateRunDialog
          open
          canSeePartners={can('partners.view')}
          filled={{
            outputVariantId: planning.variantId,
            quantityPlanned: fieldQuantity(planning.suggestion!),
            note: intl.formatMessage({
              id: 'products.stock.runFilled',
              defaultMessage:
                'Filled from Where it stands: its suggested order.',
            }),
          }}
          onClose={() => setPlanning(null)}
          onCreated={() => void reload()}
        />
      )}

      {moving && placesAnswered && (
        <MoveStockDialog
          mode={moving.mode}
          row={moving.row}
          locations={leavesOf(locations).filter((each) => each.isActive)}
          tree={locations}
          canSeePartners={can('partners.view')}
          onClose={() => setMoving(null)}
          onMoved={reload}
        />
      )}

      <EditLotDialog
        key={editingLot?.lotId ?? 'closed'}
        row={editingLot}
        onClose={() => setEditingLot(null)}
        onSaved={reload}
      />

      {movingToLot && (
        <MoveToLotDialog
          row={movingToLot}
          tree={locations}
          onClose={() => setMovingToLot(null)}
          onMoved={() => void reload()}
        />
      )}
    </Box>
  );
}

interface Handlers {
  onPoint: (code: CodeStanding) => void;
  onBuy: (code: CodeStanding) => void;
  onMake: (code: CodeStanding) => void;
  /** A lot's own Actions, as Stock's (Bob's fourth message). */
  lot: {
    canMove: boolean;
    canAdjust: boolean;
    onMove: (mode: MoveMode, row: StockPile) => void;
    onEditLot: (row: StockPile) => void;
    onMoveToLot: (row: StockPile) => void;
  };
}

/** The section's title, its arrival's focus (#stock). */
function SectionTitle({ sx }: { sx?: SxProps<Theme> }) {
  const intl = useIntl();
  return (
    <Typography
      id="stock"
      tabIndex={-1}
      variant="h6"
      component="h2"
      sx={[{ outline: 'none' }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {intl.formatMessage(WORDS.title)}
    </Typography>
  );
}

/** One code: its status, its figures with what is behind them, its lots. */
function CodeBlock({
  code,
  single,
  heldId,
  handlers,
  placesHidden = false,
  onStartTracking,
}: {
  code: CodeStanding;
  /** The item's one code: its card holds the section's title. */
  single: boolean;
  heldId?: string;
  handlers: Handlers;
  /** Says why no place is named, under its lots (review 3, 115). */
  placesHidden?: boolean;
  /** Start tracking lots…, where it tracks no lots and the reader may. */
  onStartTracking?: () => void;
}) {
  const intl = useIntl();
  const qty = (value: string) =>
    displayWithUnit(value, code.unitOfMeasure, intl);
  const empty =
    isZero(code.onHand) &&
    isZero(code.coming) &&
    isZero(code.stillNeeded) &&
    code.reorderPoint === null;

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        {/* The title and the actions on one line (v2's board), the status
            under them when the code has a point (Bob's fourth message). */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          useFlexGap
          sx={{
            justifyContent: 'space-between',
            alignItems: { sm: 'center' },
            flexWrap: 'wrap',
          }}
        >
          {single ? (
            <SectionTitle />
          ) : (
            // The name first, its code grey (the design language's Rows).
            <Typography component="h3" sx={{ fontWeight: 600 }}>
              {code.variantName && (
                <>
                  {code.variantName}
                  {SEPARATOR}
                </>
              )}
              <Box
                component="span"
                sx={{ color: 'text.secondary', fontWeight: 400 }}
              >
                <Reference>{code.sku}</Reference>
              </Box>
            </Typography>
          )}
          {!empty && <Actions code={code} handlers={handlers} />}
        </Stack>

        {empty ? (
          <Empty code={code} handlers={handlers} />
        ) : (
          <>
            <StatusLine code={code} />

            {/* The five figures as tiles, five to a row at a laptop's
                width, fewer narrower, a list on a phone. */}
            <Box
              component="dl"
              sx={{
                m: 0,
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, minmax(0, 1fr))',
                  md: 'repeat(3, minmax(0, 1fr))',
                  lg: 'repeat(5, minmax(0, 1fr))',
                },
                gap: { xs: 0, sm: 1.5 },
              }}
            >
              <Figure
                label={intl.formatMessage(WORDS.onHand)}
                value={qty(code.onHand)}
                lines={<NotUsableLine code={code} />}
              />
              <Figure
                label={intl.formatMessage(WORDS.free)}
                value={qty(code.free)}
                lines={<FreeLine code={code} />}
              />
              <Figure
                label={intl.formatMessage(WORDS.held)}
                id={heldId}
                value={qty(code.held)}
                lines={<HeldLines code={code} />}
              />
              <Figure
                label={intl.formatMessage(WORDS.coming)}
                value={qty(code.coming)}
                lines={<ComingLines code={code} />}
              />
              <Figure
                label={intl.formatMessage(WORDS.left)}
                value={qty(code.position)}
                // Below zero, in the short colour.
                short={code.position.startsWith('-')}
                lines={
                  <Line>
                    {intl.formatMessage(
                      {
                        id: 'products.stock.leftSum',
                        defaultMessage:
                          '{usable} usable + {coming} coming − {needed} for orders',
                      },
                      {
                        usable: displayQuantity(code.usable),
                        coming: displayQuantity(code.coming),
                        needed: displayQuantity(code.stillNeeded),
                      },
                    )}
                  </Line>
                }
              />
            </Box>

            {code.places && <ByPlace code={code} lot={handlers.lot} />}
            {code.lots && <UsableLots code={code} />}
            {placesHidden && <PlacesHidden />}
          </>
        )}

        {/* Where "Lot: —" raises the question, the way to start (T3);
            with nothing on hand too, as tracking can start then. */}
        {onStartTracking && (
          <NotTrackedLine sku={code.sku} onStart={onStartTracking} />
        )}

        <LatestMovements code={code} />
      </Stack>
    </Paper>
  );
}

/**
 * A figure: its name, its value at the figure's size, and its lines; a
 * tile from 600 px, a row of a list on a phone (Bob's fourth message).
 */
function Figure({
  label,
  id,
  value,
  lines,
  short = false,
}: {
  label: string;
  id?: string;
  value: string;
  lines: ReactNode;
  /** Below zero: the value in the short colour. */
  short?: boolean;
}) {
  return (
    <Box
      id={id}
      tabIndex={id ? -1 : undefined}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        minWidth: 0,
        py: { xs: 1, sm: 1.5 },
        px: { xs: 0, sm: 1.5 },
        // No border shorthand: a breakpoint's comes after the colour, in its
        // media query, and resets it to the text's.
        borderStyle: 'solid',
        borderWidth: { xs: 0, sm: 1 },
        borderColor: 'divider',
        borderRadius: { sm: 1 },
        '& + &': { borderTop: 1, borderTopColor: 'divider' },
      }}
    >
      <Typography component="dt" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Box
        component="dd"
        sx={{
          m: 0,
          ...BIG_FIGURE,
          ...(short && { color: 'error.main' }),
        }}
      >
        {value}
      </Box>
      <Box component="dd" sx={{ m: 0 }}>
        {lines}
      </Box>
    </Box>
  );
}

/** A line that explains a figure, at 14 px (Text and targets). */
function Line({ children, tone }: { children: ReactNode; tone?: 'error' }) {
  return (
    <Typography
      variant="body2"
      sx={{ color: tone === 'error' ? 'error.main' : 'text.secondary' }}
    >
      {children}
    </Typography>
  );
}

/** The status in Home's words, and "10 left · reorder at 36". */
function StatusLine({ code }: { code: CodeStanding }) {
  if (!code.status || code.reorderPoint === null) return null;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <ReorderStatusChip status={code.status} />
      <LeftLine position={code.position} reorderPoint={code.reorderPoint} />
    </Stack>
  );
}

/**
 * Change reorder point by stock.reorder; Buy 30 each or Make 1,000
 * bottles, as its point says, the number with its unit, since alone on a
 * button it said nothing of what it counts (#640); by orders.create or
 * production.create, the main action's line naming whom to ask for a role
 * without it; and what a draft covers.
 */
function Actions({
  code,
  handlers,
}: {
  code: CodeStanding;
  handlers: Handlers;
}) {
  const intl = useIntl();
  const can = useCan();
  const low = code.status === 'low' || code.status === 'out';
  const quantity =
    code.suggestion &&
    displayWithUnit(code.suggestion, code.unitOfMeasure, intl);

  let main: ReactNode = null;
  if (low && code.suggestion !== null && isZero(code.suggestion)) {
    main = (
      <Line>
        {intl.formatMessage(
          {
            id: 'inventory.reorder.chooseDrafted',
            defaultMessage:
              '{sku} is in a draft already, which covers what it needs.',
          },
          { sku: code.sku },
        )}
      </Line>
    );
  } else if (low && code.source === 'bought') {
    main = can('orders.create') ? (
      <Button onClick={() => handlers.onBuy(code)}>
        {intl.formatMessage(
          { id: 'products.stock.buy', defaultMessage: 'Buy {quantity}' },
          { quantity },
        )}
      </Button>
    ) : (
      <WhomToAskRead {...NO_BUY} />
    );
  } else if (low && code.source === 'made') {
    main = can('production.create') ? (
      <Button onClick={openDialog(() => handlers.onMake(code))}>
        {intl.formatMessage(
          { id: 'products.stock.make', defaultMessage: 'Make {quantity}' },
          { quantity },
        )}
      </Button>
    ) : (
      <WhomToAskRead {...NO_MAKE} />
    );
  }

  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      sx={{ flexWrap: 'wrap', alignItems: 'center', maxWidth: rem(480) }}
    >
      {can('stock.reorder') && (
        <Button
          variant="outlined"
          onClick={openDialog(() => handlers.onPoint(code))}
        >
          {code.reorderPoint === null
            ? intl.formatMessage({
                id: 'products.stock.setPoint',
                defaultMessage: 'Set a reorder point',
              })
            : intl.formatMessage({
                id: 'products.stock.changePoint',
                defaultMessage: 'Change reorder point',
              })}
        </Button>
      )}
      {main}
    </Stack>
  );
}

/** None on hand and no point: the next step by role (ADR-093's states). */
function Empty({ code, handlers }: { code: CodeStanding; handlers: Handlers }) {
  const intl = useIntl();
  const can = useCan();
  const navigate = useNavigate();

  return (
    <Stack spacing={2}>
      <Typography>
        {intl.formatMessage({
          id: 'products.stock.empty',
          defaultMessage:
            'None on hand, nothing coming. Set a reorder point to be told when it runs low.',
        })}
      </Typography>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        sx={{ alignItems: { sm: 'center' } }}
      >
        {can('stock.reorder') ? (
          <Button
            variant="outlined"
            onClick={openDialog(() => handlers.onPoint(code))}
          >
            {intl.formatMessage({
              id: 'products.stock.setPoint',
              defaultMessage: 'Set a reorder point',
            })}
          </Button>
        ) : (
          <WhomToAskRead {...NO_POINT} />
        )}
        {can('stock.move') ? (
          <Button
            onClick={() =>
              void navigate('/inventory?receive', { state: OFFER_BACK })
            }
          >
            {intl.formatMessage({
              id: 'inventory.receive',
              defaultMessage: 'Receive stock',
            })}
          </Button>
        ) : (
          <WhomToAskRead {...NO_RECEIVE} />
        )}
      </Stack>
    </Stack>
  );
}

/** "12 not usable: expired, at a place not available", or all usable. */
function NotUsableLine({ code }: { code: CodeStanding }) {
  const intl = useIntl();
  const mayReturn = useCan()('orders.update');
  if (isZero(code.onHand)) return null;
  if (isZero(code.notUsable)) {
    return (
      <Line>
        {intl.formatMessage({
          id: 'products.stock.allUsable',
          defaultMessage: 'all usable',
        })}
      </Line>
    );
  }
  return (
    <>
      <Line tone="error">{notUsableWhy(code, intl)}</Line>
      {/* Expired stock's two ways out (ADR-098, R9): it never said
          either here. */}
      {!isZero(code.expired) && (
        <Line>
          {/* Return to supplier… is orders.update's: a role without it
              is told whom it is for. */}
          {mayReturn
            ? intl.formatMessage({
                id: 'products.stock.expiredWayOut',
                defaultMessage:
                  'Send expired stock back to its supplier with Return to supplier… on its lot’s page, or write it off on Inventory with Correct the count.',
              })
            : intl.formatMessage({
                id: 'products.stock.expiredWayOutAsk',
                defaultMessage:
                  'Write expired stock off on Inventory with Correct the count, or ask whoever may change orders to send it back to its supplier.',
              })}
        </Line>
      )}
    </>
  );
}

/** What can still be promised, or what the orders want beyond it. */
function FreeLine({ code }: { code: CodeStanding }) {
  const intl = useIntl();
  if (!isZero(code.short)) {
    return (
      <Line tone="error">
        {intl.formatMessage(
          {
            id: 'products.stock.shortLine',
            defaultMessage: '{short} short: orders want {wanted}',
          },
          {
            short: displayQuantity(code.short),
            wanted: displayQuantity(code.stillNeeded),
          },
        )}
      </Line>
    );
  }
  return (
    <Line>
      {intl.formatMessage({
        id: 'products.stock.freeLine',
        defaultMessage: 'what you can still promise',
      })}
    </Line>
  );
}

/**
 * How many confirmed orders wait, and with orders.view each of them,
 * oldest confirmed first, the last the one short (ADR-045).
 */
function HeldLines({ code }: { code: CodeStanding }) {
  const intl = useIntl();

  return (
    <Stack spacing={0.5}>
      <Line>
        {intl.formatMessage(
          {
            id: 'products.stock.heldFor',
            defaultMessage:
              '{count, plural, =0 {no confirmed order waiting} one {for # confirmed order} other {for # confirmed orders}}',
          },
          { count: code.heldOrders },
        )}
      </Line>
      {code.holds?.map((hold) => (
        <Line
          key={hold.orderId}
          tone={!isZero(hold.short) ? 'error' : undefined}
        >
          <Link
            component={RouterLink}
            to={`/orders/${hold.orderId}`}
            state={OFFER_BACK}
          >
            <Reference>{hold.number}</Reference>
          </Link>
          {[
            '',
            hold.partnerName,
            !isZero(hold.short)
              ? intl.formatMessage(
                  {
                    id: 'products.stock.heldOf',
                    defaultMessage: '{held} of {wanted} held',
                  },
                  {
                    held: displayQuantity(hold.held),
                    wanted: displayQuantity(hold.wanted),
                  },
                )
              : intl.formatMessage(
                  {
                    id: 'products.stock.heldAll',
                    defaultMessage: '{held} held',
                  },
                  { held: displayQuantity(hold.held) },
                ),
            !isZero(hold.short) &&
              intl.formatMessage(
                {
                  id: 'inventory.stock.short',
                  defaultMessage: '{quantity} short',
                },
                { quantity: displayQuantity(hold.short) },
              ),
            hold.expectedAt &&
              intl.formatMessage(
                { id: 'products.stock.ships', defaultMessage: 'ships {day}' },
                { day: formatDay(hold.expectedAt) },
              ),
          ]
            .filter((part) => part !== false && part !== null)
            .join(SEPARATOR)}
        </Line>
      ))}
    </Stack>
  );
}

/** Its purchases with their days, and its runs, which have none. */
function ComingLines({ code }: { code: CodeStanding }) {
  const intl = useIntl();
  const qty = (value: string) =>
    displayWithUnit(value, code.unitOfMeasure, intl);

  if (isZero(code.coming)) {
    return (
      <Line>
        {intl.formatMessage({
          id: 'products.stock.nothingComing',
          defaultMessage: 'nothing on order or in a run',
        })}
      </Line>
    );
  }
  return (
    <Stack spacing={0.5}>
      {!code.purchases && !code.runs && code.comingOn && (
        <Line>{formatDay(code.comingOn)}</Line>
      )}
      {code.purchases?.map((line) => (
        <Line key={line.orderId} tone={line.late ? 'error' : undefined}>
          <Link
            component={RouterLink}
            to={`/orders/${line.orderId}`}
            state={OFFER_BACK}
          >
            <Reference>{line.number}</Reference>
          </Link>
          {[
            '',
            line.partnerName,
            qty(line.quantity),
            line.expectedAt && formatDay(line.expectedAt),
            line.late &&
              intl.formatMessage({
                id: 'products.stock.late',
                defaultMessage: 'late',
              }),
          ]
            .filter((part) => part !== false && part !== null)
            .join(SEPARATOR)}
        </Line>
      ))}
      {code.runs?.map((run) => (
        <Line key={run.runId}>
          <Link
            component={RouterLink}
            to={`/production/${run.runId}`}
            state={OFFER_BACK}
          >
            {run.reference ? (
              <Reference>{run.reference}</Reference>
            ) : (
              intl.formatMessage({
                id: 'products.stock.run',
                defaultMessage: 'A run',
              })
            )}
          </Link>
          {['', run.partnerName, qty(run.quantity)]
            .filter((part) => part !== null)
            .join(SEPARATOR)}
        </Line>
      ))}
    </Stack>
  );
}

/** By place and lot, for a reader with locations.view: Move by stock.move. */
function ByPlace({ code, lot }: { code: CodeStanding; lot: Handlers['lot'] }) {
  const intl = useIntl();
  const rows = code.places!.flatMap((place) =>
    place.lots.map((pile) => ({ place, pile })),
  );
  if (rows.length === 0) return null;
  const notAvailable = (
    <Line tone="error">
      {intl.formatMessage({
        id: 'inventory.stock.notAvailable',
        defaultMessage: 'Not usable: a place not available',
      })}
    </Line>
  );
  // The place as Stock writes it, its warehouse path first (57a), a link
  // to everything that moved there (#853), and why it is not usable; a
  // holder's place as its records name it, each a link (ADR-099, R10).
  const where = (place: (typeof rows)[number]['place'], pile: StockPile) =>
    pile.lentOn.length > 0 ? (
      <>
        <span>{withHolder(pile.lentOn, intl)}</span>
        <LentOnLine records={pile.lentOn} />
      </>
    ) : (
      <>
        <PlacePath place={place} movementsAt={place.locationId} />
        {!place.isAvailable && notAvailable}
      </>
    );
  // The lot's own Actions, as on Stock (Bob's fourth message); none for
  // goods with a holder, which move on their record alone (S5a).
  const actions = (pile: StockPile) =>
    pile.lentOn.length > 0 ? (
      <TakeItBackFirst records={pile.lentOn} />
    ) : (
      <StockActions
        row={pile}
        canMove={lot.canMove}
        canAdjust={lot.canAdjust}
        onSelect={lot.onMove}
        onEditLot={lot.onEditLot}
        onMoveToLot={lot.onMoveToLot}
      />
    );

  return (
    <Stack spacing={1}>
      <Typography component="h3" sx={{ fontWeight: 600 }}>
        {intl.formatMessage({
          id: 'products.stock.byPlace',
          defaultMessage: 'By place and lot',
        })}
      </Typography>
      <TableOrCards
        loading={false}
        table={
          <TableContainer onFocus={wholeOnFocus}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{intl.formatMessage(WORDS.place)}</TableCell>
                  <TableCell>{intl.formatMessage(WORDS.lot)}</TableCell>
                  <TableCell>{intl.formatMessage(WORDS.expires)}</TableCell>
                  <TableCell align="right">
                    {intl.formatMessage(WORDS.onHand)}
                  </TableCell>
                  {/* Named to a screen reader: each row's button says its
                      word (R6). */}
                  <TableCell padding="checkbox" sx={{ position: 'relative' }}>
                    <Box component="span" sx={HIDDEN}>
                      {intl.formatMessage(WORDS.actions)}
                    </Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map(({ place, pile }) => (
                  <TableRow key={pile.id}>
                    <TableCell>{where(place, pile)}</TableCell>
                    <TableCell>
                      {pile.lotId && pile.lotCode ? (
                        <LotLink id={pile.lotId} code={pile.lotCode} />
                      ) : (
                        NO_VALUE
                      )}
                      <SupplierLotLine
                        isAssigned={pile.lotIsAssigned}
                        supplierLot={pile.lotSupplierLot}
                      />
                    </TableCell>
                    <TableCell>
                      <ExpiryChip
                        expiresAt={pile.lotExpiresAt}
                        expiry={pile.lotExpiry}
                      />
                    </TableCell>
                    <TableCell align="right">
                      {displayWithUnit(pile.quantity, code.unitOfMeasure, intl)}
                    </TableCell>
                    <TableCell padding="checkbox">{actions(pile)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        }
        cards={
          <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
            {rows.map(({ place, pile }) => (
              <Stack
                component="li"
                key={pile.id}
                direction="row"
                spacing={1}
                useFlexGap
                sx={{
                  listStyle: 'none',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                {/* The lot keeps room to be read; its quantity and Move go
                    under it where all three do not fit (R14). */}
                <Stack sx={{ flex: '1 1 10rem', minWidth: 0 }}>
                  {where(place, pile)}
                  {pile.lotId && pile.lotCode && (
                    <LotLink id={pile.lotId} code={pile.lotCode} />
                  )}
                  <SupplierLotLine
                    isAssigned={pile.lotIsAssigned}
                    supplierLot={pile.lotSupplierLot}
                  />
                  <ExpiryChip
                    expiresAt={pile.lotExpiresAt}
                    expiry={pile.lotExpiry}
                  />
                </Stack>
                <span>
                  {displayWithUnit(pile.quantity, code.unitOfMeasure, intl)}
                </span>
                {actions(pile)}
              </Stack>
            ))}
          </Stack>
        }
      />
    </Stack>
  );
}

/**
 * "VITC-100 doesn't track lots, so its stock has no lot numbers. Start
 * tracking lots…", its last words the button that opens the question,
 * named for its code as the Variants table's is (ADR-094, T3).
 */
function NotTrackedLine({
  sku,
  onStart,
}: {
  sku: string;
  onStart: () => void;
}) {
  const intl = useIntl();

  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {intl.formatMessage(
        {
          id: 'products.stock.notTracked',
          defaultMessage:
            '{sku} doesn’t track lots, so its stock has no lot numbers. {start}',
        },
        {
          sku: <Reference key="sku">{sku}</Reference>,
          start: (
            <Link
              key="start"
              component="button"
              type="button"
              underline="always"
              aria-label={intl.formatMessage(
                {
                  id: 'products.variant.startTrackingOf',
                  defaultMessage: 'Start tracking lots for {sku}…',
                },
                { sku },
              )}
              onClick={openDialog(onStart)}
              sx={{ verticalAlign: 'baseline' }}
            >
              {intl.formatMessage({
                id: 'products.variant.startTracking',
                defaultMessage: 'Start tracking lots…',
              })}
            </Link>
          ),
        },
      )}
    </Typography>
  );
}

/**
 * Latest movements (ADR-093, R12; v2's board): the code's five newest,
 * a stock card's In, Out and Balance in the one movement row's cells,
 * From → to for a reader who may see places (96a), and All movements of
 * the code, Movements filtered to it. None until something has moved.
 */
function LatestMovements({ code }: { code: CodeStanding }) {
  const intl = useIntl();
  const month = whenRange('thisMonth');
  const can = useCan();
  const movements = code.latestMovements;
  if (movements.length === 0) return null;
  const columns: MovementColumns = {
    figures: 'balance',
    places: can('locations.view'),
  };

  return (
    <Stack spacing={1}>
      <Typography component="h3" sx={{ fontWeight: 600 }}>
        {intl.formatMessage({
          id: 'products.stock.latestMovements',
          defaultMessage: 'Latest movements',
        })}
      </Typography>
      <TableOrCards
        loading={false}
        table={
          <TableContainer onFocus={wholeOnFocus}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>
                    {intl.formatMessage(MOVEMENT_HEADINGS.when)}
                  </TableCell>
                  <MovementHeads columns={columns} />
                </TableRow>
              </TableHead>
              <TableBody>
                {movements.map((movement) => (
                  <TableRow key={movement.id}>
                    <TableCell>
                      <MovementWhen movement={movement} />
                    </TableCell>
                    <MovementCells movement={movement} columns={columns} />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        }
        cards={
          <Stack component="ul" sx={{ m: 0, p: 0 }}>
            {movements.map((movement) => (
              <MovementCard
                key={movement.id}
                movement={movement}
                columns={columns}
                oneCode
              />
            ))}
          </Stack>
        }
      />
      <Link
        component={RouterLink}
        // On this month, so its stock card shows at once (review 1).
        to={movementsPath({
          variantId: code.variantId,
          from: month.from,
          until: month.to,
        })}
        state={OFFER_BACK}
        sx={{ alignSelf: 'flex-start' }}
      >
        {intl.formatMessage(
          {
            id: 'products.stock.allMovements',
            defaultMessage: 'All movements of {code}',
          },
          { code: code.sku },
        )}
      </Link>
    </Stack>
  );
}

/**
 * Without locations.view: the usable lots, with how many places hold
 * each, and the not usable one line, so the figures still add up (A6).
 */
function UsableLots({ code }: { code: CodeStanding }) {
  const intl = useIntl();
  if (code.lots!.length === 0 && isZero(code.notUsable)) return null;

  return (
    <Stack spacing={1}>
      <Typography component="h3" sx={{ fontWeight: 600 }}>
        {intl.formatMessage({
          id: 'products.stock.usableLots',
          defaultMessage: 'Usable lots',
        })}
      </Typography>
      <Stack component="ul" spacing={0.5} sx={{ m: 0, p: 0 }}>
        {code.lots!.map((lot) => (
          <Stack
            component="li"
            key={lot.lotId ?? 'none'}
            direction="row"
            spacing={1}
            useFlexGap
            sx={{ listStyle: 'none', alignItems: 'center', flexWrap: 'wrap' }}
          >
            {lot.lotId && lot.lotCode ? (
              <LotLink id={lot.lotId} code={lot.lotCode} />
            ) : (
              <span>{NO_VALUE}</span>
            )}
            <ExpiryChip expiresAt={lot.expiresAt} expiry={lot.expiry} />
            <SupplierLotLine
              isAssigned={lot.isAssigned}
              supplierLot={lot.supplierLot}
            />
            <span>
              {displayWithUnit(lot.quantity, code.unitOfMeasure, intl)}
            </span>
            {lot.places > 1 && (
              <Line>
                {intl.formatMessage(
                  {
                    id: 'products.stock.inPlaces',
                    defaultMessage:
                      '{count, plural, one {in # place} other {in # places}}',
                  },
                  { count: lot.places },
                )}
              </Line>
            )}
          </Stack>
        ))}
      </Stack>
      {!isZero(code.notUsable) && (
        <Line tone="error">
          {intl.formatMessage(
            {
              id: 'inventory.stock.notUsable',
              defaultMessage: '{quantity} not usable',
            },
            { quantity: displayQuantity(code.notUsable) },
          )}
        </Line>
      )}
    </Stack>
  );
}
