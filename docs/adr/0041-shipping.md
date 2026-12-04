---
status: accepted
date: 2026-09-23
areas: [orders, stock]
amended-by: [ADR-097]
---

# ADR-041 — Shipping: a shipment is a document, and stock leaves by lot

## Context

A sale could be raised and confirmed, but nothing fulfilled it:
receiving refused a sale, and there was no outbound counterpart. The order
status that ended a purchase, `received`, was the wrong word for a sale, and
every rule that read it would have had to learn a second one.

## Decision — one lifecycle, labelled by direction

`received` became
`fulfilled`: every line received or shipped, or closed short, which remains a
person's decision rather than a calculation. The client reads it as
"Received" on a purchase and "Shipped" on a sale. One stored value means one
rule for what can still change; a separate `shipped` status would have meant
`status in ('received', 'shipped')` everywhere, and a forgotten one breaking
the other direction silently. Migrated with the constraint dropped, rows
updated, and the constraint re-added.

## Decision — a shipment is its own record

Receiving stays per line, because
a supplier's delivery is checked in line by line. Outbound goods travel
together — several lines in one box, one date, one tracking number — so a
`shipments` row is the header (order, source, carrier, tracking, note, who),
and what it carried is the `shipment` movements that reference it, one per
lot per line. The ledger stays the single record of stock leaving (ADR-023);
the shipment is only what those movements hang from. Immutable apart from a
void (below), so no `updated_at`.

## Decision — all or nothing, in one transaction

If any line cannot be
covered, nothing moves and nothing is recorded as sent. Half a box recorded
as shipped is the record a customer disputes. Lines are processed in variant
order, so two shipments touching the same products take row locks in one
global order and cannot deadlock — the rule transfers already follow.

## Decision — partial by default

A shipment carries any subset of the
outstanding lines in any quantities; what is not sent stays outstanding on
the line (a backorder) for a later shipment, or is closed short. Over-shipping
is refused by the existing `order_lines_fulfilled_within_ordered_check`.

## Decision — lots leave by the ADR-039 rule

Earliest expiry first; a lot
with no expiry sorts after every dated one and then by arrival, so
non-perishable stock leaves oldest first (FIFO) without a setting. A person
can replace the pick for a line; the amounts must add up, checked in SQL.
The allocation moved to the stock module, since production and shipping now
share it. A preview (`POST …/shipments/preview`, which writes nothing and is
listed as such in audit coverage) shows the pick first; ship recomputes
against the shelf as it is then. Every shipment movement names its lot, so
"which customers received lot X" is read straight from the ledger — the
forward half of the recall that ADR-039 answered backwards.

## Decision — `orders.ship` is its own permission

It is for the reason
`orders.receive` is: the person packing boxes is not usually the person
raising orders.

## Consequences

Two indexes on `stock_movements` — by lot, and by
reference type and id — keep recall and per-document reads fast as the
ledger grows; the second also serves the production run page. Deferred, each
additive: a printable packing slip, carrier integration, a
minimum-remaining-shelf-life rule per customer, idempotency keys on the ship
endpoint, reservations, a samples screen for the existing `sample` reason,
and a returns flow for the existing `return` reason.

## Amendment (v0.3) — voiding a shipment recorded too early

A shipment
can be voided while its order is still confirmed and nothing from it
has come back. Nothing is deleted: each shipment movement gets an adjustment
back into the bin it left, referencing the same shipment and carrying the reason;
the lines' fulfilled quantities drop, which returns the order's holds;
and the shipment is marked voided and kept. Lot trace and returns ignore
voided shipments, because nothing left. A shipment that has had anything
returned did leave, and is corrected with a return instead.

## Amendment (December 2026) — a site as the source, and a pick list before Ship (ADR-097)

- **A shipment's source may be a place with places inside it,** a site
  or a zone: each lot leaves its own shelf, each movement records that
  shelf, and the shipment keeps the place chosen. An exact place still
  works as before.
- **Lots leave by ADR-039's rule as ADR-097 amends it:** never an
  expired one, by the rule or by hand.
- **A pick list is printed from a confirmed sale,** and its latest
  print is stored. Ship starts from that print's lots and still reads
  the shelf as it is then: where the two differ, it names the lot and
  the gap, and swaps nothing silently.
- **The minimum remaining shelf life per customer,** deferred above, is
  a step of ADR-097's branch that may drop; its as-built says whether
  it was built.

## Amendment (December 2026) — what a shipment keeps, and what is corrected after Ship (ADR-097)

ADR-097's as-built changes two things said above, and settles a third.

- **A shipment is no longer immutable apart from a void.** Its carrier
  and its tracking number can be given or corrected after Ship, and so
  can the two names signed on its pick list, in Edit shipment details.
  What moved cannot: the lines, the lots, the place and the day change
  only by a void or a return, and a voided shipment takes no
  correction. There is still no `updated_at`: the Activity log keeps
  each value before and after, and when.
- **A shipment keeps the pick list it followed,** and why it differed
  from it where it did, both written once, at Ship.
- **The minimum remaining shelf life per customer is built,** as
  ADR-052's amendment of the same month records: picking for a
  customer's sales leaves out a lot with fewer days left, and one
  chosen by hand ships with a warning.
