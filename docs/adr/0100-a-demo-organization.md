---
status: accepted
date: 2026-12-17
areas: [docs, ops]
amends: [ADR-058]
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
