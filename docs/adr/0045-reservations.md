---
status: accepted
date: 2026-09-23
areas: [orders, stock]
amended-by: [ADR-093, ADR-095]
---

# ADR-045 — Reservations: available to promise, computed rather than stored

## Context

Two confirmed sales could both count on the same fifty units, and
the second learned otherwise only when its shipment was refused. Nothing
stopped a production run, a hand-out or a one-off shipment from taking stock
a customer had already been promised.

## Decision — per product, across available locations

What can be promised
is stock at locations marked available (ADR-042), minus what open orders
hold. Not per location, because a sale has no location until it ships; not
per lot, because lots are still chosen at ship time, earliest expiry first
(ADR-039), and holding exact lots would stop that rotation.

## Decision — computed, never stored

An open confirmed sale line already
states what is owed: ordered minus shipped, unless closed short. Holds are
derived from those lines and from stock levels on every read, so there is no
reservation table to keep in step with them, and nothing to drift.
"Reserved on confirm, released on ship, close-short or cancel" is not code
anywhere — it is what those transitions already do to the line.

## Decision — first confirmed, first held

When demand exceeds stock, holds
are allocated in order of confirmation: each line holds what is left after
every earlier-confirmed line, up to what it still needs. `orders.confirmed_at`
records the order; existing confirmed orders take their creation time.
Without a priority, every order short of stock would block every other.

## Decision — confirm anyway when short

Confirming never refuses for lack of
stock. The line holds what exists, and the shortfall is shown as a backorder.
A real order is real whether or not the shelf is full today.

## Decision — enforced where stock leaves or is committed

Shipping against
an order may use its own hold and whatever is unheld, but not another order's.
A production release, a hand-out sample or a one-off shipment may use only
unheld stock, and so may a run's top-up at close, which takes from the shelf
as release does (#28). Adjustments and transfers are not checked: they record what
physically happened, and refusing them would put the ledger out of step with
the shelf. The check and the movement run under a per-product advisory lock,
taken in product order, so two transactions cannot both spend the same
unheld units.

## Performance

One product's holds are one query over its open sale lines
(`order_lines` by organization and variant, already indexed) with a window
sum for the priority, and one over its stock levels. Nothing scans the ledger.

## Consequences

Deferred: manual priority overrides, holds on specific lots
for customers who require them, reserving components for planned production
runs, and holds that expire.

## Amendment (November 2026) — Free from usable stock (ADR-093)

ADR-093 takes #333's promise half: the holds draw on usable stock, the
rule ADR-085's position reads, so a row's Free and its status cannot
disagree.

- **Supply is usable stock:** at places marked available, less lots
  expired by the organization's today and what released runs were
  issued. The earliest confirmed order still holds first.
- **Free is usable less held, never below 0;** what confirmed orders
  want beyond what they hold is backordered, said "20 short".
- **The check that guards a shipment reads the same holds:** a shipment
  that would take expired or issued stock another order needs is
  refused, and says how many are expired or issued, with the item's
  Where it stands as the way out.
- **Which lot a shipment takes** stays #333's picking half, with
  expired lots.

## Amendment (November 2026) — the item's lock, for every save that changes a code's figures (ADR-095)

- **The lock serialises more than what spends unheld stock.** Each save
  that changes what a code's kept figures read takes it too, on its
  items in item order, before it reads: a movement, a sale or a
  purchase confirmed or changed, a run released or closed, a reorder
  point set, a place marked available or not
  ([ADR-095](0095-the-counts-kept-ready.md)). The rows are then worked
  out last, so each sees every save that held the lock before it.
- **A hold is still worked out, never stored.** The kept row holds a
  code's usable stock, what is coming and what sales still need; it
  keeps no hold.
