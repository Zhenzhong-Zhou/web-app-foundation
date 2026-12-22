---
status: accepted
date: 2026-12-21
areas: [numbering, stock, ui]
amends: [ADR-051, ADR-093, ADR-099, ADR-100]
---

# ADR-101 — The count sheet: a place listed, counted blind line by line, reviewed and submitted once (amends ADR-093, ADR-099, ADR-100)

## Context

A count is the one everyday warehouse job the application still does
the slow way. Correct the count changes one item at one place, with a
reason and a note each time, so counting a shelf of forty lines is
forty dialogs, and nothing afterwards says the shelf was counted, by
whom, or what it held that day. December's plan kept its fifth branch
for it: a place's stock listed, counted line by line and submitted
once, every difference written in one go.

The plan gave it the days after [#942], with three guard rails
(D4a, D19-2b): its review step reached by the evening of 22 December
2026, its merge by noon on 23 December, and otherwise it waits for
after the handover, this ADR and its boards kept as drawn and not
built. So each requirement is marked must or may drop, and the parts
that may drop are built last, the most useful first.

### Requirements, as confirmed

The maintainer confirmed these on 20 and 21 December 2026, before
drafting, with the assumptions and what is not included; answered K1a
to K12a, then E1a, CW1a to CW3a and W1a; and took the improvements I1
to I5 and J1 to J4, each checked on 21 December against GAO's guide
to physical counts (GAO-02-447G), NetSuite's and SAP's help, and
Chinese warehouse practice. Each names its step in the brief, and the
as-built marks each met, changed or deferred.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | Inventory gains a third tab, Count sheets; the rail stays at 22 links | The rail's unit test passes unchanged; a browser test opens the tab | 10 |
| R2 | Whoever may correct counts starts a sheet for one place: it lists every line on hand there (item, lot, expiry, shelf), keeps each line's book quantity, and takes a number, CNT-. A place takes one open sheet at a time, itself and the places above and under it (I3) | Server tests: the lines equal the stock rows above zero; a holder's place, a retired place, an empty place, a place under an open sheet and a place past the cap are each refused | 5, 6, 10 |
| R3 | Counting is blind: no book quantity on the counting screen or in its read; each count is saved as typed, with who and when; it works on a phone | A server test reads a sheet that is Counting and finds no book quantity; a browser test at phone width | 7, 11 |
| R4 | An empty line is Not counted, never zero; zero is typed | Server test: a line left empty writes nothing at Submit | 7, 11 |
| R5 | Finish counting closes the counts; review then shows book, counted and difference on every line, what needs attention first, with totals and "38 of 40 counted" (E1a, I4) | A server test refuses a count typed after Finish counting; a browser test reads the totals | 7, 12 |
| R6 | Submit once: one save writes a correction for every difference, all or none; two submits at once, one wins | Server tests: two requests at once; one failing line leaves nothing written | 8, 12 |
| R7 | Stock moved on a line since its book was read: the line is marked at review, Submit writes nothing while one is marked, and Count again reads its book again (K7a, I1, J2) | Server test: a movement between the listing and Submit answers 409, names the line and writes nothing | 8, 12 |
| R8 | A submitted sheet never changes: book, counted, difference, who counted, who submitted and when, its accuracy, each line counted again marked, and a line when one person counted and submitted; it downloads as CSV (I2, I5, J3) | A test tries each write route on a submitted sheet; the export test reads its columns | 8, 9, 12 |
| R9 | Everywhere the count shows: each correction in Movements and its export names the sheet and links to it; the sheet links to Movements narrowed to its corrections; the Activity log has started, counting finished, sent back, submitted and cancelled; a lot's trace shows the correction as any other | A server or browser test for each place | 8, 9, 12 |
| R10 | A sheet not yet submitted can be cancelled; nothing is written and its number is kept | Server test | 6, 12 |
| R11 | The list: number, place, status, counted, differences once submitted, started, submitted; open sheets first; a filter by status | Browser test | 6, 10 |
| R12 | Words in three languages, Help's section, the manual checks, the stock rules file, the glossary | `scripts/verify.sh` green | 17 |
| R13 | The demo seed and the volume seed gain sheets, the new reads timed against ADR-051's budgets; the demo set gains one submitted sheet (ADR-100's Deferred) | The seeds run; the budgets pass; the loader's dry run lists the sheet | 14, 16 |
| R14 | May drop, first: a paper as PDF, the sheet to count on and the submitted record | PDF test | 23 |
| R15 | May drop: Count this place… on a place's row on Stock | Browser test | 22 |
| R16 | May drop: a Why on each difference at review, from the correction's reasons, with a note | Server test | 21 |
| R17 | May drop: a line added for stock found there that the sheet did not list, for an item and one of its lots; a new lot stays Count it in's | Server test | 20 |
| R18 | May drop: the first count kept beside the second, and a tolerance past which Submit waits for a recount | Server test | 19 |
| R19 | May drop, last: a switch, off by default, so a sheet is submitted by someone who did not count it | Server test | 18 |

