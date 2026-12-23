---
status: accepted
date: 2026-12-17
areas: [docs, ops]
amends: [ADR-058]
amended-by: [ADR-101]
---

# ADR-100 — A demo organization: filled through the application's own API by one script, run again at will (amends ADR-058)

## Context

The maintainer leaves the company at the end of December 2026, and the
application is handed over shown working, on made-up data. On 17
December the plan was to show it in person for 15 minutes, on a small
set typed by hand into one organization on the live site. The company
had no time for that, and the maintainer none for an hour of typing. He
asked for a way to fill a demo that is easy and can be used again: by
him now, and by whoever has an Owner's sign-in after he leaves.

What exists does not do it:

- `npm run seed:demo` writes through the services, in process, so it
  needs the database's own address and password. It refuses where
  `NODE_ENV` is production, though from a laptop pointed at the live
  database it would not; it makes nine team accounts that sign in with
  one password the public repository prints; and its files would land
  on the laptop's disk, not in the live file store. After December
  nobody holds the live database's password (the handoff's H2a).
- ADR-058 deferred "Try it with sample data", a filled organization to
  click around in, "from the demo seed", needing its own decision on
  where the sample lives and how it is cleared. This is that decision,
  for one shared demo organization.
- One person belongs to one organization (ADR-077's Deferred), so a
  practice organization for each person, as Xero's Demo Company is,
  waits on that.
- Render's free tier allows one database for each account, so a
  separate demo site, as Open decisions' "A public demo" has it, needs
  another provider.

### Requirements, as confirmed

Played back and confirmed on 17 December 2026, with the choices DL1a,
DL2a, DL3a and DL5 as changed (built from that evening), and DL4 as
changed by the maintainer: demo accounts with addresses that are not
the staff's own.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | One command fills a demo organization on any site, signed in as its Owner: the password typed at a hidden prompt, or given on standard input, never in a file or the command line | It runs against the laptop's site and the live one | 3, 5, 11 |
| R2 | It refuses an organization not marked as a demo, before it writes anything: the name must hold the word Demo, and the command must name the organization exactly | A test: an organization named otherwise is refused, and no write is sent | 3 |
| R3 | A dry run by default, listing what it would make and what it would pass over; it writes only when told to | A test: a dry run sends no write | 3 |
| R4 | Safe to run again, and it goes on where a run stopped: what exists by its code or its `DEMO-` reference is passed over, and an order goes on from the status it has | The proof's second run makes nothing; a test where a run stops after an order's creation | 4, 5 |
| R5 | It stays under the live site's limit, 100 requests a minute for each route and person; when told to slow down it waits as told, and a 502 or 503, the free instance waking, is tried again a few times | A test with a stand-in server that answers 429, then 503 | 3 |
| R6 | The set (below) is made through the routes the screens use, so every rule, the stock ledger and the audit log apply, and Home has work to show | After the proof, Home's counts read To receive 1, To ship 1, Low stock 1 and Expiring soon 1 or more, and a lot's trace names its customer | 4, 5 |
| R7 | It makes no account, prints and keeps no password, and uploads no image (#917) | Read in the code and in the run's output | 3, 8 |
| R8 | It ends by listing what it made and passed over, with counts, and the address to open | The run's last lines | 3 |
| R9 | The set is a file of the repository; another file can be given instead, in the same shape, so the company's own items, places, partners and opening stock can come in by the same tool once they agree, from the ignored `tmp/` (the handoff's H4a) | A test that loads a second, smaller file | 4 |
| R10 | A runbook says how to fill, refill and start a fresh demo organization, and how to make its accounts; the README's "Which tool, when" names the command; the handoff says it is done | The three docs say so | 6 |
| R11 | The demo's accounts are one for each person, each at a plus-address of one mailbox the company keeps (as `office+demo1@…`), invited by email, so every address is confirmed and every email arrives: a forgotten password can be reset, and nothing bounces | The runbook says how and why | 6 |

### Checked before drafting

Read on `main` at 17758157, from `tmp/adr-100-demo-loader/check.txt`
(docs and ops: 29 open issues, 13 read whole, with #552 and #917
named).

- **Fired, and taken here:** none.
- **Not fired, and left:**
  - #917, two images at once taking the free instance down: the
    loader uploads no image (R7), so it adds nothing for #917 to
    break.
  - #769 and #753: their boxes wait on `docs/runbooks/services.md`,
    `scripts/fix-issue/` and render.md's "Before real customers'
    data", none of which this changes.
  - #292, #467 and #645, `when-touched` in docs and ops: none of their
    files is changed.
  - #802, #894, #899 and #226: scripts and checks this does not touch.
- **Found while checking:** #552's comment of 10 November chose the
  application's own CSV import for the earlier project's data, and
  considered and did not choose a one-off script; the handoff's H4a, of
  9 December, chose a one-off loader through the API for December,
  "a tool and not the import". This tool is that loader, so R9 holds
  it; #552 keeps the import, for after the handover. A comment on
  #552 says so after the merge.
- **What fake addresses would cost, read in the code:** a sign-in from
  a browser the account has not used before is emailed to it
  (`server/src/core/auth/account-event.service.ts`), and so are a
  reset and a password change; an invitation accepted by a copied link
  leaves the address unconfirmed, so the account sees the banner on
  every page and may not invite (`invitation-acceptance.service.ts`,
  confirmed only when the invitation was emailed). Every email to an
  address that does not exist bounces, and the application sends
  everything from one Resend account, whose sending a high bounce rate
  can stop for every organization. Addresses are compared lower-cased
  and nothing more, so `+demo1` and `+demo2` are two accounts. Hence
  R11.

## Decision — one script, through the application's own API (DL1a)

`scripts/demo-load.mjs`, Node's own `fetch` and `readline`, no new
package. It signs in as a person does, `POST /v1/auth/login`, and
keeps the session's cookie; it reads each route's shape from
`server/openapi.json`. `--site` is the address people open, its API
under `/api` as the client reaches it; `--api` names the API itself,
as `http://localhost:3000`.

So it needs no database password and no secret, runs from any machine,
and is refused what the person would be refused. Its tests run it
against a stand-in server, beside the other scripts' tests (`node
--test scripts/`).

## Decision — the guard: the word Demo, and the organization named (R2)

The organization's name, as the signed-in session reads it, must hold
"Demo", in any case, and `--org` must give that name exactly. Either
missing, it stops before its first write and says which. A real
company's organization cannot be filled by a slip of the command, and
renaming one to pass the guard is a deliberate act.

## Decision — the set (DL2a)

Every row made-up, every partner's name ending "(demo)". Days are
counted from the day of the run, so what is soon to expire stays soon.

- **Places:** a site, Main warehouse (MAIN), with three shelves, A-01
  to A-03, and a bin, Returns to check (RTN), not available for
  picking.
- **Items:** three products tracked by lot, VC-60, FO-90 and MAG-120;
  one packaging item, BOX-S; one supply, GLOVE-M; the last two not
  tracked.
- **Partners:** two suppliers and two customers.
- **Purchases:** two received and closed, one of them in two lots of
  VC-60 with two expiry days and a lot of FO-90 that expires within the
  organization's soon; one confirmed and not received.
- **Sales:** two shipped by their pick lists, the earliest lot first;
  one confirmed and not shipped; one left a draft.
- **Opening stock:** GLOVE-M received with no order, as Opening stock,
  the way the company's own stock would first come in (R9); and a
  reorder point on it above what is on hand, so Low stock shows it.
- **The base currency,** CAD, set only where none is set yet.

No invoice: issuing one needs the organization's registered address
and a tax code, which are the company's to choose.

## Decision — no reset; a fresh organization instead (DL3a)

Nothing the script does deletes. A demo that people have muddled is
left, and a new one is filled: an organization started by sign-up
while it is open, or by `npm run org:invite` for whoever holds the
database's password, named with Demo, then the script. The old one is
closed by its Owner, as ADR-070 has it. A reset that empties an
organization would delete rows on the live database by a script, the
one thing this ADR keeps away from.

## Decision — the demo's accounts (R11)

Each person who tries the demo gets an account of their own in the
demo organization, separate from any real account they will have, so
the one-organization rule never meets them. The Owner invites each at
a plus-address of one mailbox the company keeps, by email, never by a
copied link, and accepts each invitation from that mailbox, choosing a
password of 15 characters or more. Admin for whoever tries the tasks,
Viewer for whoever looks. The script makes none of them (R7).

## Decision — how it behaves

| Where | You do | What happens | You land | Back |
| --- | --- | --- | --- | --- |
| A terminal | `node scripts/demo-load.mjs --site <address> --email <owner> --org "<name>"` | Asks the password, hidden; signs in; checks the guard; lists what it would make | The list, and the line to run with `--yes` | Nothing was written |
| The same | The same with `--yes` | Makes each row in order, a line each, pausing where the limit asks | What it made and passed over, with counts, and the address | Run again: it passes over what exists |
| The same | A refusal from the site | Stops at once, printing the route, the refusal's words and what was made before it | The refusal | Mend the cause, run again |
| The same | The wrong organization | Stops before any write, naming the guard's part that failed | The message | Name it, or rename it with Demo |

No screen changes, so the feature has no wireflow board and no screen
states.

## Considered and not done

- **`seed:demo` made safe for the live database.** Richer at once, but
  it needs the live database's password, which nobody holds after
  December, and its accounts and files would need changing.
- **A practice organization for each person.** The industry's best
  form, as Xero's Demo Company: it waits on one person in two
  organizations (ADR-077), several days of its own.
- **A separate demo site, reset each night.** Open decisions' "A
  public demo": Render's free tier gives one database for each
  account.
- **Accounts at made-up domains.** Resets cannot reach them, the
  banner never leaves them, and their bounced emails put the one
  sending account at risk.
- **One shared demo account.** Everything would be done under one
  name in the Activity log, and a password changed by one would lock
  out the rest.

## Deferred — each with what brings it in

- **A practice organization for each person** (ADR-058's sample data
  for every member). Trigger: one person in two organizations
  (ADR-077's Deferred), or a prospective customer asking to explore
  first.
- **Reading the company's own CSV files.** Their columns become the
  set's shape by hand once. Trigger: the company's yes to loading its
  data (the handoff's H4a).
- **Invoices and the full demo's breadth** (production runs, returns,
  goods lent and on consignment). Trigger: someone asking to see one
  of them in the demo.
- **Images.** Trigger: #917 fixed, and someone asking for pictures.

## Consequences

- A script and its tests in `scripts/`, its set beside it, a runbook
  and two lines in the docs. No API change, no migration, no screen,
  and nothing in `server/` or `client/`.
- `scripts/` is code to CI, so the branch takes the full verify
  before its push.
- The live site keeps a demo organization from the evening the
  branch merges, and anyone with its Owner's sign-in can fill another.
- The build order: (1) this ADR and the handoff; (2) the
  dependencies; (3) the script's frame: arguments, sign-in, guard,
  dry run, pacing and report; (4) the set and its writes; (5) a proof
  on the laptop, which commits nothing; (6) the runbook and the docs;
  (7) the dependencies again; (8) the reviews; (9) the second review;
  (10) the full verify, the push and the pull request; (11) the run on
  the live site, by hand; (12) the as-built.

## Amendment (December 2026) — as built (#925)

Built on 17 and 18 December 2026 (Vancouver) on
`adr-100-demo-loader`, from `main` at 17758157, by its brief, versions
1 and 2, in the ignored `tmp/adr-100-demo-loader/`: 15 commits and
this as-built, pull request #925. No API change, no migration and no
screen: a script, its tests, its set, a runbook and two rows in the
docs. Every decision above stands except where this says otherwise. A
choice made while building is U1a, S1a, E1a or W1a. A finding of its
reviews is "review N", of its second review "second review N".

### The requirements

| R | Outcome | What differs from the table above |
| --- | --- | --- |
| R1 | Met, and added to | Run on the laptop (step 5) and on the live site on 18 December. Plain `http` is refused before the password is asked, but to `localhost`, `127.0.0.1` and `::1`, for `--site` and `--api`, since it would carry the password unencrypted; a redirect stops the run and names where it leads (review 1) |
| R2 | Met, and stricter | Demo must stand as a word of its own, in any case: `Demonstration` and `Demo2` are refused. Seen refusing on the live site on 18 December, an organization named otherwise: it signed in, wrote nothing and signed out |
| R3 | Met | A dry run sends the sign-in and the sign-out and no other write. Its sign-in counts as one: the first on an account is emailed to its Owner (review 4) |
| R4 | Met, and added to | Every write carries the look-up a second run uses, and a write with none is refused unsent. After a dropped connection or a 502, 503 or 504 it reads its row again and sends only what is still missing; a 429 is sent again as it is (review 2). A 504 on an order's or opening stock's create stops the run instead, to be run again in a minute, since no unique key stops a second one (second review 16, S1a) |
| R5 | Met | At most 90 requests a minute on each route. A 429 waits as told, five times at most for one request, which the requirement did not say. Neither the laptop nor the live site made it wait, so the 429 and the 503 waits are proved by the stand-in's tests alone |
| R6 | Met | On the live site Home read To ship 1, To receive 1, Low stock 1 and Expiring soon 1; the lot's trace was read on the laptop's proof. Home also reads Stock value, Waiting for a cost 1: opening stock arrives by Receive stock, which takes no cost |
| R7 | Met | The routes it may never call are a list in the script, held against `server/openapi.json` by a test |
| R8 | Met | A pass-over line gives the API's status word, as "fulfilled" where the screens say Closed; RTN's "not for picking" is a kind of its own in the counts |
| R9 | Met, with a limit | Every list of the file is optional, and the file is checked whole before the first request, a wrong field named with its place. A lot's expiry is days from the run's day, so a company's real dates need the shape widened first (Deferred, below) |
| R10 | Met | `docs/runbooks/demo.md`, seven sections; a row in `docs/README.md` and in the README's "Which tool, when"; the handoff with this commit |
| R11 | Met, and changed for now | The mailbox behind the plus-addresses is the maintainer's own work inbox, by his word, until he leaves: before then the demo's accounts are invited again at an inbox that stays, and a second Owner is made there. A plus-address was seen to work on 18 December: the application's own confirmation email arrived at one |

### Choices made while building

- **The script signs in under a name of its own** (review 4), the
  same each run, so only its first sign-in on an account is emailed,
  and one more after 90 days without a run, when the server has
  forgotten it (second review 13). **U1a:** the email's Browser line
  still reads "Unknown browser", since the server's parser names no
  agent it does not know; the runbook says that is expected, and
  naming it is deferred, below.
- **S1a, the second review's four, all taken:** 13 and 14 as written;
  15 as words alone, the header and the runbook now saying that a
  sign-in whose answer was lost leaves a session that ends by itself
  after two idle hours; 16 as R4's row has it.
- **E1a, left:** a dropped connection on an order's or opening
  stock's create is still sent again, two seconds later and after its
  look-up. A second row needs the server to be still saving then,
  which a 504 signals and a dropped connection rarely does; the worst
  case is one more made-up order, cancelled by hand. Idempotency keys
  cure it, below.
- **Review 3a:** `brief-step` and `/fix-issue` point to `CLAUDE.md`'s
  "Before committing and pushing" instead of copying it, so the
  exception for a branch of Markdown alone has one home.
- **Roles are read and printed, not checked:** an Admin may run it,
  and the server refuses what the person may not do.
- **Every order line in the file carries a price,** since a sale is
  not confirmed without one (ADR-046).
- **W1a:** the code scanning fix, below, took the full verify before
  its push, as every push of code does.

### The reviews

- **Step 8,** the prompt audit, `/simplify`, `/code-review` and
  `/production-readiness security`: 12 findings. Fixed: 1, 2, 3a and
  4, each a commit, each but 3a with a test that failed first. Left,
  as the pull request says: 5 to 12, `/simplify`'s refactors and
  about 15 needless reads in a first run of about 75 requests, none
  near a limit.
- **Step 9, the second review:** four, 13 to 16, none a regression,
  all taken (S1a).
- **On the pull request:** Claude Code Review found nothing. Code
  scanning raised one alert, High, "Incomplete string escaping or
  encoding", in `scripts/demo-load.test.mjs`: a route escaped for
  three characters alone before it went into a regular expression.
  The test now compares the line's start as plain text. Pushed on its
  own (cff177cb), the check green on that push.

### The run on the live site, 18 December 2026

Two dry runs listed 44 rows to make and wrote nothing. The run with
`--yes` made all 44 and ended `DONE`, in 24 seconds by the shell's
clock, the password's typing included, with no wait and no retry. A
dry run after it read 0 to make in every kind. The organization is
named Panivo Demo; its Owner is at a plus-address.

### Time

Steps 2 to 7 took 44 minutes by the loop's clock against 3 hours 40
guessed: a script branch's steps took about a fifth of guesses made
from a feature branch's. Step 8 took 5 minutes for its findings and
14 for its fixes, step 9 took 3, and step 10 took 48, 42 of them the
full verify.

### Deferred, added by the build

- **Invoices and the full demo's breadth: fired on 18 December,** by
  the maintainer's ask once the live run was read. It is the next
  branch's, which amends this ADR again.
- **Idempotency keys on the server's creates,** so a retried create
  cannot make a second row, and E1a's case with it. Trigger: a client
  other than the browser that writes in earnest, as the import
  (#552).
- **The security email naming a script it knows.** A server change,
  with its words in three languages. Trigger: someone taking the
  email for a stranger's sign-in, or a second script that signs in.
- **A lot's real expiry date in the set's shape.** Trigger: the
  company's yes to loading its data (the handoff's H4a).

## Amendment (December 2026) — the wider set

The demo of #925 holds stock, purchases and sales. On 18 December
2026, once its run on the live site was read, the maintainer asked
for the rest of what the application does: a bill of materials and
production runs, invoices, returns, goods lent, borrowed and on
consignment, a licence. That is the Deferred line above, "Invoices
and the full demo's breadth", whose trigger is someone asking. Chosen
that day: DS1a, a branch of its own after #925's merge,
`adr-100-demo-wider`, from `main` at 4cf2e781; DS2a, a made-up
registered address and tax number so that invoices issue; WQ1b, the
opening stock given its cost; and for WQ2 both, a kit and a product
made from raw materials. Every decision above stands: one script,
the guard, a dry run first, nothing deleted, no account and no file.

### Requirements, as confirmed

Played back and confirmed on 18 December 2026. W, so that no number
meets R1 to R11 above.

| W | What | Done when | Step |
| --- | --- | --- | --- |
| W1 | The same command and the same file gain the rows below; each new list of the file is optional, so the set of #925 and a company's smaller file still load | A test loads the set of #925 unchanged, and a file of places and items alone | 3, 4, 5 |
| W2 | The organization's papers, made-up and plainly so: a registered address and a tax number, each set only where none is set; a tax code; a billing address on each demo customer that has none | An invoice issues in the proof | 3 |
| W3 | The invoice of `DEMO-S1`'s shipment issued; the invoice of `DEMO-S2`'s left a draft | Home reads Invoices, To issue, 1 or more; Getting started's "Ship and invoice an order" is done | 3 |
| W4 | The opening stock given its cost (WQ1b) | Stock value's Waiting for a cost no longer lists it | 3 |
| W5 | Something made from raw materials (WQ2b): two new materials bought and received by a fourth purchase, a new product with its bill of materials, one run finished into a lot and closed, one released and in progress | Home reads Production, In progress, 1; the finished lot's trace names its material's lot | 4 |
| W6 | A kit (WQ2a): a new item made of one each of the three products of #925 and a box, its bill of materials, one run finished into a lot | The kit's lot's trace names the three products' lots, and through them their supplier | 4 |
| W7 | A licence that expires in 30 days, on the made product's bill of materials | Home reads Licences expiring, 1 | 4 |
| W8 | A customer's return on `DEMO-S2`: authorized, its goods received into Returns to check, left open | Home reads Returns from customers, Open, 1 | 5 |
| W9 | A return to a supplier on `DEMO-P2`, damaged boxes: shipped back, waiting for the supplier's answer | The list of returns to suppliers shows it waiting | 5 |
| W10 | Goods lent: one loan handed over and due in 14 days; one handed over and due on the run's day, so late from the next day | Lent and borrowed lists both; the second reads late once the day has passed | 5 |
| W11 | Goods borrowed: one record, to give back in 7 days | The Borrowed tab lists it | 5 |
| W12 | Goods on consignment: one record at a demo store, a new partner, handed over, part of it reported sold | The Consignment tab shows what is left at the store, and the reported sale's draft invoice exists | 5 |
| W13 | Every new row has the look-up a second run uses, so a second run makes nothing and a stopped run goes on; a create that no unique key protects stops on a 504, as an order's does | The proof's second run reads 0 made; a test loses each new write's answer | 3, 4, 5, 6 |
| W14 | An organization that holds the set of #925, as Panivo Demo on the live site does, gains the new rows alone | The proof fills one from #925's file, then from the new one | 6 |
| W15 | The runbook says what the set now holds and what Home reads after a fill; the handoff says it is done | The docs say so | 7 |

### Checked before drafting

Read on `main` at 4cf2e781, from `tmp/adr-100-demo-wider/check.txt`
(docs and ops: 29 open issues, 13 read whole, with #552 and #917
named), and in `server/openapi.json` and the services for each route
the rows need.

- **Fired, and taken here:** this ADR's own Deferred line, "Invoices
  and the full demo's breadth".
- **Not fired, and left:** #917 (still no image, R7); #769 and #753,
  #292, #467 and #645, #802, #894, #899 and #226, whose files this
  does not change; #552, which keeps the in-app import.
- **Found while checking, in the code:**
  - a lent record's Expected back, a borrowed record's day and a day
    moved are each refused when already past
    (`server/src/modules/loans/lent-records.service.ts`,
    `assertNotPast`). So nothing is late on the day of a fill: one
    loan is due that day, and late from the next (W10);
  - issuing an invoice is refused without a tax code on every line,
    the organization's registered address and the customer's billing
    address, and without the organization's tax number where tax is
    charged (`server/src/modules/invoices/invoice-issuing.service.ts`).
    Hence W2;
  - Receive stock takes no cost, so opening stock waits for one; a
    cost is set through `PUT /v1/costs/valuations/{id}` (W4);
  - a licence belongs to no item by itself: a bill of materials names
    it (W7).

### Decision — the organization's papers, made-up and only where none is set

The registered address is 1 Demo Street, Vancouver, BC, V0V 0V0,
Canada; the tax number holds the word DEMO; the tax code is "GST 5%
(demo)", one component at 5%; each demo customer's billing address is
a Demo Street number of its own. None can be taken for a real
company's. The address and the tax number are written only where the
organization has none, and a customer's address only where the
partner has none: a company that has typed its own keeps them. They
are written only past the guard, as every row is.

### Decision — the rows added

Every reference starts `DEMO-`, and every new partner's name ends
"(demo)", as in #925's set. Days are counted from the run's day.

- **Bought:** a fourth purchase, `DEMO-P4`, from the first supplier:
  a raw material tracked by lot, zinc powder by the kilogram, and
  empty bottles; received and closed.
- **Made from them (WQ2b):** a new product, zinc tablets by the
  bottle, tracked by lot; its bill of materials, promoted, naming the
  licence; a run finished into a lot and closed; a second run
  released and left in progress.
- **A kit (WQ2a):** a new item, tracked by lot, of one bottle each of
  VC-60, FO-90 and MAG-120 in a BOX-S; its bill of materials; one run
  of ten, finished into a lot and closed. Its lot's trace runs back
  through three lots to two suppliers.
- **A licence,** its number holding DEMO, expiring 30 days after the
  run.
- **Invoices:** `DEMO-S1`'s issued on the run's day; `DEMO-S2`'s a
  draft.
- **The opening stock's cost,** a made-up price in the base currency.
- **A customer's return** on `DEMO-S2`, two bottles of FO-90, to be
  credited: authorized, received into Returns to check, left open.
- **A return to a supplier** on `DEMO-P2`, ten damaged BOX-S, a
  credit wanted: shipped back, no answer yet.
- **Lent:** six MAG-120 to the second customer, to show, due in 14
  days; two VC-60 to the first, to try, due on the run's day.
- **Borrowed:** one label printer from the second supplier, described
  in words, to give back in 7 days.
- **On consignment:** a third customer, a store; twelve VC-60 handed
  over, four reported sold through the run's day.

The quantities leave `DEMO-S3`, confirmed and not shipped, the stock
it needs.

### Decision — where each row is found again

A second run finds a tax code by its name, a licence by its number,
an item, a partner and an order by its code or reference as before, a
bill of materials by the item it makes, a run by its reference, an
invoice by its shipment, a customer's return by its sale, a return to
a supplier by its number, a lent or borrowed record by the partner's
reference it carries, a report of sales by its report number, and a
cost by the stock no longer waiting for one. A row found goes on from
the state it is in, as an order does. A create that the database
holds unique by none of these stops on a 504, to be run again, as
S1a set for an order's.

### How it behaves

The interaction table above stands: nothing changes in the command,
its flags or its report but the kinds it counts. No screen changes,
so there is no board.

### Considered and not done

- **`seed:demo` on the live site, for its breadth.** It needs the
  database's password and makes accounts with a printed password, as
  above.
- **Something already late.** The server refuses a past day, and
  writing one by SQL is what this ADR keeps away from.
- **Credit notes, price lists, exchange rates and images.** Nobody
  asked for them; images wait on #917.

### Deferred — each with what brings it in

- **A count sheet's rows.** Trigger: the count sheet's own branch,
  which adds them in its brief.
- **A feature's rows in the set, as a rule.** From here a branch that
  adds a feature a person can see adds its rows to the set in the
  same branch. Trigger: the next such branch; the rule is written
  into `docs/engineering.md` with it.

### Consequences

- The set, the script and its tests grow; the runbook's first section
  and its Home counts change. No API change, no migration, no screen,
  nothing in `server/` or `client/` but lock files.
- Panivo Demo on the live site gains the new rows by one more run,
  keeping what people did there.
- The build order: (1) this amendment and the handoff; (2) the
  dependencies; (3) the papers, the invoices and the cost; (4) what
  is made, and the licence; (5) the returns and the goods with
  others; (6) a proof on the laptop, which commits nothing; (7) the
  runbook; (8) the dependencies again; (9) the reviews; (10) the
  second review; (11) the full verify, the push and the pull request;
  (12) the run on the live site, by hand; (13) the as-built.

## Amendment (December 2026) — the wider set as built (#926)

Built on 18 December 2026 (Vancouver) on `adr-100-demo-wider`, from
`main` at 4cf2e781, by its brief's versions 1 and 2, in the ignored
`tmp/adr-100-demo-wider/`: 17 commits and this as-built, pull
request #926. No API change, no migration and no screen. Every
decision of the amendment above stands except where this says
otherwise. A choice made while building is M1b, P1a, F1a, S2a or W1a;
a finding of its reviews is "review N", numbered on from step 9's 1.

### The requirements

| W | Outcome | What differs from the table above |
| --- | --- | --- |
| W1 | Met, and stricter | #925's set is kept in the tests as the current set with the new lists taken out, held to the SHA-256 of its file at 4cf2e781. A value a later run finds its row by (every code, reference and number, a lot, the return's reason, the tax code's name) is refused with a space at either end, since the server trims it (review 18) |
| W2 | Met, and changed | The tax number reads `DEMO 000000000 RT0001`. A customer gains the set's billing address where it has no active billing address, whatever other address it holds (review 2), not only where it has none. The store of W12 gets one too |
| W3 | Met | `DEMO-S1`'s invoice issued on the run's day, `DEMO-S2`'s a draft with no tax code. Invoices, To issue, reads 2, the second draft the store's report's (W12). Getting started's "Ship and invoice an order" is done |
| W4 | Met, with a limit | 9.50 in the base currency. The stock waiting for a cost is found by its item, lot, quantity and "opening", since the server links a receipt to nothing waiting (review 10, Deferred) |
| W5 | Met, and changed | Made at a new place, MAIN/PROD, Production area (M1b), not "released from MAIN": stock and runs sit only at a place with nothing inside it (ADR-024), and a release from a whole site is #667's. Each component comes from its own shelf by the release's per-line sources (ADR-032); nothing is moved first. MAIN/PROD stays available (P1a): usable stock already leaves out what a released run was issued |
| W6 | Met | The kit, `KIT-3`, ten made by `DEMO-R2`; its lot expires with `FO90-A`, the earliest lot it is made from, so Expiring soon reads 3 lots (`FO90-A` at A-02 and at RTN, `KIT3-A` at PROD) |
| W7 | Met | `DEMO-NPN-0001` on the tablets' bill of materials. The kit's carries none, so an organization that requires a licence would refuse its release |
| W8 | Met, and changed | Found by its sale and by its reason, which ends "(demo)" and is matched whole, so a return a person raised on `DEMO-S2` is never taken (review 1) |
| W9 | Met | `DEMO-SR1` is the supplier's own return number; the return's own comes from the organization's series |
| W10 | Met | `DEMO-L2`, back on the run's day, reads late from the next; the server refuses a past day |
| W11 | Met | Described in words. The file also takes an item, which nothing uses (review 9, left) |
| W12 | Met | A store, `DEMO-CUS-3`, Corner Wellness Store (demo); `DEMO-C1`, twelve VC-60, its report due 30 days after the run; four reported sold at 11.00, eight left at the store |
| W13 | Met, and turned round | The amendment's "a create that the database holds unique by none stops on a 504" is reversed (review 7): a 504 stops every write but the seven creates a unique index keeps to one (tax codes, places, items, partners, reorder points, licences, invoices), state changes and settings included; a second run goes on. After a dropped connection, a 502 or a 503 every write still looks again first (review 17). A state change's retry takes a record not found as not done (review 5) |
| W14 | Met | On the laptop, an organization filled from #925's file gained the new rows alone and read as a fresh one did; then on the live site |
| W15 | Met | `docs/runbooks/demo.md`: the set kind by kind, what Home reads after a fill with all fifteen tiles, and the spaces check; the handoff with this commit |

### The reviews

- **Step 9,** `/simplify`, `/code-review`, `/production-readiness`'s
  security section and the prompt audit: 16 findings. Fixed (F1a): 1,
  2, 3, 5, 6 and 7, each a commit with a test that failed first; 1 as
  improved, the reason marked "(demo)"; 7 the chat's addition, so that
  a write left unmarked fails safe. Left, as the pull request says: 4,
  8, 9, 10 and 11 to 15. The prompt audit (16) found nothing to change.
- **Step 10, the second review:** 4 findings, no regression. Fixed
  (S2a): 17, two comments; 18, widened from two fields to every value
  a later run matches by, lot codes among them; 20, two header lines
  wrapped. Left 19, two tests of one stop.
- **On the pull request:** Claude Code Review found nothing. Code
  scanning raised one alert, High, "Incomplete string escaping or
  encoding", in the spaces test: a field's place escaped for three
  characters alone before it went into a regular expression, the same
  as on #925. The test now compares plain text (10335969), pushed
  after the full verify (W1a), the check green on that push.

### The proof and the live run

- **On the laptop, step 6:** two fresh organizations, one filled from
  #925's file first, then each from the new set; every row's "Done
  when" met, the two read alike on 42 dumps, and a second run made
  nothing. A hand-over from a whole site and a return shipped back
  with no places given met a real server here first, and held.
- **On the live site, 18 December:** the dry run listed #925's rows as
  passed over and the new ones to make; the run with `--yes` made them
  all, `DONE`, in 48 seconds by the shell's clock, the password's
  typing included, with no wait and no retry; a dry run after it read
  0 to make in every kind. Home read the runbook's table, all fifteen
  tiles, and "Nothing is late today".

### Time

Steps 2 to 8 took 60 minutes by the loop's clock against 97 guessed:
2, 6; 3, 12; 4, 10 and then 9 after M1; 5, 12; 6, 6; 7, 4; 8, 1. Step
9 took 6 minutes for its findings and 18 for its fixes, step 10 took
3, and step 11 took 48, 42 of them the full verify. A script branch's
steps took about three fifths of guesses made from #925's own minutes.

### Deferred, added by the build

- **Receive stock taking a unit cost for opening stock,** or its answer
  naming the row it leaves waiting, so a cost is never found by
  matching fields (review 10). Trigger: the import (#552), or a
  company's opening stock loaded by this script.
- **A release from a whole site naming the place rule** in its
  refusal, which now reads as a shortage (review 8). Trigger: #667.
- **The script's own tidy-ups,** reviews 4, 9 and 11 to 15. Trigger:
  the next branch that adds rows to the set, which reads them first.

## Amendment (December 2026) — the set gains a count sheet (ADR-101)

"A count sheet's rows" fires with
[ADR-101](0101-the-count-sheet.md), whose brief adds them: one sheet
submitted, with one line short, one over and one not counted, each
with its look-up so a second run makes nothing. "The script's own
tidy-ups" fires with it, read first by that step and taken only
where it changes the same lines.
