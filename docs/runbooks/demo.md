# The demo organization (ADR-100)

How to fill a demo organization with made-up data, fill it again, start a
fresh one, and make the accounts people try it with. Commands are run
from the repository root. Nobody needs the live database's password to
fill one: the script signs in as the organization's Owner, as a person
does, and calls the application's own API.

**Never put a password in a command line, a file, a chat, an issue or a
commit.** The script asks for it and keeps it only to sign in
([section 3](#3-filling-it)).

## 1. What it is

A demo organization is an ordinary organization on the site whose name
holds the word Demo, filled by `scripts/demo-load.mjs` with a made-up set,
so that people can click around a company at work: stock, orders, a lot's
trace. [ADR-100](../adr/0100-a-demo-organization.md) has the decisions.

**All of its data is made up.** Every partner's name ends "(demo)" and its
code starts `DEMO-`, and so does every reference it makes: the purchases
are `DEMO-P1` to `DEMO-P4`, the sales `DEMO-S1` to `DEMO-S4`, the
production runs `DEMO-R1` to `DEMO-R3`, and the returns, loans and the
rest as listed below. The set is `scripts/demo-set.json`:

- a site, Main warehouse (`MAIN`), with three shelves, `A-01` to `A-03`,
  a bin, Returns to check (`RTN`), not available for picking, and a zone,
  Production area (`PROD`), where every production run is made. Stock and
  runs sit only at a place with nothing inside it, so never at `MAIN`
  itself;
- nine items: `VC-60`, `FO-90` and `MAG-120`, tracked by lot; a packaging
  item, `BOX-S`; a supply, `GLOVE-M`; and the materials and what is made
  of them: zinc powder, `ZN-PWD`, a raw material tracked by lot and
  counted in kilograms; empty bottles, `BOTTLE-M`, packaging; zinc
  tablets, `ZN-100`, a product tracked by lot and counted by the bottle;
  and a kit, `KIT-3`, tracked by lot;
- two suppliers and three customers, the third a store;
- four purchases, three received and closed (`DEMO-P4` is the powder and
  the bottles) and one confirmed and not received, and four sales, two
  shipped by their pick lists, one confirmed and one left a draft;
- opening stock of `GLOVE-M`, under a reorder point, so Low stock shows
  it, with a made-up cost, so Waiting for a cost lists nothing;
- **the organization's papers,** so that an invoice can be issued: a
  registered address, 1 Demo Street, Vancouver, BC, V0V 0V0, Canada; a
  tax number, `DEMO 000000000 RT0001`; a tax code, "GST 5% (demo)", one
  tax at 5%; and a billing address on Demo Street for each of the three
  customers. All are made up, and plainly so. **The address and the tax
  number are written only where the organization has none, and a
  customer's billing address only where the customer has none:** what a
  person typed stays. The tax code is passed over where one of that name
  exists;
- two invoices: the one of `DEMO-S1`'s shipment, made with the tax code
  and issued on the day of the run, and the one of `DEMO-S2`'s, left a
  draft;
- a licence, `DEMO-NPN-0001`, from "Demo Licensing Authority", expiring 30
  days after the run, and two bills of materials, each promoted: the
  tablets', from the powder and the bottles, naming the licence, and the
  kit's, of one each of `VC-60`, `FO-90`, `MAG-120` and `BOX-S`;
- three production runs, each made at `MAIN/PROD`, its components taken
  from the shelves they sit on: `DEMO-R1`, 100 bottles of tablets, and
  `DEMO-R2`, ten kits, each finished into a lot and closed, and
  `DEMO-R3`, 100 bottles of tablets, released and left in progress. What
  the first two made sits at `MAIN/PROD`, left to be put away, with the
  components `DEMO-R3` holds;
- a customer's return on `DEMO-S2`, two `FO-90` to be credited, its
  reason ending "(demo)": authorized, its goods received into `RTN` and
  left open; and a return to a supplier
  on `DEMO-P2`, ten damaged `BOX-S` with a credit wanted, number
  `DEMO-SR1`: shipped back, with no answer yet;
- goods lent, `DEMO-L1` and `DEMO-L2`, both handed over from `MAIN`: six
  `MAG-120` to the second customer, to show, back in 14 days, and two
  `VC-60` to the first, to try, back on the day of the run;
- goods borrowed, `DEMO-B1`: a label printer from the second supplier,
  described in words, kept at `A-01`, to give back in 7 days;
- goods on consignment, `DEMO-C1`: twelve `VC-60` handed over to the
  store, its next report due 30 days after the run, and its report
  `DEMO-C1-1` of four sold through the day of the run, which makes the
  store's draft invoice and leaves eight at the store;
- a count sheet of `MAIN/A-01`, submitted: `VC60-A` counted 12, as the
  writes before it leave it, and `VC60-B` 58 for 60, so one correction of
  two bottles and an accuracy of 50%;
- the base currency, CAD, only where none is set yet.

Days in the set count from the day of the run, so the lot of `FO-90` that
is soon to expire is still soon: Expiring soon shows it, and the kit's lot
with it, since a batch expires with the earliest lot it is made from.

**What it does not make:** an account or a picture. Nothing in the script
can call a route that makes an account or uploads a file. Nothing it does
deletes either ([section 4](#4-refilling-and-starting-a-fresh-one)).

**What Home reads after a fill,** in a fresh organization, on the day of
the run:

| Tile | Reads | Shown |
| --- | --- | --- |
| To ship | 1 | by default |
| To receive | 1 | by default |
| Low stock | 1 | by default |
| Expiring soon | 3 lots | by default |
| Stock value · Waiting for a cost | 0 | by default |
| Invoices · To issue | 2 | by default |
| Returns from customers · Open | 1 | by default |
| Production · In progress | 1 | by default |
| Licences expiring | 1 | by default |
| Orders · Draft | 1 | hidden until Customise Home, Show |
| Returns to suppliers · To ship back | 0 | hidden until Customise Home, Show |
| Returns to suppliers · Waiting for the supplier | 1 | hidden until Customise Home, Show |
| Lent and borrowed · Lent | 2 | hidden until Customise Home, Show |
| Lent and borrowed · On consignment | 1 | hidden until Customise Home, Show |
| Lent and borrowed · Borrowed | 1 | hidden until Customise Home, Show |

Home has no tile for count sheets: the one made shows on Inventory, Count
sheets, and its correction in Movements.

- **Expiring soon counts lots at each place:** the three are `FO-90`'s lot
  at `A-02` and at `RTN` (the two returned bottles, not for picking), and
  the kit's lot at `PROD`.
- **Invoices · To issue counts two drafts:** `DEMO-S2`'s and the store's,
  made by the report of what it sold. `DEMO-S1`'s is issued.
- **Nothing reads late on the day of the fill.** The server refuses a
  past day, so the nearest a fill gets to late is `DEMO-L2`, back on the
  day of the run: **it reads late from the next day,** as **1 lent record
  late back** in the panel of what is late, which shows it though the
  Lent tile is hidden.
- **Getting started shows every step done but the team's:** the script
  makes no account.
- **The traces run through the made lots.** The first `VC-60` lot names a
  customer, through `DEMO-S1`. The kit's lot names the lots of `VC-60`,
  `FO-90` and `MAG-120` it is made from, by `DEMO-R2`, and through them
  both suppliers. The tablets' lot names the powder's, from the first
  supplier by `DEMO-P4`.
- **The store holds eight `VC-60`** of the twelve handed over, on the
  Consignment tab.

`npm run seed:demo` is another thing. It stays on the laptop: it writes to
the database directly, makes nine accounts with a password the
repository prints, and is never pointed at the live database.

## 2. A demo organization

The script fills an organization that exists; it makes none. Its Owner
signs up, or is invited, and names it with Demo.

- **On the live site.** While sign-up is open (`REGISTRATION=open`), the
  Owner signs up and names the organization. Otherwise, whoever holds the
  live database's password runs `npm run org:invite` in `server/` and
  gives the Owner the link it prints (it emails nothing): both are in
  [render.md, "Registration and organization invitations"](render.md#registration-and-organization-invitations-adr-078).
- **On the laptop.** The Owner signs up on the development site,
  `http://localhost:5173`, with the API on `http://localhost:3000` (the
  README's Setup). Its email goes to Mailpit.
- **The name** holds the word Demo on its own, in any case, as `Panivo Demo`
  or `demo company`; a word that only contains it, as `Demonstration`,
  does not count. The script checks it again before it writes
  ([section 3](#3-filling-it)).
- **The Owner confirms their email address** with the link in the email
  they are sent, since inviting is refused until it is confirmed
  ([section 5](#5-the-demos-accounts)).

## 3. Filling it

You need Node 26 or newer, as the README says, and a checkout of the
repository. The script uses only Node's own modules, so nothing is
installed.

1. **Wake the site,** on the free tier. The script tries again by itself
   when the site is waking ([section 7](#7-if-it-stops)), but this
   saves its waits:

   ```bash
   curl -s https://web-app-foundation-client.onrender.com/api/health/ready
   ```

2. **Run it as a dry run,** the default:

   ```bash
   node scripts/demo-load.mjs --site https://web-app-foundation-client.onrender.com \
     --email owner@example.com --org "Panivo Demo"
   ```

   - `--site` is the address people open, the one in
     [render.md, "As Render shows it"](render.md#as-render-shows-it-since-23-october-2026);
     the script reaches the API under its `/api`, as the client does.
     On the laptop, use `--api http://localhost:3000` instead, the API
     itself.
   - `--email` is the Owner's, and `--org` the organization's name,
     exactly as the app shows it. Use your own, not these examples.
   - It asks for the password, hidden: nothing shows as you type. With no
     terminal, `--password-stdin` reads the first line of standard input
     instead. Never type the password on the command line, where the
     shell's history keeps it.

3. **Read its list.** It signs in, reads the organization's name and
   your roles, checks the guard, and lists each row it would make
   ("Would make …") and each it would pass over ("Passed over …: it
   exists"). It writes nothing. Check that the line `Signed in as …, in
   "…"` names the organization you mean.

   **The first run on an account emails its Owner,** a dry run too: a
   sign-in from a browser the account has not used before. That is the
   script, which signs in as `demo-load`. The email's Browser reads
   "Unknown browser", and its IP address is that of the computer that ran
   the script: that is expected. A run within 90 days of the last one
   sends none, since the script signs in the same way each time; the
   server forgets a sign-in's browser after 90 days.

4. **Run it for real,** the same command with `--yes` on its end. It
   makes each row in order, a line each, and pauses where the site's limit
   asks. On the laptop a fresh organization took about 3 seconds; on the
   live site the network and a waking instance add to it.

5. **Read the report.** At its end the script prints:
   - the counts by kind, as `item: 9 made, 0 passed over` (a dry run says
     `to make`);
   - the address to open;
   - a last line, `DONE` and exit code 0, or `STOPPED: <why>` and exit
     code 1.

   It signs out before it ends, after a stop too, closing its session
   ([section 7](#7-if-it-stops) says the one it cannot close).

6. **Open the site** and sign in. Home shows the counts of
   [section 1](#1-what-it-is).

The guard refuses, before any write, an organization whose name does not
hold the word Demo or that `--org` does not name exactly, and says which
part failed. A real company's organization cannot be filled by a slip of
the command.

## 4. Refilling, and starting a fresh one

**Refilling is the same command.** The script passes over what exists, a
place by its code in its parent, an item and a partner by their code, an
order by its `DEMO-` reference, opening stock where the item already
holds stock at that place, and a reorder point already set. The wider
set's rows are found as well: a tax code by its name, an invoice by its
shipment, a licence by its number, a bill of materials by the item it
makes, a production run by its reference, a customer's return by its
sale and its reason, so a return a person raised on `DEMO-S2` is left as
it is, a return to a supplier by its number, goods lent, borrowed or on
consignment by the reference they carry, a report of what a store sold
by its number, and a count sheet by its place, the latest there not
cancelled. It makes what is missing, so it also goes on where a
run stopped:

- an order found as a draft is confirmed;
- a confirmed purchase receives what each planned lot still lacks, never
  twice;
- a sale is shipped only where nothing has shipped, by its latest pick
  list, printing one first;
- an order received or shipped in full is closed;
- `DEMO-S3` stays confirmed and `DEMO-S4` a draft, and an order found
  cancelled is left as it is;
- an invoice found as a draft is issued where the file says issued
  (`DEMO-S1`'s), and left a draft where it says draft (`DEMO-S2`'s);
- a bill of materials found as a draft is promoted, and never made twice,
  since a second would be its item's next version;
- a production run found planned is released, its components moved to
  `MAIN/PROD`; one released that the file closes records the output it
  still lacks, never twice, and is closed;
- a customer's return found open receives the goods still to come, a
  return to a supplier found open is shipped back, and goods lent or on
  consignment not yet handed over are handed over; a store's report is
  made once;
- a count sheet found open goes on to be counted and submitted, only where
  every count on it is the file's; otherwise the run stops and says to
  submit or cancel it.

**An organization filled before gains the new rows by the same command.**
Panivo Demo on the live site was filled on 18 December 2026 by the first
set, of stock, purchases and sales. A dry run lists each of that set's
rows as passed over and each new one as to make, and `--yes` makes the
new ones alone; read the dry run's list first. A test and a proof on the
laptop did the same, an organization filled from the first set's file and
then from this one, and a run after it made nothing.

It changes nothing a person set, so what people did in the demo stays.
Three things are written to rows that exist, each only where nothing is
set there: the organization's registered address and tax number, a demo
customer's billing address, and the cost of the opening stock, where it
still waits for one.

**A muddled demo is replaced, not emptied,** since nothing here deletes
(ADR-100):

1. Start a fresh organization and name it with Demo
   ([section 2](#2-a-demo-organization)).
2. Fill it ([section 3](#3-filling-it)).
3. Close the old one: its Owner opens Settings, then Organization, and at
   the end of Profile presses **Close this organization…**. It asks
   first to download everything, and deletes the organization 30 days
   later ([ADR-070](../adr/0070-deleting-an-organization.md)).
4. The fresh organization's people are invited at new plus-addresses, as
   `+demo4`, since an account belongs to one organization and the old one
   keeps its members for the 30 days. Or the Owner removes them from the
   old one first (Members, **Remove from the organization**) and invites
   them again.

On the free tier, a replaced live database starts empty
([render.md, "Replacing the database"](render.md#replacing-the-database)),
and a demo organization goes with it: start a fresh one, unless the
database was restored from a backup.

## 5. The demo's accounts

Each person who tries the demo gets an account of their own in the demo
organization, separate from any real account they have. The Owner who
starts it is one of them. The script makes none of them (R7).

1. **One plus-address for each person,** of one inbox the company keeps.
   A plus-address is an inbox's address with `+` and a word added before
   the `@`, so mail for `office+demo1@example.com` arrives in the inbox
   of `office@example.com`. Not every mail service has them, so **first
   send one ordinary email to the plus-address and see it arrive,**
   before any invitation.
2. **Invite each by email,** from Members, **Invite**, and press **Send
   invitation**, never **Copy link**. Accept each invitation from that
   inbox, choosing a password of 15 characters or more
   ([ADR-096](../adr/0096-a-new-password.md)). Admin is for whoever tries
   the tasks, Viewer for whoever looks.
3. **Why never a made-up domain.** An invitation accepted by a copied link
   leaves its address unconfirmed, so the account sees the banner on every
   page and may not invite. A reset, a change of password and a sign-in
   from a new browser are emailed, and an email to an address that does
   not exist bounces. The application sends all its email from one
   account, which a high bounce rate can stop for every organization. A
   plus-address of a real inbox is confirmed and reachable, so a
   forgotten password can be reset and nothing bounces.
4. **One account belongs to one organization**
   ([ADR-077](../adr/0077-invitations.md)), so a person's demo account
   is never at their real address: it is at a plus-address, and their
   real account stays elsewhere.
5. **The inbox is one that stays open.** An account's address cannot be
   changed. Before an inbox closes, as a person's own does when they
   leave, its demo accounts are removed (Members, **Remove from the
   organization**) and invited again at a plus-address of an inbox that
   stays.
6. **A second Owner, at an address that stays,** before the first Owner
   leaves. Only an Owner can invite an Owner. The Owner is who runs the
   script, and the last Owner cannot leave, lose the role or be removed:
   with a second one, the first can go.
7. **A password of its own for each demo account,** kept by whoever keeps
   the inbox. Never in the repository, a chat or an issue.

## 6. The company's own data

Once the company agrees (the handoff's H4a), its own places, items,
partners and opening stock come in by the same tool, in a file of the
set's shape:

1. Copy `scripts/demo-set.json` to the ignored `tmp/` folder, and replace
   its rows. Every list is optional, so a file of places, items, partners
   and opening stock alone loads. The header of `scripts/demo-load.mjs`
   says each field. The file stays in `tmp/` and is never committed: it is
   the company's.

   **The company's file leaves the new lists out:** the tax codes,
   invoices, licences, bills of materials, production runs, returns,
   loans, borrowed goods, consignments and count sheets are the demo's
   made-up rows. It
   leaves out `registeredAddress` and `taxNumber` too. Its own address
   and tax number are never overwritten: the script writes each only where
   the organization has none, whatever the file holds, and a partner's
   `billingAddress` only where the partner has none.
2. Give it to the script with `--data` and the file's path, in a dry run
   first. The script checks the whole file before its first request and
   names a wrong field with its place in the file: a code, a reference or
   a number with a space at either end among them, since the server trims
   it and a later run would not find its row again.
3. A lot's expiry is given as days from the day of the run
   (`expiresInDays`), so a lot's real date needs the shape widened first.
4. The guard stays: the organization's name must hold Demo, and `--org`
   must name it. For the company's own organization that means a
   deliberate rename with Demo first, which is the company's to choose.

## 7. If it stops

The last line says `STOPPED:` and why, and the script exits with code 1.
The earlier lines say what was made before it stopped. Mend the cause and
run the same command again: it passes over what was made and goes on.

- **A refusal from the site** is printed as `STOPPED: <route> answered
  <status>: <the site's own words>`, as a person would be refused. Read
  the words: a wrong password, a role that may not do the thing, a row
  the site's rules refuse. Any refusal but the limit's and the waking
  instance's, below, stops the run at once.
- **The site's limit,** 100 requests a minute on a route. The script
  stays under it, but on a 429 it prints `Waiting 60 s: the site asked to
  slow down`, or the seconds the site gave, then goes on. It stops after
  five such waits for one request.
- **The free instance waking,** or a dropped connection. On a 502, 503
  or 504, or a lost connection, it prints `trying again in 2 s, 1 of 5`
  and waits 2, 4, 8, 16 and 32 seconds, then stops. Wait a minute, open
  the site once, and run it again. Before trying a write again, it
  reads what the first try may have done, as a second run would, and
  sends only what is still missing, so nothing is done twice. A write
  answered 504 stops the run instead, since the server may still be doing
  it, and a second try could do it twice: `STOPPED: … answered 504`. Run
  the same command again in a minute: it passes over what was done and
  goes on. Only a create the server holds to one by a unique index is
  tried again after a 504: a tax code, a place, an item, a partner, a
  reorder point, a licence and an invoice.
- **A sign-in whose answer was lost** leaves a session that ends by
  itself after 2 idle hours. Nothing needs doing.
- **The guard,** `The guard refused the organization: …`, with
  `Nothing was written`: name the organization with Demo in the app, or
  give `--org` as the name is, exactly.
- **Plain http,** `sends the password unencrypted`: give the site's
  `https://` address. Plain `http://` is for `localhost`, `127.0.0.1`
  and `::1` alone, the laptop's own API.
- **A redirect,** `answered 301, a redirect to …`: give that address
  instead, so the password goes nowhere but where it was meant.
- **No JSON,** `may not be the API`: `--site` takes the address people
  open, and `--api` the API itself.
- **No terminal for the password:** give it with `--password-stdin`.
- **A name the file uses that neither it nor the organization holds**
  stops it after its reads, before its first write: add it to the file.
- **A forgotten Owner password** is reset on the sign-in page, from the
  inbox of its address ([section 5](#5-the-demos-accounts)).