Assumptions:

- **A1.** It lives in the stock module, with no new area.
- **A2.** No rule for money changes: each difference is an ordinary
  correction, so a shortage leaves at the lot's average and an overage
  joins at the average or waits for a cost, as Correct the count does
  today. Nothing was tried to the cent because nothing new is worked
  out.
- **A3.** Only lines above zero are listed when a sheet starts.
- **A4.** A sheet holds 500 lines at most, kept or lowered by the
  timed step.
- **A5.** Corrections are written at the moment of Submit, with no
  backdating: the ledger is appended to, never rewritten.
- **A6.** A submitted sheet has no undo. A wrong count is corrected by
  a new sheet or by Correct the count.
- **A7.** A count below what confirmed sales hold is written as
  counted, as a correction is today.
- **A8.** The build starts on 21 December once [#942] is merged; the
  parts that may drop start only before 1 pm on 22 December
  (Vancouver).

Not included:

- **N1.** The value of the differences on the sheet, and approval
  levels by value.
- **N2.** A hold on a place while it is counted. R7 stands in.
- **N3.** Scanning ([#441]), counting offline, and counts loaded from
  a file ([#552]).
- **N4.** A sheet assigned to a person, or two counters' separate
  tallies.
- **N5.** A Home tile, the bell, and the top bar's search finding a
  sheet.
- **N6.** A sheet at a place that stands for whoever holds goods
  (K8a).
- **N7.** Kinds of sheet, the first stock, stock on a past date and a
  schedule (K1a to K4a).

### Checked before drafting

The branch is cut from `main` at a664002f. Read on 21 December 2026
at 4af3822, two Dependabot merges earlier, which changed the client's
package files alone: the check for the
areas locations, numbering, stock and ui (149 open issues, 7
`fix-now`, 100 `when-touched`, 42 `later`), searched for counting,
corrections, found stock, Inventory's tabs and this branch's name,
with [#582] and [#702] read whole; the Deferred lines of those areas'
ADRs; ADR-051's Watch; and Open decisions.

- **Fired, and taken here:**
  - **Open decisions, "Counting a shelf":** a count is a total, and a
    correction that lands after stock moved lands on a number nobody
    counted. R7 is its answer, for a sheet's lines.
  - **ADR-093's Deferred, "A count by place, a sheet per shelf":**
    this ADR.
  - **ADR-100's Deferred, "A count sheet's rows":** R13. Its line
    "The script's own tidy-ups" fires with it: step 14 reads reviews
    4, 9 and 11 to 15 first, and takes one only where it changes the
    same lines.
  - **ADR-099's N10 and its two Deferred lines for branch 5:** read,
    and deferred again with a trigger that can be checked (K8a,
    below).
- **Not fired, and left:**
  - **ADR-093's Deferred, "A second person approving a large
    correction":** nobody has asked. R19 is its first part, built
    only if the days allow.
  - **ADR-051's Watch:** no line names a read this branch changes.
    The new reads are timed in step 16.
  - **The areas' `when-touched` issues,** [#708], [#709], [#472],
    [#701], [#609] and [#631] nearest: each changes a screen this
    branch only adds a tab beside, and by D4a a rider is the first
    thing dropped. None names this branch as its trigger.
- **Found while checking:**
  - **A correction is refused at a place that stands for whoever
    holds goods** (ADR-099, `refuseHolderPlaces` in the stock
    service). So December's plan was half right that the sheet "can
    list stock held at a partner's place": a partner-owned site
    (ADR-030) is an ordinary place and is counted like any other; a
    lent or consignment holder's place is not.
  - **A correction needs a note,** by the movements table's own check
    (`stock_movements_adjustment_note_check`). The sheet writes each
    one itself.
  - **The number series' check lists its document types,** so the
    migration replaces that check rather than only adding to it.
  - **A retired place refuses a correction,** so a sheet is for an
    active place.
  - **New code is built to two open issues' rules:** a list its
    filters made empty names them and offers Clear filters ([#582]),
    and a place is written by its path, its shelf never cut off
    ([#702]).

## Decision — a count sheet is a record of its own, in Inventory's third tab

Two tables in the stock module, a sheet and its lines, and a number
from a series of its own, `CNT-000001`, which an organization may
change on Numbering as any series (CW2a). `CN-` is the credit note's:
the two never give one number.

The rail is full, 22 links of 22 until one Settings page ([#513]), so
the sheets live in a tab of Inventory, after Stock and Reorder. The
tab is named Count sheets, not Counts: Help's "What each count
counts" already uses count for the numbers on filters and tiles
(CW3a).

One kind of sheet (K1a). A period's opening and closing are figures
read from Movements, never an "initial" and a "final" sheet for each
week, month or year. The very first stock stays Receive's Opening
stock (K2a); stock on a past date waits for Reports (K3a); and a
sheet starts on any day, with no schedule (K4a).

## Decision — one place, one open sheet, 500 lines

Whoever may correct counts chooses one active place of the
organization's own: a shelf, or a place with places inside, which
takes every shelf under it (K6a). The sheet lists each line above
zero there, an item and its lot at a shelf, and keeps the book
quantity read at that moment, with its time.

Refused at the Place field, each in words that say what to do next: a
place a sheet is already open for, itself or one above or under it
(I3); a place with nothing on hand; a place past 500 lines; and a
place that stands for whoever holds goods, which the picker never
offers.

## Decision — Counting, To review, Submitted; and Cancelled

| Status | What happens | Who |
| --- | --- | --- |
| Counting | Counts are typed, one line at a time, each saved as its field is left | Whoever may receive, ship or transfer stock |
| To review | Finish counting closed the counts. Book, counted and difference show. Only Submit, Count again and Cancel remain | Whoever may correct counts |
| Submitted | Every difference was written in one save. Nothing changes afterwards | Nobody |
| Cancelled | Nothing was written. The sheet stays listed and its number is never used again | Whoever may correct counts, before Submit |

No new permission (K5a). Submit is a batch of corrections, so it
asks for the permission Correct the count asks for, and typing a
count asks for the one moving stock asks for. Roles then keep the
counter apart from whoever approves, which GAO's guide asks for, and
where one person did both the record says so (I2), a check after the
fact. R19 is the control that prevents it.

## Decision — blind while counting, closed before the book shows

The counting screen and its read carry no book quantity, for anyone
(K10a): GAO's guide names a blind count among the strongest controls.

Finish counting closes the counts before review shows the book
(E1a). At review a count is text, never a field: once someone has
seen the book, nobody types a count. What review can do is send
lines back. Count again returns the chosen lines to Not counted,
reads their book again (J2), and hides the earlier count from the
counter (J1), so the recount is blind too; the other lines stay as
they are and cannot be typed (J4). NetSuite works the same way: a
count is completed, then approved or rejected, and a rejected one is
counted again.

## Decision — an empty line is never zero

A line with no count is Not counted. It writes nothing, keeps its
book quantity, and reads Not counted on the record (K11a). Finish
counting and Submit each list the lines not counted before they go
on, and the list and the record say "38 of 40 counted" (I4), since
practice asks that a line left out be seen.

## Decision — Submit writes every difference in one save, or nothing

One transaction, through the function every movement goes through
(`recordWithin` in the stock service): for each line whose count
differs from its book, one correction at that shelf and lot, its
reason Miscount for a shortage and Found for an overage unless R16
gives another, its note "Count sheet CNT-000008" written by the
server, and the sheet as its source.

Inside the same save, after the locks, each line's book is compared
with the stock row as it stands. A line that moved makes the whole
save answer 409 with the lines named, and nothing is written (K7a).
Review marks such a line as soon as it opens (I1), so this is met at
Submit only when two people work at once. Two submits at once: the
second reads who submitted, and when.

This is stricter than the systems read. SAP blocks movements or
freezes the book; NetSuite takes the difference against the snapshot
it took at the start. Here a line that moved is counted again.

## Decision — the record, and where else it shows

The submitted sheet keeps, for each line, the book last read with
its time, the count, the difference, the result (Matches, Over,
Short, Not counted), whether it was counted again (J3), and its
correction. Its head says who counted, who submitted and when, how
many lines were counted, and its accuracy: lines that match out of
lines counted (I5). It downloads as CSV, one line a row.

Each correction in Movements, and in its export, names the sheet and
links to it; the sheet links to Movements narrowed to its
corrections, by a chip as a lent record's are. The Activity log has one row each for
started, counting finished, sent back, submitted and cancelled; a
count typed is kept on the sheet, not in the log. A lot's trace
shows the correction as any other.

## Decision — the words

Drafted with the three catalogues; the French is not yet read by
someone fluent, as the glossary says of every such row.

| English | Français | 中文 |
| --- | --- | --- |
| Count sheet, Count sheets (the tab) | Feuille de comptage, Feuilles de comptage | 盘点单 |
| New count sheet…, Start counting | Nouvelle feuille de comptage…, Commencer le comptage | 新建盘点单…、开始盘点 |
| Place to count | Emplacement à compter | 盘点地点 |
| Counting, To review, Submitted, Cancelled | Comptage en cours, À vérifier, Soumise, Annulée | 盘点中、待复核、已提交、已取消 |
| Book, Counted, Difference | Quantité théorique, Quantité comptée, Écart | 账面数量、实盘数量、差异 |
| Matches, Over, Short, Not counted | Conforme, Excédent, Manquant, Non compté | 相符、盘盈、盘亏、未盘点 |
| Finish counting | Terminer le comptage | 完成盘点 |
| Count again… | Recompter… | 重新盘点… |
| Submit count | Soumettre le comptage | 提交盘点 |
| Moved since listed | Stock modifié depuis la liste | 列出后有变动 |
| {counted} of {lines} counted | {counted} lignes comptées sur {lines} | 已盘 {counted} / {lines} 行 |
| Accuracy | Exactitude | 准确率 |
| Counted by, Submitted by | Compté par, Soumis par | 盘点人、提交人 |

The record is 盘点单 in Chinese, not 盘点表 (W1a): Chinese warehouse
software names the record 盘点单, and the application's own records
are all 单, as 借出单 and 拣货单 are. 复核 is the pick list's word for
a second person's look, and 盘盈 is the word Found already has.

## Decision — this branch's dependency steps, and its days

By the maintainer's word of 21 December (DF1a), a one-time exception
to the rule in `CLAUDE.md`: this branch's two dependency steps take a
security fix and nothing else, an open Dependabot alert or an `npm
audit` finding in any of the three lock files. Both steps run, and
commit nothing when both are clean; a fix moves its own package
alone. NestJS 12.7 and the lock files' indirect refresh wait for
after the handover (RF1b). The exception ends with the freeze.

The parts that may drop are built in this order, the last to drop
first: R19, R18, R16, R17, R15, R14. Each starts only before 1 pm on
22 December (Vancouver); after it, each is left, drawn and not built.

The large volume is seeded again for the new tables (LG1b), overnight
after the seeds' step and alone on the machine, since the seed runs
the branch's own code. The database it replaces is kept until the
timed step has read its figures. If the seed has not ended by 9 am on
22 December, the timed step makes its sheets through the routes on
the kept database, and says so beside every figure.

## The flows and the states

The wireflow is the first board of the canvas row "盘点单 第二版 ·
Count sheets v2", its part ①; the screens are its second board, the
phone and the parts that may drop its third. Row v1 holds the same
boards under the earlier word.

| Where | You do | What happens | You land | Back |
| --- | --- | --- | --- | --- |
| Inventory | Choose the tab Count sheets | The list, open sheets first | The tab | The browser's Back: the tab before |
| Count sheets | Press New count sheet… | The dialog opens, empty | The dialog, focus on Place to count | Cancel or Escape: the list, focus on New count sheet… |
| New count sheet | Choose a place, press Start counting | The sheet is made with its number and its lines; nothing moves | The sheet's page, Counting, focus on its title | The browser's Back: the list |
| New count sheet | Choose a place with an open sheet, nothing on hand, or more than 500 lines | The refusal at the field, saying what to do next | The same dialog, focus on the field | — |
| The sheet, Counting | Type a count and leave the field | The line is saved, with "Saved" and its time; the progress line moves | The same page | — |
| The sheet, Counting | Press Finish counting | The confirm lists the lines not counted | A dialog | Keep counting or Escape: the page, focus on Finish counting |
| Finish counting's confirm | Press Finish counting | The counts are closed | The sheet, To review, with no book for a role that only counts | — |
| The sheet, To review | Open it as whoever may correct counts | Book, counted, difference and the totals; a line that moved is marked, and Submit is greyed with its reason | The same page | — |
| The sheet, To review | Tick lines, press Count again…, confirm | The lines are Not counted, their book read again; the sheet is Counting | The sheet, the lines sent back first | — |
| The sheet, To review | Press Submit count, confirm | Every difference is written in one save; "Submitted CNT-000008: 2 corrections" | The sheet, Submitted | — |
| Submit's confirm | Press Submit count after stock moved on a line | Nothing is written; the line is named and marked | The sheet, To review | — |
| The sheet, Submitted | Press Download CSV | The file | The same page | — |
| The sheet, Submitted | Follow "Its 2 movements" | Movements narrowed to the sheet's corrections, under the chip "Count sheet: CNT-000008" | Movements | The browser's Back: the sheet |
| Movements | Follow "Count sheet CNT-000008" on a correction | The sheet | The sheet | The browser's Back: Movements |
| The sheet, Counting or To review | More, Cancel count sheet, confirm | The sheet is Cancelled; nothing is written | The list | — |
| The sheet on a phone, Counting | Type counts on the cards, press Finish counting | Each line a card, the button pinned, the confirm filling the screen | As on a desktop | As on a desktop |

**The five states** differ from the design language's States section
in two places. First use: "No count sheets yet." with what a sheet
is for and New count sheet…, or the line for a role that cannot
start one. No results: the status filter named, with Clear filters.

## Considered and not done

- **A new permission for counting (K5b).** The role editor, every
  role's defaults and three catalogues for a split the two existing
  permissions already give.
- **Freezing the place while its sheet is open (K7b).** Every route
  that moves stock would have to ask whether a sheet is open.
- **The difference taken against the book at Submit (K7c).** It lands
  on a number nobody counted, which is the open decision's own
  warning.
- **Counts still typed at review (E1b).** Whoever sees the book could
  then make a count match it.
- **盘点表 for the record (W1b).** Closer to "sheet", but the word
  for the paper people fill in, where every record here is a 单.
- **A sheet over several places chosen by hand (K6c).** A place with
  places inside already takes its shelves.

## Deferred — each with what brings it in

- **The movements made during a count taken off the difference,** as
  a dynamic count does elsewhere: the book worked out as of each
  line's counting time. Trigger: recounts for lines that moved
  becoming a burden.
- **A hold on a place while it is counted (N2).** Trigger: Submit
  refused for moved stock often enough that someone asks.
- **The value of the differences, and approval by value (N1).**
  Trigger: an accountant, or an auditor, asking.
- **A recount forced by a tolerance, and a second person enforced,**
  where R18 or R19 is dropped. Trigger: the first organization that
  counts for real.
- **A sheet at a holder's place, and the holder's statement confirmed
  at a count (N6, ADR-099).** Trigger: someone asking to count at a
  store, or a statement and a count disagreeing.
- **Scanning, counting offline and counts from a file (N3).**
  Trigger: [#441], [#552].
- **A Home tile and a schedule (N5, K4b).** Trigger: counts becoming
  regular enough that one is missed.
- **Kinds of sheet and stock on a past date (K1b, K3b).** Trigger:
  Reports ([Open decisions, "Reports"](open-decisions.md#reports)).

## Consequences

- **Amended:** ADR-093, whose Deferred "A count by place" is built
  here; ADR-099, whose two lines for branch 5 wait on with a trigger
  of their own; ADR-100, whose demo set gains a sheet; and
  [Open decisions, "Counting a shelf"](open-decisions.md#counting-a-shelf),
  decided here.
- **Two migrations at most,** adding two tables and replacing the
  number series' check: `npm run migrate:all`, then each volume
  database.
- **New routes only,** so the API's revision stays 10 unless a step
  finds an old tab would misread a movement's new source; step 9
  says which.
- **The stock rules file** gains a section for a count sheet, the
  glossary its rows, Help's Inventory guide its section in three
  languages, and the manual checks a block of their own.
- **Every later feature that moves stock** now meets R7: a movement
  on a line under an open sheet sends that line back to be counted.
- **The build order,** each a commit or a few, the brief's steps: (1)
  this ADR and the handoff; (2) the dependencies, by DF1a; (3) the
  pictures before; (4) the inventory, then a stop only if it
  contradicts this ADR; (5) the tables and the series; (6) start,
  list, read, cancel; (7) the counts, Finish counting, Count again;
  (8) Submit; (9) Movements, the exports, the API document; (10) the
  tab, the list, New count sheet; (11) counting, on a desktop and a
  phone; (12) review, Submit and the record; (13) the browser tests;
  (14) the seeds and the demo set; (15) the large volume seeded again,
  then the Mac made quiet; (16) the timed step; (17) Help, the rules, the glossary, the manual checks;
  (18 to 23) the parts that may drop, R19 first; (24) the suites
  whole; (25) the dependencies again; (26) the reviews; (27) the
  as-built.

[#441]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/441
[#472]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/472
[#513]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/513
[#552]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/552
[#582]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/582
[#609]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/609
[#631]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/631
[#701]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/701
[#702]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/702
[#708]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/708
[#709]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/709
[#942]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/942
