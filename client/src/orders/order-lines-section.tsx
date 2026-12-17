import MoreVert from '@mui/icons-material/MoreVert';
import {
  Box,
  Button,
  Chip,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { useId, useState } from 'react';
import { useIntl } from 'react-intl';

import type { LineHold, OrderDetail, OrderLine } from '../api/types.gen';
import { Reference } from '../components/reference';
import { StatusChip } from '../components/status-chip';
import { isZero } from '../lib/decimal';
import { displayQuantity, formatMoney, NO_VALUE } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { displayWithUnit } from '../products/units';
import { cutEdge } from '../theme/cut-edge';
import { showsPrices } from './prices';
import { doneLabel } from './status';
import { useHeldTotal } from './use-held-total';

/**
 * The actions column, held at the table's right edge (ADR-055). With the
 * summary beside it the table is often wider than its panel, longer
 * column names in English and French most of all, and a menu found only
 * by scrolling sideways is a menu nobody finds. The head keeps its own
 * tint; a body cell is given the panel's colour so rows pass beneath it.
 */
const PINNED = { position: 'sticky', right: 0, zIndex: 1 } as const;

/**
 * On a phone the actions alone are held, so their edge is the one the
 * columns pass under, shown while they do.
 */
const pinned =
  (under: boolean, ground: 'head' | 'paper') => (theme: Theme) => ({
    ...PINNED,
    ...(ground === 'paper' && { bgcolor: 'background.paper' }),
    [theme.breakpoints.down('md')]: under ? cutEdge(theme, ground) : {},
  });

/**
 * On a computer, the Total held beside the actions too, the other columns
 * passing under both (#221): at the 16 px text the table is wider than its
 * place beside the summary in every language, and the Total is what a
 * line is read for. Its left edge says columns run under it, there only
 * while they do. The phone keeps only the actions held (#159).
 */
const heldTotal =
  (right: number, under: boolean, body = false) =>
  (theme: Theme) => ({
    [theme.breakpoints.up('md')]: {
      position: 'sticky' as const,
      right,
      zIndex: 1,
      ...(body && { bgcolor: 'background.paper' }),
      ...(under && cutEdge(theme, body ? 'paper' : 'head')),
    },
  });

/**
 * An order's items: the table, what each line can do, and the totals.
 * Without the order's prices (ADR-080) the price columns and the totals
 * are left out, not shown empty: the server sent none.
 *
 * What the viewer may do arrives as flags the page has already worked out,
 * each beside its reason there; the section only lays the controls out.
 * What a control does goes back up as a callback, so the page keeps its
 * dialogs and its one busy flag, and nothing here opens a dialog of its own.
 */
export function OrderLinesSection({
  order,
  holds,
  working,
  canUpdate,
  receivable,
  amendable,
  returnable,
  authorizable,
  onAddLine,
  onAuthorize,
  onTakeReturn,
  onReceive,
  onEditLine,
  onCloseLine,
  onLineAction,
}: {
  order: OrderDetail;
  /** What is held and short per line, while confirmed (ADR-045). */
  holds: Record<string, LineHold>;
  /** A request is out: controls that would start another are disabled. */
  working: boolean;
  canUpdate: boolean;
  receivable: boolean;
  amendable: boolean;
  returnable: boolean;
  authorizable: boolean;
  onAddLine: () => void;
  onAuthorize: () => void;
  onTakeReturn: () => void;
  onReceive: (line: OrderLine) => void;
  onEditLine: (line: OrderLine) => void;
  onCloseLine: (line: OrderLine) => void;
  /** A line action with no form behind it: list price, reopen, remove. */
  onLineAction: (path: string, method: string) => Promise<void>;
}) {
  const intl = useIntl();
  const isDraft = order.status === 'draft';
  const priced = showsPrices(order);
  const {
    scroller,
    actions: actionsHead,
    right: totalRight,
    under,
  } = useHeldTotal();
  /** Each figure with what it counts (#706): kilograms beside bottles. */
  const counted = (quantity: string, line: OrderLine) =>
    displayWithUnit(quantity, line.unitOfMeasure, intl);
  /**
   * Goods shipped back to their supplier to be replaced come again on the
   * same line (ADR-098, R6): a column of its own while any is still to
   * come, as the server works it out.
   */
  const replacing =
    order.direction === 'purchase' &&
    order.lines.some((line) => !isZero(line.quantityReplacementToCome));
  /**
   * Returned and Kept on a purchase only once something went back to its
   * supplier (review 6): every purchase had them, ten columns, cut on a
   * phone. A sale keeps them, its returns' columns since ADR-043.
   */
  const returns =
    order.direction === 'sale' ||
    order.lines.some((line) => !isZero(line.quantityReturned));

  return (
    <Box>
      <Stack
        direction="row"
        useFlexGap
        sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 2, mb: 1 }}
      >
        <Typography variant="h6" component="h2" sx={{ flexGrow: 1 }}>
          {intl.formatMessage({
            id: 'orders.items',
            defaultMessage: 'Items',
          })}
        </Typography>

        {/* The actions as one group: where they do not fit beside the
            heading, as on a phone, they drop under it at the right and
            wrap among themselves (conventions.md, Responsive layout). */}
        <Stack
          direction="row"
          useFlexGap
          sx={{
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            columnGap: 2,
            ml: 'auto',
          }}
        >
          {/* Draft only: adding to an order the supplier has already been sent
            is a new agreement, not a correction (ADR-033). */}
          {canUpdate && isDraft && (
            <Button
              variant="text"
              disabled={working}
              onClick={openDialog(onAddLine)}
            >
              {intl.formatMessage({
                id: 'orders.lines.add',
                defaultMessage: 'Add item',
              })}
            </Button>
          )}

          {authorizable && (
            <Button
              variant="text"
              disabled={working}
              onClick={openDialog(onAuthorize)}
            >
              {intl.formatMessage({
                id: 'orders.lines.authorizeReturn',
                defaultMessage: 'Authorize a return',
              })}
            </Button>
          )}

          {returnable && (
            <Button
              variant="text"
              disabled={working}
              onClick={openDialog(onTakeReturn)}
            >
              {intl.formatMessage({
                id: 'orders.lines.takeReturn',
                defaultMessage: 'Take a return',
              })}
            </Button>
          )}
        </Stack>
      </Stack>

      <Paper variant="outlined">
        {/* The table scrolls inside its own frame; the page never does.
            Seven columns do not fit a narrow window, and letting them push
            past the Paper is what put "Close short" over the border.
            nowrap on the numbers and the actions, so a squeeze becomes a
            scroll rather than "Close" above "short". */}
        <TableContainer ref={scroller}>
          <Table
            size="small"
            sx={{
              '& th, & td': { whiteSpace: 'nowrap' },
            }}
          >
            <TableHead>
              <TableRow>
                <TableCell>
                  {intl.formatMessage({
                    id: 'products.sku',
                    defaultMessage: 'Code',
                  })}
                </TableCell>
                <TableCell>
                  {intl.formatMessage({
                    id: 'inventory.item',
                    defaultMessage: 'Item',
                  })}
                </TableCell>
                {/* Right-aligned like the money: quantities are compared
                  down a column, and digits only line up on the right. */}
                <TableCell align="right">
                  {intl.formatMessage({
                    id: 'orders.lines.ordered',
                    defaultMessage: 'Ordered',
                  })}
                </TableCell>
                <TableCell align="right">
                  {doneLabel(order.direction)}
                </TableCell>
                {/* Beside shipped, never subtracted from it: that it
                    shipped is the history a recall reads (ADR-043); on a
                    purchase, what went back to the supplier beside what
                    was received, which stays (ADR-098, A5). */}
                {returns && (
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'inventory.trace.returned',
                      defaultMessage: 'Returned',
                    })}
                  </TableCell>
                )}
                {replacing && (
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'orders.lines.replacementToCome',
                      defaultMessage: 'Replacement to come',
                    })}
                  </TableCell>
                )}
                {/* What a credit note gave back for those returns (ADR-055):
                    beside Returned, the gap is what nobody has settled. */}
                {order.direction === 'sale' && !order.isSample && (
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'orders.lines.credited',
                      defaultMessage: 'Credited',
                    })}
                  </TableCell>
                )}
                {/* What stayed with the customer, or here on a purchase,
                    once the returns are taken off, as the server works it
                    out (#25; ADR-025). */}
                {returns && (
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'orders.lines.kept',
                      defaultMessage: 'Kept after returns',
                    })}
                  </TableCell>
                )}
                <TableCell align="right">
                  {intl.formatMessage({
                    id: 'orders.lines.outstanding',
                    defaultMessage: 'Outstanding',
                  })}
                </TableCell>
                {priced && (
                  <>
                    <TableCell align="right">
                      {intl.formatMessage({
                        id: 'orders.unitPrice',
                        defaultMessage: 'Unit price',
                      })}
                    </TableCell>
                    <TableCell align="right" sx={heldTotal(totalRight, under)}>
                      {intl.formatMessage({
                        id: 'orders.lines.total',
                        defaultMessage: 'Total',
                      })}
                    </TableCell>
                  </>
                )}
                {/* No visible title — the buttons explain themselves —
                    but a screen reader announces the column by name.
                    Pinned to the right edge, as its cells are, so the ⋮
                    stays in view when the table scrolls sideways; its
                    width is where the Total is held from. */}
                <TableCell
                  ref={actionsHead}
                  align="right"
                  sx={pinned(under, 'head')}
                  aria-label={intl.formatMessage({
                    id: 'orders.lines.actions',
                    defaultMessage: 'Actions',
                  })}
                />
              </TableRow>
            </TableHead>

            <TableBody>
              {order.lines.map((line) => (
                <TableRow key={line.id} hover>
                  <TableCell>
                    <Reference>{line.sku}</Reference>
                  </TableCell>
                  <TableCell>{line.description}</TableCell>
                  <TableCell align="right">
                    {counted(line.quantityOrdered, line)}
                  </TableCell>
                  <TableCell align="right">
                    {counted(line.quantityFulfilled, line)}
                  </TableCell>
                  {returns && (
                    <TableCell align="right">
                      {counted(line.quantityReturned, line)}
                    </TableCell>
                  )}
                  {replacing && (
                    <TableCell align="right">
                      {isZero(line.quantityReplacementToCome)
                        ? NO_VALUE
                        : counted(line.quantityReplacementToCome, line)}
                    </TableCell>
                  )}
                  {order.direction === 'sale' && !order.isSample && (
                    <TableCell align="right">
                      {/* Amber while some of this line's returns wait for
                          a decision, so the gap is seen where it is. */}
                      {line.quantityUnsettled === '0.0000' ? (
                        counted(line.quantityCredited, line)
                      ) : (
                        <StatusChip
                          tone="warning"
                          label={counted(line.quantityCredited, line)}
                        />
                      )}
                    </TableCell>
                  )}
                  {returns && (
                    <TableCell align="right">
                      {counted(line.quantityKept, line)}
                    </TableCell>
                  )}

                  <TableCell align="right">
                    {line.isClosedShort ? (
                      /* The reason in place of the number: outstanding is
                       zero, and why it is zero is the useful part. */
                      <Tooltip title={line.closedReason ?? ''}>
                        <Chip
                          label={intl.formatMessage({
                            id: 'orders.lines.closedShort',
                            defaultMessage: 'Closed short',
                          })}
                          size="small"
                        />
                      </Tooltip>
                    ) : (
                      <>
                        {/* A reported sale cancelled by its void will
                            never ship (review 54). */}
                        {order.status === 'cancelled' && order.reportedFrom
                          ? NO_VALUE
                          : counted(line.quantityOutstanding, line)}
                        {/* The backorder: needed, and not held because
                            earlier-confirmed orders came first (ADR-045).
                            '0.0000' is nothing, compared as text. Under the
                            figure rather than beside it, so the column is
                            as wide as its number, not number and chip. */}
                        {order.status === 'confirmed' &&
                          holds[line.id] &&
                          holds[line.id].short !== '0.0000' && (
                            <Box sx={{ mt: 0.5 }}>
                              <Tooltip
                                title={intl.formatMessage(
                                  {
                                    id: 'orders.lines.heldTooltip',
                                    defaultMessage:
                                      '{held} held for this order; the rest waits for stock',
                                  },
                                  {
                                    held: displayQuantity(holds[line.id].held),
                                  },
                                )}
                              >
                                <Box component="span">
                                  <StatusChip
                                    tone="warning"
                                    label={intl.formatMessage(
                                      {
                                        id: 'orders.lines.short',
                                        defaultMessage: '{short} short',
                                      },
                                      {
                                        short: displayQuantity(
                                          holds[line.id].short,
                                        ),
                                      },
                                    )}
                                  />
                                </Box>
                              </Tooltip>
                            </Box>
                          )}
                      </>
                    )}
                  </TableCell>

                  {priced && (
                    <>
                      <TableCell align="right">
                        {formatMoney(
                          line.unitPrice ?? null,
                          line.currency ?? null,
                        )}
                        {/* Where a list price came from, so a default is
                            seen as one that can be changed (ADR-049). */}
                        {line.priceSource === 'list' && line.priceListName && (
                          <Typography
                            variant="caption"
                            component="div"
                            sx={{ color: 'text.secondary' }}
                          >
                            {intl.formatMessage(
                              {
                                id: 'orders.lines.fromList',
                                defaultMessage: 'from {list}',
                              },
                              { list: line.priceListName },
                            )}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={heldTotal(totalRight, under, true)}
                      >
                        {formatMoney(
                          line.lineTotal ?? null,
                          line.currency ?? null,
                        )}
                      </TableCell>
                    </>
                  )}

                  <TableCell align="right" sx={pinned(under, 'paper')}>
                    <LineActions
                      order={order}
                      line={line}
                      working={working}
                      canUpdate={canUpdate}
                      receivable={receivable}
                      amendable={amendable}
                      onReceive={onReceive}
                      onEditLine={onEditLine}
                      onCloseLine={onCloseLine}
                      onLineAction={onLineAction}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Padded to the cells' own inset, so the grand total lines up
            under the Total column rather than touching the frame. */}
        {priced && (
          <Stack sx={{ alignItems: 'flex-end', px: 2, py: 1.5 }} spacing={0.5}>
            {(order.totals ?? []).map((total) => (
              <Typography key={total.currency} variant="body2">
                {formatMoney(total.amount, total.currency)}
              </Typography>
            ))}

            {/* Said rather than shown as a smaller number: a subtotal that
              silently excludes a line is what somebody reconciles against
              (ADR-035). */}
            {!order.totalsComplete && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {order.totals?.length
                  ? intl.formatMessage({
                      id: 'orders.lines.partialTotal',
                      defaultMessage:
                        'Some lines have no price — this is not the full total',
                    })
                  : intl.formatMessage({
                      id: 'orders.lines.noPrices',
                      defaultMessage: 'No prices recorded on this order',
                    })}
              </Typography>
            )}
          </Stack>
        )}
      </Paper>

      {/* Returns sit beside shipped rather than reducing what is
          outstanding (ADR-043), which reads as a mismatch until said; a
          sale's words, never a purchase's, whose ship back is to its
          supplier (ADR-098). Never on a sale a report made: its goods
          are already with the store or holder, and a new sale would ship
          from our shelves (review 7). */}
      {order.direction === 'sale' &&
        !order.reportedFrom &&
        order.lines.some((line) => Number(line.quantityReturned) > 0) && (
          <Typography variant="caption" sx={{ color: 'text.secondary', mt: 1 }}>
            {intl.formatMessage({
              id: 'orders.lines.returnsNote',
              defaultMessage:
                'Returns don’t reopen an item. To send replacements, raise a new sale.',
            })}
          </Typography>
        )}

      {order.status === 'draft' && (
        <Typography variant="caption" sx={{ color: 'text.secondary', mt: 1 }}>
          {order.direction === 'sale'
            ? intl.formatMessage({
                id: 'orders.lines.draftSale',
                defaultMessage:
                  'Nothing can be shipped against a draft. Confirming is what says this order is real.',
              })
            : intl.formatMessage({
                id: 'orders.lines.draftPurchase',
                defaultMessage:
                  'Nothing can be received against a draft. Confirming is what says this order is real.',
              })}
        </Typography>
      )}
    </Box>
  );
}

/** One thing a line's menu can do, and how. */
interface LineAction {
  key: string;
  label: string;
  run: () => void;
}

/**
 * A line's actions (ADR-055): the one a person comes to the line for —
 * Receive, on a purchase still expecting goods — as a button, and the
 * corrections (edit, use list price, close short, reopen, remove) in a ⋮
 * menu. Five buttons on every row pushed the totals out of view beside
 * the summary, and made the figures, which people came to read, the
 * hardest thing to find.
 *
 * Each action shows on the same conditions as before; the server's
 * refusals are the real rules (ADR-033, ADR-034, ADR-049).
 */
function LineActions({
  order,
  line,
  working,
  canUpdate,
  receivable,
  amendable,
  onReceive,
  onEditLine,
  onCloseLine,
  onLineAction,
}: {
  order: OrderDetail;
  line: OrderLine;
  working: boolean;
  canUpdate: boolean;
  receivable: boolean;
  amendable: boolean;
  onReceive: (line: OrderLine) => void;
  onEditLine: (line: OrderLine) => void;
  onCloseLine: (line: OrderLine) => void;
  onLineAction: (path: string, method: string) => Promise<void>;
}) {
  const intl = useIntl();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [pending, setPending] = useState<LineAction | null>(null);
  const menuId = useId();

  const open = !line.isClosedShort && !line.isComplete;
  // Once anything is received or shipped the server refuses an edit or a
  // reprice, so neither is offered: Close short is the way out (#241).
  const changeable = amendable && open && isZero(line.quantityFulfilled);
  const path = `/orders/${order.id}/lines/${line.id}`;
  const actions: LineAction[] = [];

  if (changeable) {
    actions.push({
      key: 'edit',
      label: intl.formatMessage({ id: 'common.edit', defaultMessage: 'Edit' }),
      run: () => onEditLine(line),
    });
  }

  // Prices the line from the order's list again: the explicit act for a
  // list corrected after the line was added, never done in the background
  // (ADR-049). The server says why when it cannot.
  if (changeable && !order.isSample) {
    actions.push({
      key: 'list-price',
      label: intl.formatMessage({
        id: 'orders.lines.useListPrice',
        defaultMessage: 'Use list price',
      }),
      run: () => void onLineAction(`${path}/list-price`, 'POST'),
    });
  }

  // Confirmed only, and only while something is still outstanding: a draft
  // has promised nothing, so removing the line is the right act there.
  if (canUpdate && order.status === 'confirmed' && !line.isComplete) {
    actions.push({
      key: 'close-short',
      label: intl.formatMessage({
        id: 'orders.lines.closeShort',
        defaultMessage: 'Close short',
      }),
      run: () => onCloseLine(line),
    });
  }

  if (canUpdate && line.isClosedShort) {
    actions.push({
      key: 'reopen',
      label: intl.formatMessage({
        id: 'orders.lines.reopen',
        defaultMessage: 'Reopen',
      }),
      run: () => void onLineAction(`${path}/reopen`, 'POST'),
    });
  }

  // Draft only, and never the last one: an order with no lines orders
  // nothing (ADR-033).
  if (canUpdate && order.status === 'draft' && order.lines.length > 1) {
    actions.push({
      key: 'remove',
      label: intl.formatMessage(
        { id: 'orders.lines.remove', defaultMessage: 'Remove {sku}' },
        { sku: line.sku },
      ),
      run: () => void onLineAction(path, 'DELETE'),
    });
  }

  /**
   * The chosen action runs once the menu has finished closing, as the
   * stock actions do: a dialog opened at once would mark the page hidden
   * while focus was still returning to the ⋮ button.
   */
  function choose(action: LineAction) {
    setPending(action);
    setAnchor(null);
  }

  return (
    <Stack
      direction="row"
      spacing={0.5}
      sx={{ justifyContent: 'flex-end', alignItems: 'center' }}
    >
      {receivable && !line.isComplete && (
        <Button
          variant="text"
          size="small"
          // Named for its line, as the ⋮ beside it is: two lines' buttons
          // both read Receive (#706). The word shown starts the name, so
          // voice control still finds it (WCAG 2.5.3).
          aria-label={intl.formatMessage(
            {
              id: 'orders.lines.receiveFor',
              defaultMessage: 'Receive {sku}',
            },
            { sku: line.sku },
          )}
          onClick={openDialog(() => onReceive(line))}
        >
          {intl.formatMessage({
            id: 'inventory.receive.action',
            defaultMessage: 'Receive',
          })}
        </Button>
      )}

      {actions.length > 0 && (
        <>
          {/* Says it opens a menu, and whether it is open, as Members' does. */}
          <IconButton
            size="small"
            disabled={working}
            aria-label={intl.formatMessage(
              {
                id: 'orders.lines.actionsFor',
                defaultMessage: 'Actions for {sku}',
              },
              { sku: line.sku },
            )}
            aria-haspopup="menu"
            aria-expanded={!!anchor}
            aria-controls={anchor ? menuId : undefined}
            onClick={(event) => setAnchor(event.currentTarget)}
          >
            <MoreVert fontSize="small" />
          </IconButton>

          <Menu
            id={menuId}
            anchorEl={anchor}
            open={!!anchor}
            onClose={() => setAnchor(null)}
            slotProps={{
              transition: {
                onExited: () => {
                  pending?.run();
                  setPending(null);
                },
              },
            }}
          >
            {actions.map((action) => (
              <MenuItem key={action.key} onClick={() => choose(action)}>
                {action.label}
              </MenuItem>
            ))}
          </Menu>
        </>
      )}
    </Stack>
  );
}
