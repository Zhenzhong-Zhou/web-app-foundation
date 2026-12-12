import { type SQL, sql } from 'drizzle-orm';

import { notExpired } from '../stock/not-expired';
import { pickPlaces } from '../stock/pick-places';
import { expiresBeforeDue } from './due-back';

/** A line as Take from's figures read it, by the id Hand over gives it. */
export interface TakeFromLine {
  id: string;
  variantId: string;
  quantity: string;
  tracksLots: boolean;
  /** The lot asked for (S18a); null for none. */
  askedLotId: string | null;
}

/** A place Take from may list, and whether it is one the lots go from. */
export interface TakeFromCandidate {
  location_id: string;
  /** Marked available, or above one that is: the proposal's walk. */
  walked: boolean;
}

/**
 * Take from's figures at every place at once (ADR-099's amendment for
 * #882, R2): for each place offered and each line, what Hand over's
 * proposal there would come to, as Ship from's rows stand beside Ship
 * (ship-from.ts). Rows `place_id, line_id, line_order, quantity, short_by,
 * on_hand, reach, walked`, numerics, for the places whose walk holds a
 * pile of any line, as the proposal lists piles: `short_by` the
 * proposal's shortfall there, null for none; `on_hand` its piles added
 * up, what Choose the lots by hand lists; `reach` those of them it may
 * take, the lot asked for whatever its day.
 *
 * One statement whatever the number of places, where the proposal ran
 * once at each (#874's 50). Each rule is the piece that holds it (#798):
 * the walk is pickPlaces, one for each place in the one statement; a lot
 * expired is notExpired, one that does not last until the day back
 * expiresBeforeDue; what confirmed sales leave free is `held`,
 * freeOfHolds' figure for each line that the proposal reads (proposing).
 * How they add up is a copy of proposalOf's and askedPiles' (S18a, K31,
 * 2nd 3): a tracked line reads its lots, an untracked one its stock
 * without one; the lot asked for first, for as much as the walk holds of
 * it, within what the holds leave free unless it is expired; the rest
 * of the line from the other lots that last, within what the holds leave
 * after it. The proposal is the referee: a generated test holds every
 * place's figures to it (lent-hand-over-places-generated.e2e-spec.ts).
 *
 * At least one place and one line. All arithmetic in SQL (ADR-025); every
 * table joined by the organization.
 */
export function takeFromFigures(
  organizationId: string,
  candidates: TakeFromCandidate[],
  lines: TakeFromLine[],
  {
    today,
    days,
    held,
  }: {
    today: string;
    days: number;
    held: Map<string, { takeable: string }>;
  },
): SQL {
  const org = sql`${organizationId}::uuid`;
  const offered = [...new Set(candidates.map((each) => each.location_id))];

  return sql`
    with lines (
      line_id, line_order, variant_id, quantity, tracks_lots, asked_lot_id,
      takeable
    ) as (values ${sql.join(
      lines.map(
        (line, order) =>
          sql`(${line.id}::uuid, ${order}::int, ${line.variantId}::uuid, ${line.quantity}::numeric, ${line.tracksLots}::boolean, ${line.askedLotId}::uuid, ${held.get(line.id)?.takeable ?? null}::numeric)`,
      ),
      sql`, `,
    )}),
    offered (place_id, walked) as (values ${sql.join(
      candidates.map(
        (each) => sql`(${each.location_id}::uuid, ${each.walked}::boolean)`,
      ),
      sql`, `,
    )}),
    -- The places each one's proposal walks (pickPlaces), every place's
    -- in this one statement.
    walks (place_id, location_id) as (${sql.join(
      offered.map(
        (id) => sql`
          select ${id}::uuid, w.location_id
          from (${pickPlaces(organizationId, id)}) w
        `,
      ),
      sql` union all `,
    )}),
    piles as (
      select w.place_id, ln.line_id, sl.quantity,
        coalesce(sl.lot_id = ln.asked_lot_id, false) as asked,
        not ${notExpired(today)} as expired,
        ${expiresBeforeDue(today, days)} as short_dated
      from walks w
      cross join lines ln
      join stock_levels sl
        on sl.organization_id = ${org}
        and sl.variant_id = ln.variant_id
        and sl.location_id = w.location_id
      left join lots lt
        on lt.id = sl.lot_id
        and lt.organization_id = ${org}
      where sl.quantity > 0
        and (sl.lot_id is not null) = ln.tracks_lots
    ),
    sums as (
      select o.place_id, o.walked, ln.line_id, ln.line_order, ln.quantity,
        ln.takeable,
        coalesce(sum(p.quantity), 0) as on_hand,
        coalesce(sum(p.quantity) filter (where p.asked), 0) as asked_held,
        coalesce(bool_or(p.expired) filter (where p.asked), false)
          as asked_expired,
        coalesce(sum(p.quantity) filter (
          where not p.asked and not p.expired and not p.short_dated
        ), 0) as usable,
        coalesce(sum(p.quantity) filter (
          where p.asked or not (p.expired or p.short_dated)
        ), 0) as reach
      from offered o
      cross join lines ln
      left join piles p
        on p.place_id = o.place_id
        and p.line_id = ln.line_id
      where exists (select 1 from piles pl where pl.place_id = o.place_id)
      group by o.place_id, o.walked, ln.line_id, ln.line_order, ln.quantity,
        ln.takeable
    ),
    -- The lot asked for first, for as much as the walk holds of it,
    -- within what the holds leave free; an expired one, which no sale may
    -- be promised, past them. This and the rest below copy askedPiles'
    -- first statement: a change there is a change here, which
    -- lent-hand-over-places-generated.e2e-spec.ts holds.
    asked as (
      select s.*,
        least(
          s.asked_held,
          case
            when s.takeable is null or s.asked_expired then s.quantity
            else least(s.quantity, s.takeable)
          end
        ) as asked_taken
      from sums s
    ),
    -- The rest of the line, from the other lots or the stock without one,
    -- within what the holds leave after the lot asked for.
    rest as (
      select a.*,
        case
          when a.takeable is null then a.quantity - a.asked_taken
          else least(
            a.quantity - a.asked_taken,
            a.takeable - case when a.asked_expired then 0 else a.asked_taken end
          )
        end as rest
      from asked a
    ),
    -- What the holds leave short, and what the walk lacks of the rest.
    gaps as (
      select r.*,
        nullif(r.quantity - r.asked_taken - r.rest, 0) as held_gap,
        case when r.usable < r.rest then r.rest - r.usable end as picked_short
      from rest r
    )
    select g.place_id, g.line_id, g.line_order, g.quantity,
      case
        when g.held_gap is not null or g.picked_short is not null
          then coalesce(g.held_gap, 0) + coalesce(g.picked_short, 0)
      end as short_by,
      g.on_hand, g.reach, g.walked
    from gaps g
  `;
}
