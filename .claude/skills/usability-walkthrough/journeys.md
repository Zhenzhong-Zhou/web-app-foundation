# Journeys

What a panel walks (`/usability-walkthrough panel <journey>`, the
skill's section 6): each journey is a task a person takes through the
application from start to end, in their own words, with the personas
from [personas.md](personas.md) who take it. A panel walks a journey as
all its personas at once, at the sizes the skill gives them, unless the
journey's **Sizes:** line names its own. Add a journey when a feature
brings a task people do often.

## home

What needs doing today, from Home and one step past it.

- **Starts on:** Home.
- **Personas:** the senior who reads only Chinese, the outsider on the
  first day, the owner who learns fast, the operations lead.
- **Tasks:** what needs you today; find the order that is late; find
  which lot expires first; see whether anything is running out; raise an
  order.
- **For the senior:** the first, fourth and third tasks only, in that
  order: what needs you today, is anything running out, which lot
  expires first.
- **For the outsider:** first tell from Home what this company does;
  then what needs doing today, one thing that is late and one running
  out; and try to raise an order.
- **For the operations lead:** from each of Home's tiles, reach the
  detail behind it; sort, filter and export that list; follow a lot to
  its trace.
- **Sizes:** each persona at a width class of its own: the senior on a
  phone, 390 × 844; the outsider on the iPhone Duo, closed, about 466 ×
  678, then open, about 890 × 626; the owner who learns fast on a
  tablet, upright, 820 × 1180, then held sideways, 1180 × 820; the
  operations lead on a laptop, 1366 × 768, where the rail first shows,
  then on a desktop, 1920 × 1080.

## customise-home

Arranging Home for oneself, and finding it the same on another device.

- **Starts on:** Home.
- **Personas:** the senior who reads only Chinese, the owner who learns
  fast, the operations lead.
- **Tasks:** put the tiles you use first; hide one you never need, then
  bring it back; show the drafts and open them; turn Recently opened
  off; go back to how it was; open Home on another device and find it as
  you left it.
- **For the senior:** by the buttons, not by dragging.
- **For the owner who learns fast:** by touch, dragging where they can.
- **For the operations lead:** by mouse, then each task again by
  keyboard alone.
- **Sizes:** the senior on a phone, 390 × 844, the other device a tablet
  upright, 820 × 1180; the owner who learns fast on a tablet held
  sideways, 1180 × 820, the other device a phone, 390 × 844; the
  operations lead on a laptop, 1366 × 768, where the rail first shows,
  the other device a desktop, 1920 × 1080.

## join

A person's first day, from the invitation to their first task.

- **Starts on:** the invitation's email, in Mailpit.
- **Personas:** the outsider on the first day, the senior who reads
  only Chinese.
- **Tasks:** accept the invitation and choose a password; find out what
  you may do here; do the first thing the welcome suggests.

## set-up

An owner making the application their company's.

- **Starts on:** Home, as the Owner of a new organization made for the
  walk (the skill's section 6), so Getting started leads Home; its mail,
  the address's confirmation among it, in Mailpit
  (<http://localhost:8025>).
- **Personas:** the owner who learns fast.
- **Tasks:** put the company's name and logo on its documents; set its
  time zone; invite a colleague.

## items

Finding, adding and sorting what the company keeps, from Items.

- **Starts on:** Items.
- **Personas:** the novice bookkeeper, the owner who learns fast, the
  warehouse worker, the operations lead.
- **Tasks:** find a raw material in a category; add a packaging item;
  put the uncategorised items into categories; see which products are
  low and open one's stock; change an item's type.

## stock

What is on hand, what of it can be used, who is waiting for it, and
what moved, from Home through Inventory, an item's Where it stands and
Movements (ADR-093).

- **Starts on:** Home.
- **Personas:** the senior who reads only Chinese, the warehouse worker,
  the first-week buyer (Mei).
- **Tasks:** find which lot of an item expires first; find why an
  item's Free is less than its On hand; find who is waiting for an item
  that is short; buy what is low; find what came in and went out of an
  item this month, and how many it had at the start; find what moved on
  one shelf; find when an order's goods came in.
- **For the senior:** the first two tasks, by reading alone: which lot
  expires first, and why Free is less than On hand; then what came in
  and went out of an item this month.
- **For the warehouse worker:** which lot expires first and where it
  is, then why Free is less than On hand, then what moved on that lot's
  shelf.
- **For the first-week buyer:** who is waiting for an item that is
  short, then buy what is low, from Home's Low stock to a purchase
  order filled in, then when a received order's goods came in, and how
  many the item had at the start of this month.
- **Lots (ADR-094):** start tracking lots for an item that holds stock
  and has never had lot numbers; then move part of a lot to a new lot.
  The senior moves part of a lot after the reading tasks; the warehouse
  worker does both after its own tasks; the first-week buyer starts
  tracking after hers. Each says every place they looked for the action
  and did not find it.
- **A count (ADR-101):** count a shelf on a count sheet, from starting
  it to its record: leave one line empty, count one short, finish, send
  a line back at review, submit, then find the corrections in Movements.
  The warehouse worker does it on a phone, after its other tasks; the
  senior reads a submitted sheet, and says what was short, what was not
  counted and who counted. The Owner submits where the persona may not
  correct counts.

## buy

- **Starts on:** Home.
- **Personas:** the first-week buyer (Mei), the operations lead.
- **Tasks:** see what is low; raise a purchase order for it; set a
  reorder point on an item that has none.

## receive

- **Starts on:** the purchase order, or Home.
- **Personas:** the warehouse worker, the first-week buyer (Mei).
- **Tasks:** receive a delivery against its purchase order, recording
  each lot and its expiry; receive less than was ordered; find where the
  goods went; receive a delivery whose box has no lot number, letting
  the application make the code, its expiry not known yet; later, add
  the supplier's lot number and the expiry to that lot (ADR-094).

## make

- **Starts on:** Home.
- **Personas:** the first-week buyer (Mei), the operations lead.
- **Tasks:** plan a run of a made item; release it; close it with what
  it made.

## ship

- **Starts on:** the order, or Home.
- **Personas:** the warehouse worker, customer service.
- **Tasks:** ship a confirmed order; ship part of it now and the rest
  later; tell a customer where their shipment is.

## invoice

- **Starts on:** the shipment's order.
- **Personas:** the novice bookkeeper, the owner who learns fast.
- **Tasks:** issue the invoice for a shipment; credit a returned item;
  find what a customer still owes.

## return

- **Starts on:** the customer's order.
- **Personas:** customer service, the novice bookkeeper.
- **Tasks:** raise an RMA for a damaged item; receive it back; send a
  replacement or credit it.

## send-back

A delivery found damaged goes back to its supplier, from the dock to the
credit (ADR-098).

- **Starts on:** the demo's purchase still to receive, PO-DEMO-18, or
  Home.
- **Personas:** the warehouse worker, the first-week buyer (Mei).
- **Tasks:** receive the zinc on PO-DEMO-18 in a lot, then find that part
  of it is damaged and set that part apart at a place marked not
  available; raise a supplier return for it from the purchase, with the
  reason Damaged and a credit as the answer wanted; add the supplier's
  return number when the supplier gives one; ship the goods back when
  the carrier comes, with its carrier and tracking number, and print the
  paper that travels with them; undo a ship back recorded a day early
  and ship it again; record the supplier's credit note, for less than
  expected; find the return again from the top bar's search; and send
  back stock that came on no purchase here, a lot received by hand from
  its supplier, with a return that names the supplier and a typed price.
- **For the warehouse worker:** receiving, setting the damaged part
  apart, shipping back with the carrier and printing the paper, and the
  undo; the return and the credit are the buyer's, and the worker says
  where they look for what comes next.
- **For the first-week buyer:** raising the return, the supplier's
  return number, the answer, finding the return again, and the return
  with no purchase; and says where they looked to learn what the
  supplier still owes, and whether the supplier's list said enough to
  choose from.
- **Sizes:** the warehouse worker on a tablet held sideways, 1180 × 820,
  then a phone, 390 × 844; the first-week buyer on a laptop, 1366 × 768,
  where the rail first shows, then a desktop, 1920 × 1080.

## lend

Goods that go out for a while and are owed back, from raising the record
to taking the goods back or closing what will not come (ADR-099).

- **Starts on:** the demo's Lent and borrowed page, or Home.
- **Personas:** the warehouse worker, customer service, the senior who
  reads only Chinese.
- **Tasks:** find which lent record is late and who holds its goods; lend
  two units of an item to a customer for a show, with a day back and a
  contact, and see that stock has not moved; hand it over, choosing a lot
  by hand that expires before the day back and reading the amber line;
  print the paper that goes with the goods; take part of it back, one
  damaged, onto a place marked not available; move the day back with a
  reason; close what will not come back as lost, and undo that close; find
  where an item's lent units are from Inventory, and why one lent lot's
  row offers only "Take it back first"; and record goods borrowed from a
  supplier, give part back and record the rest lost here.
- **For the warehouse worker:** handing over with the lots and shelves,
  printing the paper, taking back in parts with the damaged shelf, and the
  undo of a take-back; the record and its day back are customer service's,
  and the worker says where they looked to learn what is late.
- **For customer service:** raising the record, finding what is late,
  moving the day with a reason, closing what will not come back, and
  recording borrowed goods; and says whether Lent and borrowed's filters
  said enough to choose from.
- **For the senior:** by reading alone: which record is late and who holds
  it, what Stock says of a lent item beside On hand, and why its lent row
  has no actions; then the Borrowed tab's late record, in 中文.
- **Sizes:** the warehouse worker on a tablet held sideways, 1180 × 820,
  then a phone, 390 × 844; customer service on a laptop, 1366 × 768; the
  senior on a phone, 390 × 844.

## consign

Goods at a store that stay ours until the store reports them sold, from
raising the record to the store's report, its sale and what a wrong one
undoes (ADR-099, its second branch).

- **Starts on:** the demo's Lent and borrowed page, its On consignment
  tab, or Home.
- **Personas:** the warehouse worker, customer service, the senior who
  reads only Chinese.
- **Tasks:** find which consignment record is past its next report due
  and which store holds it (CSG-000001, Kerrisdale Natural Health); consign
  30 units of an item to a store with a next report due, and see that
  stock has not moved; hand it over, a lot with fewer days left than the
  store asks being left to choose by hand, and read the amber line;
  print the paper that goes with the goods; report 5 of it sold on the
  store's own report number (KNH-0412 is the demo's), reading what the
  dialog says it will make before saving, and find the sale it made and
  its draft invoice; move the next report due; report the same number
  again and read the amber line; void the report's shipment on the sale
  after deleting its draft, and see that the sale is cancelled and the
  report undone on the record; take part of what is left back and close
  the record; and find where the store's goods are from Inventory and
  from the store's page, and why a store's pile has no actions.
- **For the warehouse worker:** handing over with the lots and shelves,
  the lot the store's minimum leaves out, printing the paper and taking
  back; the record, its day and the report are customer service's, and
  the worker says where they looked to learn what is past its report.
- **For customer service:** raising the record, finding what is late,
  reporting what the store sold, the sale and its invoice, the void of a
  wrong report, and moving the next report due; and says whether the
  words, Next report due, Sold through and Still with them, said what
  each means.
- **For the senior:** by reading alone: which record is past its report,
  what Stock says of an item on consignment beside what is lent, what
  the void's warning says will happen to the sale, and why the store's
  pile has no actions, in 中文.
- **Sizes:** the warehouse worker on a tablet held sideways, 1180 × 820,
  then a phone, 390 × 844; customer service on a laptop, 1366 × 768; the
  senior on a phone, 390 × 844.

## trace

- **Starts on:** the lookup in the top bar.
- **Personas:** the operations lead, customer service.
- **Tasks:** follow a lot to every customer who received it; find the
  lots a made lot was made from; recall a lot part of which was moved to
  another lot: every customer who received any of it, through either
  lot, and where what is left of it is now (ADR-094).

## on-the-road

- **Starts on:** Home, on a phone.
- **Personas:** the sales rep on the road.
- **Tasks:** check whether a product can be promised by Friday; find
  where a customer's order is; raise an order from the phone.
- **Sizes:** a phone, 390 × 844, and the iPhone Duo closed, about
  466 × 678: the rep is on the road, never at a desk.
