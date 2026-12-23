# web-app-foundation — handoff, 21 December 2026

Paste this into a new chat of the claude.ai project where features are
planned ([engineering.md, How code is delivered](engineering.md#how-code-is-delivered)).
Re-sync the project's knowledge, its copy of the repository, from `main`
first, so the new session reads current code.

Status only: where things stand, the dates, what is still to do by
hand and in code, and the handover. The history this file held until
27 October 2026 is in git, `git show 504daab:docs/handoff.md`; what
lasts of it is in the ADRs'
as-built amendments, [the working agreements](engineering.md),
[the conventions](conventions.md) and the open issues.

## Where things stand

On 23 December 2026:

- **The maintainer leaves the company at the end of December 2026,**
  and December's plan, decided on 1 December and confirmed on 2
  December, replaces the order under Still to do, in code: five feature
  branches, then five more rows if days are left, [#553] and [#724]
  among them, a freeze from 24 December, and a short handover guide in
  the last week. The company does not use the application for real
  work yet, and nobody keeps it running afterwards: it is handed over
  shown working, on a free database that lasts a month. The plan's
  table is under Still to do, in code, with each later branch's notes
  and what comes after the handover; its dates are under Dates, and
  the handover's own choices under The handover. Since 17 December
  this file is the plan's record, changed first: the planning chat's
  copy of the plan is a working copy. What is the company's own, its
  data, its accounts and its people, is kept privately and is not in
  this repository.
- **The count sheet, December's branch 5,** with
  [ADR-101 and its as-built](adr/0101-the-count-sheet.md): planned on
  20 and 21 December and built from the 21st to the 23rd on
  `adr-101-count-sheet`, from `main` at a664002f, pull request
  [#956], 42 commits and its as-built, its design on the canvas rows
  "Count sheets v1" and "Count sheets v2". A sheet lists one place's
  stock, in a third tab of Inventory, so the rail gains no link. It
  is counted blind, one line at a time, on a desktop or a phone, and
  an empty line is never zero. Finish counting closes the counts;
  review then shows book, counted and difference, and can only
  submit, send lines back or cancel. Submit writes every difference
  as an ordinary correction in one save, or nothing, and a line whose
  stock moved is counted again. The submitted sheet never changes,
  downloads as CSV and prints as PDF. All six parts that could drop
  were built: the paper, Count this place… on Stock, a Why on each
  difference, a line added for stock found, the first count kept with
  a tolerance, and a second person at Submit. Four migrations, 0123
  to 0126; the API's revision stays 10; no new permission and no rule
  for money. At large the list reads in 20 ms and a Submit of 200
  differences takes 2.5 s, during which another stock save waits
  (ADR-051's amendment). The reviews found 36 and the prompt audit 7,
  chosen by a rule set for the night before the merge: only what is
  wrong for a person or the data, or free now and a break once
  released. Eleven fixes stand. The second review and a cloud review,
  the last of the account's three free ones, found 11 more in the
  fixes, one a must fix: the fix that read the sheet again at Finish
  counting could itself lose a typed count, so it was taken back,
  with a test. The full verify passed in 47 minutes with no retry,
  and every check on [#956] passed on its first push. Filed while it
  was built: [#952], four older number series missing from
  Numbering's History; [#953], 18 reads over budget on GitHub's
  runners, each inside it on the Mac; [#954], a sale order's own
  papers; and [#955], one design for rows of tabs, under which
  Inventory's three tabs are a known cut on a narrow phone. Beside
  it, on the API credit, both merged on 22 December: [#950], the
  Performance run's time for a job at small, and [#951], the gallery
  sending one image at a time, [#917]'s first part. **Left:** the
  issues for what the reviews left, two people counting one sheet at
  once first; a read of its French by someone fluent; and manual
  checks MC-4818 to MC-4823 walked by hand. **Next:** its merge by
  noon on 23 December, then the release at the freeze.
- **The lent records' lists, each figure in one read** ([#920]), with
  [ADR-099's amendment and its as-built](adr/0099-goods-with-another-party.md):
  planned on 20 December and built that day and the next on
  `fix-920-lent-lists`, from `main` at d4f1035, pull request [#942],
  23 commits and its as-built. The time was in two statements, not
  one: a page's figures, worked out once a line and once more a row,
  and the value lent, which read every lent record one at a time. Each
  is one read now, held to each record's own page by a generated test
  written first, and at large the lists read 96 to 104 ms at p95 where
  they read 295 to 300, against a budget of 300. The return's link
  kept by a migration ([#919]'s 34) was not needed. The plan check
  gained triggers on both, which bite only where it is run at large,
  by hand: ADR-051's Watch has the line. No migration, no API change,
  and nothing a person sees but the time. The reviews found 28 and the
  second review 5, none a must fix; sixteen were fixed. Filed: [#934],
  three other reads that work a record's figures out one at a time,
  and [#940], a plan check that passes a probe holding no statement.
  The full verify stopped twice in Linux WebKit, on the application's
  start screen: both are on [#643], with what the traces show, a few
  files arriving 5 or 10 seconds late. The Linux browsers' part then
  passed alone, and so did every browser on CI (50875785940).
  Merged on 21 December as a merge commit (8387acc) and live the same
  afternoon. **Next:** the count sheet, above, and [#917]'s fix runs.
- **Dependabot's three of 21 December,** open and green, left until
  [#942] is merged, so that `main` stays still while its checks run:
  [#937], nodemailer 10.6.7 in `server/`, which that branch already
  takes; [#935] and [#936], prettier 3.10.3, which it takes too, and
  vite 8.4.3, in the client and in `server/`. After the merge the
  first has nothing left to do and the other two are made again by
  Dependabot. They are merged one at a time, the client's with a look
  at the live site, since vite builds what the site serves.
- **Filed on 20 and 21 December, beside that branch:** [#938]
  (`fix-now`), Resend confirmation saying Sent when no email left;
  [#939] (`later`), what else to do about mail that cannot arrive; and
  [#941] (`when-touched`), an order that takes no price from a list
  neither its customer nor the organization names, with no screen
  saying so.
- **Dependabot's five, merged on 20 December,** each squashed: [#928],
  the Agent SDK 0.3.346 in the fix runner; [#929] and [#930],
  `@formatjs/cli` 6.23.4 on both sides and rimraf 6.1.5 in `server/`;
  [#931], `@dnd-kit` 0.5.4 in the client; and [#932], argon2 0.45.3 in
  `server/`, `main` then at d4f1035. They were opened on 19 December,
  when [#927] changed Dependabot's settings, and each version was 7
  days old on the day of its merge. What the two production packages
  ship was read first, by a comparison of their published versions:
  argon2 changes its Windows prebuilt file alone, and `@dnd-kit` how a
  drag behaves, which its pull request's browser tests passed. No
  Dependabot alert was open that day. **Left:** the fix runner's
  `--probe` (Still to do, by hand).
- **A flaky browser test, seen once** ([#933], `fix-now`): on [#929]'s
  CI on 19 December, an item's Edit on a variant opened no dialog and
  the test passed on its retry; the failed job was run again and
  passed before the merge. The failed try shows the button still
  holding the focus, so its click's handler never ran. Its fix is a
  run on the API credit, after [#917]'s two, which reads the failed
  try's video first.
- **The decision of 19 December** (D19-1a, D19-2b): none of the
  plan's rows 6 to 10 is built in December, [#553] left out since its
  second deploy cannot land by 23 December; the count sheet takes the
  days after [#920]; and route-level code splitting waits for after
  the handover, with its trigger (Still to do, in code).
- **Playwright 1.66.0** ([#521]): planned and built on 19 December on
  `deps-playwright-1.66`, from `main` at ef031ff7, pull request
  [#927], two commits and this one. `@playwright/test` moves from
  1.64.1 to 1.66.0, still pinned exactly: three packages, and nothing
  else in the client's lock. 1.65.0 to 1.65.2 carried one Firefox
  build, firefox 1572, which crashed on the accessibility spec's pages
  in Playwright's Linux image and nowhere else; 1.66.0 brings firefox
  1586, and has been 7 days old since 17 December. Read before any
  commit: the Linux browsers' part of the full verify three runs in a
  row, 296 of 296 in Firefox and in Linux WebKit and 66 of 66 for the
  cut-text spec each time, no page crashing; then the full verify,
  which passed. The breaking changes of 1.65 and 1.66 were read
  against the suite, and none is met. Dependabot no longer skips
  1.65.0 and 1.65.1, and
  [conventions.md, Dependencies](conventions.md#dependencies) now
  holds the order a Playwright raise follows, which a comment in
  Dependabot's settings and [#521] held until then. No review step,
  the branch holding no application code. Merged on 19 December as a
  merge commit (07e3c03d), its checks and CI's run of every browser by
  hand green on its last commit; `main`'s Deploy (50574480231) and the
  first nightly run of every browser on 1.66.0 (50643003791) were read
  green on 20 December. **Next:** the branch above.
- **A demo organization, filled by one script,** with
  [ADR-100](adr/0100-a-demo-organization.md), which amends ADR-058:
  planned on 17 December on `adr-100-demo-loader`, from `main` at
  17758157, its requirements confirmed that evening. The company had
  no time to see the application in person, so the demo of 18
  December and its hand-typed rehearsal are dropped; a short video
  only if someone asks for one. In their place, a script in
  `scripts/` fills an organization whose name holds Demo with a
  made-up set, through the application's own API, signed in as its
  Owner: a dry run first, safe to run again, under the live site's
  limit, no account made and no image. Anyone with an Owner's sign-in
  can run it after December, with no database password. The demo's
  accounts are one for each person, at plus-addresses of one mailbox
  the company keeps. Built on 17 and 18 December as pull request
  [#925], 15 commits and its as-built: the reviews found 12 and the
  second review 4, eight of them fixed, and code scanning one more,
  in a test. Run on the live site on 18 December: 44 rows made in 24
  seconds, a second run making nothing, in an organization named
  Panivo Demo. The runbook is
  [`docs/runbooks/demo.md`](runbooks/demo.md). Merged on 18 December,
  a merge commit (4cf2e781); a comment on [#552] says the in-app
  import stays its own. **Left:** before the maintainer leaves, the
  demo's accounts invited again at an inbox that stays and a second
  Owner made there, since the inbox behind them is his own for now.
- **The demo's wider set,** with ADR-100's amendment of 18 December:
  its Deferred line fired that day, by the maintainer's ask once the
  live run was read. Planned on `adr-100-demo-wider`, from `main` at
  4cf2e781, its requirements W1 to W15 confirmed the same day. The
  same command and file gain the organization's made-up papers, so
  an invoice issues; an invoice issued and one a draft; the opening
  stock's cost; a product made from two raw materials and a kit made
  of the set's own items, each with its bill of materials and runs; a
  licence about to expire; a customer's return and a return to a
  supplier; goods lent, borrowed and on consignment. An organization
  already filled gains the new rows alone. Built on 18 December as
  pull request [#926], 17 commits and its as-built: the reviews found
  16 and the second review 4, nine of them fixed, and code scanning
  one more, in a test. Run on the live site the same evening: the new
  rows made in 48 seconds, a second run making nothing, and Home
  reading every tile the runbook gives. Merged on 18 December as a
  merge commit (ef031ff7). **Next:** the branch above.
- **What consignment's build taught,** with
  [ADR-089's amendment](adr/0089-a-briefs-steps-in-a-row.md): docs and
  skills only, on `lessons-after-918`, from `main` at 7cd149ae, its
  requirements confirmed on 17 December. A review's fixes end with the
  whole browser suite on Chromium; a step that changes a screen names
  its spec, and the step that runs the suites commits nothing; the
  cloud review's snapshot left out, and the false findings that
  brings; the line that marks the Mac quiet fails while the load is
  high; a branch of Markdown alone is pushed after `--docs`; four
  lines of the chat's own; the planning skill's dated lines made rules
  with their reasons (the prompt audit's finding 58); and four code
  rules files no longer repeating `CLAUDE.md` (its finding 59).
  Merged on 17 December as pull request [#924], a merge commit
  (17758157), the planning skill packed from `main` and uploaded the
  same evening. The line that marks the Mac quiet was tried in zsh at
  a load of 7.29: it ended `NOT QUIET`, and nothing chained after it
  ran. **Left:** all nine of the skill's prompts walked, as each is
  reached, before the freeze. **Next:** the branch above.
- **The plan into the repository,** docs only, on `docs-after-918`,
  from `main` at 4288f177, confirmed on 16 December, pull request
  [#923], merged on 17 December as a merge commit (7cd149ae). This
  file gains
  the plan's rows 8 to 10, each later branch's notes, the list After
  the handover and the section The handover, which until then only
  the planning chat held.
  [Open decisions, "Reports"](adr/open-decisions.md#reports) gains
  what exists today and how a Reports page would start, in place of an
  issue. ADR-099's as-built is corrected where it named a likely cause
  in the branch for CI's two failures. No code, no migration, and
  nothing a person sees. **Next:** the pull request above.
- **Consignment out, ADR-099's second branch,** with
  [ADR-099's amendment and its as-built](adr/0099-goods-with-another-party.md):
  planned on 15 December and built from 15 to 17 December on
  `adr-099-consignment`, from `main` at 4842c1c4, December's branch 4,
  pull request [#918], 124 commits and its as-built. A consignment
  record is a second kind of lent record, CSG- from a series of its
  own, in a third tab of Lent and borrowed, so the rail gains no link.
  Report sold makes a confirmed sale, its shipment out of the store's
  place and a draft invoice in one save, and is undone by voiding that
  shipment, which also cancels the sale; what is unsold is taken back.
  It adds no rule for money, and its paper is also the store's
  statement. Six migrations, 0117 to 0122, and the API's revision 10.
  Closed with it: [#872] and [#881]. In part: [#264], [#873], [#874],
  [#878] and [#884], whose cure is built and read 41 ms on the Mac
  against 237. Five reviews found 60 and the second review 16; three
  were bugs, the worst a return to the store lost by every list. Left
  whole: a store's report over several records ([#915]) and Locations'
  With others rows ([#873]). Filed: [#914], [#916], [#919] for what the
  reviews left, and [#920], below. After the pull request opened, CI's
  server job failed twice on one long test at the runner's default of
  5 seconds: CI's machines, not the branch's cost, since the test took
  4,854 ms on `main`'s CI and 4,640 ms on the branch's last run. It
  has a limit of its own now. Merged on 17 December as a merge commit
  (4288f177) and deployed (Deploy 50188183403). Filed after the merge,
  both `later`: [#921], the menu made simpler, and [#922], the large
  volume's lots under a code. **Left:** what follows the merge (Still
  to do, by hand). **Next:** the pull request above, then [#920],
  [#917] and the count sheet, branch 5.
- **An upload fault on the live site,** found on 16 December
  ([#917], `fix-now`): two item images sent at once took the API
  down for about a minute, on the free instance. One at a time works.
  Its fix is two small pull requests, the gallery first, then the
  server.
- **The fix runs of 14 and 15 December,** on the API credit, one at a
  time and each squashed: [#901] ([#730]), core importing no module;
  [#902] ([#887]) and [#903] ([#893]), two flaky tests; [#905] ([#900]),
  Take from no longer taking the focus from Received by, a fault a
  person could meet; [#907], a helper that catches a lost click at the
  choice, with [#870] open again since its cause was not found; [#909]
  ([#904]), a reset or a change refusing the current password, ADR-096
  amended; [#910] ([#908]), a test computing a day once; and [#912]
  ([#560]), Customise Home's test waiting for the panel's heading.
  Dependabot's [#898] and [#897] merged on 14 December, and the lock
  files' indirect packages were refreshed again as [#911], 136 moved and
  none back. The credit month from 9 December stands at 11.73 of its 100
  US dollars on 15 December, over eleven runs.
- **The prompt audit's flags, and a commit refused until a verify
  passes,** with
  [ADR-089's amendment and its as-built](adr/0089-a-briefs-steps-in-a-row.md):
  built on 12 and 13 December on `prompt-audit-and-commit-check`, from
  `main` at 5da7e3d3, pull request [#895], 15 commits and its
  as-built. Twice on ADR-099's branch a commit went in before its
  verify passed. Verify now notes how it ended, in the working folder's
  own git folder, and a pre-commit hook beside the pre-push one refuses
  a commit until a verify passes; the way past it stays the
  maintainer's, by hand, and the project's settings deny it to a
  session. With it, the three things that branch's audit of the
  instruction files flagged, all gone at the next audit: `CLAUDE.md`'s
  rule narrowed to a review's findings, its "Read first" made "Where
  to look", and a step that reads the clock for its time limit; the
  cloud review's limits in the working agreements; and what ADR-099's
  branch and [#882]'s taught the planning skill. Two riders: every job
  of a workflow has a time limit of its own, held by a test ([#889]),
  and a reference link written as a shortcut and never defined is
  refused ([#891]). No API change, no migration, and nothing a person
  sees. The reviews found 12 and eight commits mended them; what they
  left is [#894]. The full verify passed on 13 December in 38 minutes.
  Merged on 13 December (951f866d), the planning skill packed from
  `main` and uploaded on 14 December. **Next:** the fix runs above.
- **The first restore by hand** ([#869]), with
  [ADR-053's amendment](adr/0053-backups.md) and
  [the restore runbook](runbooks/restore.md#3-practise-a-restore-on-your-mac):
  docs only, on `docs-869-restore-by-hand`, from `main` at 336dcb14,
  pull request [#913]. On
  15 December a restore on a Mac passed, about a minute from the download
  to the last count. It found the key file kept since setup was not the
  backups' key; one pair is now in the file, both secrets and the password
  manager, each copy tried, its public key written in the runbook. The
  runbook now makes a classic key with `-pq=false` (`age` 1.4.0 makes
  post-quantum ones, which the workflows' `age` cannot use), takes the
  Postgres tools from `postgresql@18`, makes a one-day read-only token for
  a restore by hand, logs each one, and changes a key in a proved order.
  Merged on 15 December as a merge commit (4842c1c4). **Left:**
  [#869]'s parts, now with the restore script, the version check and
  the post-quantum key.
- **The backups' bucket rules, read by command** ([#869]), with
  [ADR-053's amendment](adr/0053-backups.md) and
  [the restore runbook](runbooks/restore.md#7-reading-the-buckets-rules):
  docs only, pull request [#888], from `main` at be99fb0, merged on 12
  December as a merge commit (5da7e3d3), its branch deleted with it.
  The backups were read against practice on 9 December, with nothing
  changed in code. What keeps a backup is three lifecycle rules and
  three lock rules at the provider, which no script reads: the runbook
  now gives the two commands that list them, their baseline, how the
  lock is tried with a canary, and what each alarm means, with a
  manual check, MC-1305, walked on 12 December with Wrangler 4.170.0:
  all six rules as the runbook's table gives them, and enabled.
  ADR-053 says what a lock on R2 guards
  against, a mistake and a stolen job key, and what it does not, the
  account's administrator; the monthly copies are locked for 365 days
  since that day. **Left:** [#869]'s seven parts, `later`, and for the
  freeze week the move to December's last database, the backup key
  and the company's fork (Dates).
- **Take from's places in one read** ([#882]), with
  [ADR-099's two amendments](adr/0099-goods-with-another-party.md):
  planned and built on 11 December on `fix-882-places-read`, from
  `main` at 51d08372, by its brief, versions 1 to 3: 13 commits and
  its as-built, pull request [#885]. Take from's list ran Hand over's
  proposal once for each place, 261 statements. It now reads every
  place's figures in 9, whatever the number of places, and at large
  its p95 fell from 521 ms to 49, against a budget of 300 and 240 for
  fixed: the known miss is gone. The proposal is not changed and is
  its referee: a generated test holds every place's figures to it,
  and another counts the statements. The server now says which places
  are listed, in a field `listed`; Ship from's rule stays on its
  client ([#797]). No migration, no seed, and no screen changed; the
  API's document gained that one field. The reviews found 14 and the
  second review 4, none a must fix; six were fixed. Filed: [#884],
  the lookup by a lent record's number past its Watch.
  The full verify passed in 38 minutes with no retry. Merged on 12
  December as a merge commit (be99fb0), its checks green on the last
  push; one browser test was flaky in CI on the push before it and
  passed on the next ([#887]). **Next:** the branch above.
- **Goods with another party, ADR-099,** with
  [its ADR](adr/0099-goods-with-another-party.md): planned on 9
  December on `adr-099-out-and-back`, from `main` at 88597ce5,
  December's branch 3, its requirements confirmed before drafting and
  each decision chosen as recommended; one came from the maintainer's
  reading of the boards, that a lent record names items and the lot is
  chosen when the goods leave. Goods lent, at a show or out for repair
  move to a place that stands for whoever holds them and stay the
  organization's own, On hand and in Stock value, never usable. They
  are taken back in parts, each posting can be undone, and what will
  not come back is closed at the value that left. A record has a day
  expected back and is late after it, on its list and on Home.
  Borrowed goods are a record outside stock. With it: a paper, Goods
  on loan; two number series; lent as a part of Not usable ([#646]);
  and four riders. It is one ADR with branch 4, consignment, which has
  its own playback. Built on 9 to 11 December by its brief, versions 1
  to 22, in the ignored `tmp/adr-099-out-and-back/`: 122 commits and
  its as-built, pull request [#883]. Fifteen migrations, 0102 to 0116,
  and the API revision from 8 to 9. Building settled what two walks of
  the built screens asked: Take from lists the places that hold the
  goods, with how much each can hand over, as Ship from does; stock
  held for a sale is said before Hand over's button; Lend's items say
  what is on hand; a record's History keeps what was undone. The
  reviews found 76, then the second review and the cloud review 35
  more in the fixes, two of them bugs and one a must fix, all mended;
  filed [#871] to [#882]. One read was a known miss, Take from's
  places at large, 508 ms against 300: [#882], ended by the branch
  above. The
  full verify passed on its retry. CI's burn-in then found the rail's
  last link under its foot at 1440 × 900, which the Mac could not see
  under its own product name: the links stand closer, the suite builds
  under the default name everywhere, and the rail has room for no more
  links until one Settings page ([#513]), which a unit test holds.
  Merged on 11 December as a merge commit (51d08372) and deployed,
  its plan check passed on the last push (run 48855651342), `main`'s
  CI 48863820035 and Deploy 48868294297 green. **Left:** what follows
  the merge (Still to do, by hand). **Next:** the branch above, then
  branch 4; a branch that adds a rail link builds [#513] first.
- **The shared pieces a phone meets** ([#543], [#564], [#170],
  [#160]), with
  [ADR-090's amendment](adr/0090-the-design-language.md): planned on 8
  December on `adr-090-phone-pieces`, from `main` at 9e4dff93, after
  [#837]'s merge, the requirements confirmed before drafting and each
  decision chosen as recommended. A message with an action stays until
  it is used or closed, and none covers a pinned bar or a dialog's
  buttons; a save says what was saved beside its field or button; a
  form dialog keeps its buttons at its foot by one rule in the theme
  and fills a phone's screen, a Close at its top; on touch a row, a
  picker's option, a menu's entry, a field and a switch are at least
  44 px, held by a touch check; and [#160]'s last four-place
  quantities, the part that drops if the branch runs late. The
  planning found that a phone's keyboard lies over a dialog, which
  `dvh` does not change, so the ADR's sentence is corrected. Its
  riders: the second review after the fixes, the planning skill's
  `evals.md`, and one home for four lessons ([#467]). No API change
  and no migration. Built on 8 December, 33 commits with the as-built,
  pull request [#863]; the full verify passed on 2c58b97a. The reviews
  found 30 and the second review 5, one a regression the fixes made;
  filed [#859] to [#862]. Building settled a phone's menu entries and
  options at 48 px, Undo's message keeping a timer of 10 s with a
  Close, and 14 server refusals held by a guard. Merged on 8 December
  as a merge commit (88597ce5) and deployed, `main`'s CI 48243045060
  and Deploy 48246220925 green. **Left:** one manual check (Still to
  do, by hand). **Next:** the branch above.
- **The Chinese words for a Location and a Site** ([#837]), with
  [ADR-054's amendment and its as-built](adr/0054-languages.md):
  planned on 7 December and built on 7 and 8 December on
  `fix-837-location-word`, from `main` at 22b8ba2a, 19 commits, pull
  request [#858]. In 简体中文 a Location reads 存放地点 at every depth
  and a Site 场所, where they read 库位 and 站点: 115 messages, 83
  lines of ten guides, four tests and three manual checks. A place
  named for its use is that use and 地点, eight names, 发货地点 and
  来源地点 among them; a sentence that names the place twice may say
  此处 or 该处 for one of them; beside 存放地点 the verb is 放; and the
  glossary refuses the two old words from now on. ChatGPT read the 213
  changed rows and the maintainer the short lists. Words alone: no API
  change and no migration, English and French as they are. The
  reviews: 57 findings, 11 fixed; filed [#851] to [#857]. Merged on 8
  December as a merge commit (9e4dff93), and what follows the merge
  done but one manual check (Still to do, by hand). **Next:** the
  branch above.
- **New order's Customer or Supplier field** ([#818]), with
  [ADR-026's amendment and its as-built](adr/0026-customers-and-suppliers-are-one-table.md):
  planned on 6 December and built on 6 and 7 December on
  `fix-818-customer-or-supplier`, from `main` at 8152e62, by its brief,
  versions 1 and 2, in the ignored `tmp/fix-818-customer-or-supplier/`:
  63 commits and its as-built, pull request [#848]. A partner gains two
  marks, Customer and Supplier, which put it first in the lists and
  refuse nothing, and it counts as either from its confirmed orders and
  its runs too, by one rule on the server. The five forms that choose a
  partner follow it, the others folded into a last row. New order names
  its field by the direction and says what is missing, Raise as draft
  no longer greyed, through one shared hook moved out of Receive stock
  ([#310], in part); Add a partner and Edit check themselves through it
  too. Two migrations, 0100 and 0101, the second dropping the old index
  ([#822]); the API revision stays 8. Riders: partners listed by pinyin
  and Edit's fields that could not be emptied ([#307]), Back after a
  draft ([#458]'s 30) and two lines of the design language ([#764]).
  Five reviews found 72, one Must fix, and 31 were taken; a second
  review of the riskiest files, on another model, found four more, two
  of them made by the fixes, all mended, and the design language now
  says what a form that turns off the browser's check owes. The full
  verify passed on 1d7d5769. One limit, for the handover guide: the
  Partners list and the pickers read every partner of an organization
  at once, inside their budget to about 4,500 (ADR-051's Watch;
  [`render.md`, "Before real customers' data"](runbooks/render.md#before-real-customers-data)
  counts them). Filed: [#836], who sells an item; [#837], the Chinese
  word for a Location, 存放地点, with 场所 for a Site; [#838], adding a
  customer from inside New order; [#839], the other forms' yes/no sent
  as nothing; and, from the reviews, [#843] to [#847]. Merged on 7
  December as a merge commit (9254bde) and deployed, `main`'s CI
  47965009030 and Deploy 47966952010 green, the live site naming
  9254bde at API revision 8. **Left:** what follows the merge (Still to
  do, by hand). **Next:** the branch above.
- **After [#848]'s merge, 7 December:** `/triage` applied, [#581] and
  [#607] closed, 21 comments, 11 label changes, and [#849] filed, a
  building step run a model up after two failures on its own code,
  `later`. Then [#850] ([#770]): the indirect packages of the three
  lock files refreshed by npm's own 7-day gate, 120 moved (59 in
  `server/`, 49 in the client, 12 in the fix runner) and none moved
  back, squashed (22b8ba2a). The refresh is a step after each merge
  from now on, at most weekly
  ([conventions.md, Dependencies](conventions.md#dependencies)).
- **Returns to a supplier, ADR-098** ([#262], [#671], [#693]), with [its
  ADR and its as-built](adr/0098-returns-to-a-supplier.md): planned on 3
  and 4 December and built on 4 to 6 December on
  `adr-098-supplier-returns`, from `main` at 7ff630cd with `main` merged
  in at 07075195, by its brief, versions 1 to 5, in the ignored
  `tmp/adr-098-supplier-returns/`: 97 commits and its as-built, pull
  request [#817]. A supplier return is raised against what a purchase
  received, or with no purchase, and nothing moves; Ship back writes the
  stock out, as a movement of its own kind, and its undo brings back the
  value that left; the supplier's answer is recorded, a credit, a
  replacement or nothing, with no payables. With it: a replacement
  received on the same purchase; a paper to travel with the goods;
  Returns in two tabs, From customers and To suppliers; [#671] whole;
  two Home tiles, hidden until shown; and one rule for whatever comes
  back after a late cost, a void, a customer's return or an undo
  ([#693]). Nothing that could drop was dropped. Choices made while
  building are S1a to S21a in the as-built. The reviews found 93 and the
  branch fixed 59; what they left is [#813] to [#816] and [#819] to
  [#833], one for each screen. The full verify passed on afa49049, and
  CI's every-browser run on 868b4533. Merged on 6 December as a merge
  commit (1a9f5fcf) and deployed, the live site on API revision 8
  since 12:14 pm. **Left:** what follows the merge (Still to do, by
  hand). **Next:** the branch above.
- **Expired lots and the pick list, ADR-097** ([#333], [#670], [#156]),
  with
  [its ADR and its as-built](adr/0097-expired-lots-and-the-pick-list.md):
  planned on 2 December and built on 2 and 3 December on
  `adr-097-expired-lots-pick-list`, from `main` at f906c9d0, by its
  brief, versions 1 to 16, in the ignored
  `tmp/adr-097-expired-lots-pick-list/`: 64 commits and its as-built,
  pull request [#801]. Picking never takes an expired lot, by the
  usable-stock test, on Ship, a release and a top-up, by the rule or by
  hand. Ship takes from a whole site, each lot from its own shelf, and
  Ship from lists only the places that hold the goods, each line filled
  with what can ship. A pick list is printed, every print kept, and
  Ship follows the latest; an order has an internal picking note.
  Three requirements were added while it was built: an organization
  may choose that Ship needs a pick list, off by default; a shipment
  keeps the list it followed and says what differed and why; and Ship
  takes the two names signed on the list, a second person's check
  being the organization's second choice. A shipment's carrier and
  tracking number can be corrected after Ship. All six steps that might
  drop were built: [#698], a customer's minimum shelf life, [#696], the
  orders rules file ([#652]), Record output's two expiry rules
  ([#331], [#442]'s first point) and a value printed once ([#747]);
  [#783] rode with them. Six migrations, 0089 to 0094, each adding
  only; seven error codes; no breaking change, the revision still 7.
  At large Ship of 5 lines reads 157 ms against 500. Its reviews walked
  `ship` and `make`, every task finished, and left 59 findings: 31
  mended, 19 filed as [#788] to [#799], 8 left. Filed beside the
  build: [#777], [#785] to [#787] and [#800]. The full verify passed at
  54d48dd2 on 3 December. One commit followed it, 77c42c57, the pick
  list printing a long item code whole: its gate is the pull request's
  checks and every browser, run by hand on it. Both passed, "Performance,
  plans" among the checks (run 47275681782, 31 minutes) and every
  browser as run 47273696644. Merged on 3 December as a merge commit
  (7ff630cd) and deployed, `main`'s CI and Deploy 47281733485 green.
  **Left:** what follows the merge (Still to do, by hand). **Next:**
  the branch above.
- **A new password, ADR-096** ([#725]), with
  [its ADR and its as-built](adr/0096-a-new-password.md): planned on 30
  November and built on 1 December on `fix-725-leaked-passwords`, from
  `main` at 4cb1eaae, by its brief, versions 1 to 3, in the ignored
  `tmp/fix-725-leaked-passwords/`: 25 commits and its as-built, pull
  request [#767]. A new password is 15 characters at least, counted by
  code points. One that has appeared in a known leak, by Have I Been
  Pwned's range service, or that anyone would try first, is refused on
  the five routes that set one, with one code, `password_refused`, and
  nothing used up: the reset link and the invitation still work. A
  name written in Chinese is compared in pinyin too. A lookup that
  does not answer lets the password through, `PASSWORD_LEAK_CHECK`
  turns the lookup off, and a password already set is left alone. On
  the four forms the refused field is marked and focused, through one
  shared field. No migration; the error codes gain one value and the
  API document's least length goes from 12 to 15, the revision still
  7. Its reviews walked `join` and `set-up`, every task finished, and
  left 32 findings: 16 mended, [#764] and [#765] filed, [#622]
  commented. The full verify passed at 28c95d13 on 1 December, and
  `main` came in last at c244acca. Merged on 1 December as a merge
  commit (9534a74b) and deployed. **Left:** what follows the merge
  (Still to do, by hand). **Next:** the branch above.
- **The fix runner, 30 November and 1 December:** on 30 November six
  fixes merged, each squashed:
  [#741] ([#740]), a ship dialog's test setting its own clock; [#738]
  ([#733]), `org:invite` adding `sslmode=verify-full` itself and saying
  why a connection fails; [#743] ([#742]) and [#745] ([#744]), the
  backup, the restore and the files check verifying the server they
  connect to; [#746] ([#739]), the packing slip's one signing block of
  three fields, each language's label on a line of its own; and [#748]
  ([#727]), a confirmed order saved again keeping its place in line for
  stock. Dependabot's [#734] to [#737] merged the same day (Dates).
  On 1 December seven more, each squashed: [#754] ([#752]),
  cross-spawn 7.1.2 and glob 14.0.6 in the server's lock, whose
  advisory had failed the audit of what ships on every pull request;
  [#749] ([#539]), Cancel order asking first; [#755] ([#589]), an
  item's names as a card a row on a phone; [#757] ([#241]), an order
  line offering no Edit once goods are in; [#759] and [#760]
  ([#758]), cross-spawn 7.1.2 in the fix runner's lock and, by a
  scoped override under `@hey-api/shared`, in the client's (ADR-019
  amended), Dependabot alerts 17 and 18; and [#763] ([#729]), a
  production run's row locked before a save checks its status. That
  day Dependabot's [#756] took the Agent SDK to 0.3.331, on which the
  runner has since fixed [#729], and its [#761] and [#762] closed
  Dependabot alerts 19, 21 and 22 (Dates); no alert is open. [#766]
  ([#750]) was closed unmerged: its first run on CI failed on the
  test it set out to steady, as [#750]'s comment of 1 December says,
  and the failed run's report is kept to 8 December. `/triage` ran on
  30 November: [#750], [#751] and [#752] filed, and [#753] for what
  that day left. No pick is left for the runner (below). [#751],
  the weekly Performance run judging nothing, is too wide for the
  runner: ADR-097's branch takes its first half, the run judging again.
- **The fix runner and the triage, 1 and 2 December:** after [#766]
  closed, five more merged, each squashed: [#768] ([#750]), Plan a
  run's test waiting for the Uses list; [#771] ([#659]), the probe
  asking only which model it runs on; [#772] (part of [#723]), the
  scheduled workflows off the hour and the half hour; [#773] ([#648]),
  a list that changed under Show more saying to refresh it; and [#774]
  ([#656]), Performance's median job named without an expression.
  [#775] ([#731]), `seed:volume` refusing to replace another
  database's manifest, merged on 2 December (5407914f), squashed.
  `/triage` ran on 1 December: [#769] filed, what ADR-096 left; [#770]
  filed, the lock files' indirect packages, `when-touched`; [#723]
  moved to `fix-now`; and seven comments. [#598] is parked by decision
  598c: `when-touched`, waiting for [#764]'s design decision. Two
  comments of 2 December: on [#764], that a test can measure layout
  shift, and a Try again button that cannot help; and on [#769], a
  fifth item, the leaked-password check on a throwaway account. The
  credit month from 9 November stands at 47.51 of its 100 US dollars
  on 2 December, over 46 runs, by the runner's own estimate, the run
  for [#731] among them (39 minutes, 1.42 US dollars). The session
  that ran the last of them counts about 18.08 US dollars for its own
  picks, over seventeen runs and one probe.
- **The fix runner beside the build, 2 December:** four more merged,
  each squashed, none from the branch's areas: [#776] ([#591]),
  Uncategorised emptied naming the open tab's type; [#778] ([#549]),
  History's side panel named by its heading; [#780] ([#569]), Items'
  No results naming the filters on; and [#781] (part of [#545]), one
  Undo for every message that offers it. [#545] stays open under a new
  title for what [#781] left: on a phone the message with Undo above
  any pinned bar. Two fixes open at once conflicted in
  `docs/manual-checks.md`, so the next now starts once the one before
  it is merged ([engineering.md](engineering.md#how-code-is-delivered)).
  [#782] is the flaky test [#569]'s full verify met, a run's close,
  "lists each line off plan"; [#779], the bell showing only the newest
  20 notifications, was filed the same day. The credit month stands at
  about 53.65 of its 100 US dollars on 2 December. Shortlisted and not
  run, each waiting on a choice: [#543], [#580], [#475], [#482], [#560]
  and [#753]. Run on 4 December, before ADR-098's build, one at a time
  and each merged before the next: [#785] as [#804], [#792] as [#806], [#805]
  as [#808], [#807] as [#809], [#788] as [#810] and [#777] as [#811],
  about 8.59 US dollars together. [#805] was the Help test that failed
  alone on the Mac; [#807], the API stopping when the database ended
  its connections, was found at the database's change that morning.
- **The triage of 12 December,** after [#883], [#885] and [#888],
  applied: 48 comments; [#875], [#877] and [#880] closed as duplicates
  of [#611], [#857] and [#820]; [#643] reopened, two Linux WebKit
  tests having stopped on the start screen in the full verify of 11
  December and passed on its retry; [#723] to `later` with its
  trigger, and [#814] to `when-touched`; five `fix-now` issues into
  Fix-ups; and five filed: [#889] (CI's time limits) and [#891] (a
  reference link with no definition), both closed by [#895]; [#890], a
  new seed each week for the generated tests; [#892], the unit tests'
  requests with no handler; and [#893], a flaky test of the supplier
  return's paper, `fix-now`. 259 open: 24 `fix-now`, 156
  `when-touched` and 79 `later`.
- **The triage after [#863]'s merge,** 9 December, applied: 15
  comments; [#653] closed; [#197] and [#859] to [#862]
  `when-touched`; [#864] filed, a density choice for each person,
  `later`; and [#865], what #863's reviews left, `when-touched`. 244
  open: 18 `fix-now`, 149 `when-touched` and 77 `later`.
- **The triage after [#817]'s merge,** 6 December, applied: 26
  comments, 8 label changes, [#819] and [#821] closed, and [#834]
  filed, Release keeping the lots chosen for Close, `later`. The same
  day [#835] took minimatch 11.0.10 in `server/` by an override, for
  Dependabot alert 23, at once as a security fix, squashed (8152e62).
- **The triage after [#801]'s merge,** 3 December, applied: [#783]
  closed, which [#801] built and its description left open by writing
  "and" before its number where "Closes" belonged; [#784]
  `when-touched`; [#442] and [#674] `later`, [#674] a feature of its
  own; [#802] and [#803] filed, each `when-touched`; and fifteen
  comments, the one on [#262] naming the clause 43bbd2c5 took out.
  222 open: 22 `fix-now`, 132 `when-touched` and 68 `later`. [#770]'s
  refresh of the lock files' indirect packages stays a pull request of
  its own on `main`, between branches; its text's Trigger line still
  says a branch's dependency step, a one-line edit for the next
  triage.
- **Drawn on the canvas and not built:** on the third board of the
  row "Lent and borrowed v13", Report sold for a store over several
  records waits for [#915], and Locations' With others rows for
  [#873]. The rest of that row, three boards, and the rows "Lent and
  borrowed v14", what the maintainer's look found, and "v15", the
  words after the reviews, are built by [#918]. The rows "Lent and borrowed
  v1", five boards and a note, and "Lent and borrowed v2", one board
  that corrects v1's second, confirmed on 9 December, are built by
  ADR-099's branch ([#883]), whose as-built names the rows that draw
  what its building and its reviews settled. The row "States v2", four
  boards and a note, confirmed on 8 December, is built by branch 2b
  ([#863]); "States v1" stays as its history. The row
  "The word for
  Location v1", one board and a note, confirmed on 6 December, is
  built by [#837]'s branch ([#858]). The row "Orders v16",
  two boards and a note, New order's Customer or Supplier field with
  the two marks, is
  built by [#818]'s branch ([#848]); the rows "Orders v11" and "Orders
  v15" are its earlier drafts, kept as its history, "Orders v15"
  holding the one drawing of the refused save; and the rows "Orders
  v17" to "Orders v20" draw what its building and its two reviews
  settled. The row
  "Orders v9", seven boards, is built by ADR-098's branch ([#817]), with
  the returns board of "Orders v1" ([#671]); the rows "Orders v10",
  "Orders v12", "Orders v13" and "Orders v14" draw what its building and
  its reviews settled, and its as-built says where the screens differ
  from "Orders v9". The row "Fixes v1" is built by [#804], [#810] and
  [#811]. The rows "Orders v3" to "Orders v8" are built by
  ADR-097's branch ([#801]): v3 the pick list, Ship from a whole site
  and expired lots; v4 and v5 a value printed once ([#747]); v6 Ship
  needs a pick list, and what a shipment differed by; v7 and v8 the
  signed names and the second person's check. One thing differs from
  the boards: Print pick list stays under Ship from, not beside Ship.
  Of "Orders v2", the packing slip's signing block is built ([#746]).
- **The counts kept ready, ADR-095** ([#716], [#625]), with
  [its ADR and its as-built](adr/0095-the-counts-kept-ready.md): built
  from 27 to 29 November on `adr-095-counts-kept-ready`, from `main` at
  463a15e1, by its brief, versions 1 to 6, in the ignored
  `tmp/adr-095-counts-kept-ready/`: 47 commits and its as-built, pull
  request [#726]. Facts for each code and its waiting lots, written in
  the save's own transaction under an organization lock and the codes'
  locks, filled after a start and compared each hour. At large Stock's
  counts read 42 ms where they read 398, the Lot view's 116, Home 144
  and a newcomer's 137; a save costs about 22 ms more. Nothing a person
  sees changes, and the API by one enum's order alone, the revision
  still 7. Migrations 0087 and 0088. Its rider ([#720]) is seven lint
  rules, 158 cases recorded and none fixed. Before the merge, on 29
  November: the full verify; backup run 46363319783; and the read-only
  check on the live database, which listed 87 migrations, 6 stock rows,
  none whose lot is another code's, and 4 organizations, the largest of
  37 codes. Filed from it: [#727] and [#729], bugs to fix now; [#728],
  [#730], [#731] and [#732]; and [#725], a new password checked for its
  length alone. Merged on 29 November as a merge commit
  (0b728f7d). On 30 November `main`'s Deploy was read green at
  4cb1eaae, `/api/health` saying `apiRevision: 7`. **Left:** what
  follows the merge (Still to do, by hand). **Next:** the branch
  above.
- **The browser tests against the built client** ([#530]), with
  [ADR-008's amendment and its as-built](adr/0008-testing-scaffolding-lands-in-v1.md):
  planned on 25 and 26 November and built on 26 November on
  `fix-530-built-client`, from `main` at 8b56ce82, `main` at e195386e
  merged in before its proof, by its brief, versions 1 and 2, in the
  ignored `tmp/fix-530-built-client/`: 26 commits, that merge and its
  as-built, pull request [#721]. The browser suite's client is built
  once a run into `client/dist-e2e/` and served by Vite's preview
  server, on the Mac and on CI, in place of the dev server, whose abort
  ([#530]) and stall ([#643]) it ends. `E2E_DEV_SERVER=1` keeps the dev
  server for one spec at a time. `en-XA`, and a page that throws on
  purpose for the crash page before sign-in, are in `npm run dev` and
  the tests' build alone, by one setting, and a production build that
  carries either stops. A test breaks one of the client's own files
  through the `clientFiles` fixture, and lint refuses a `/src/` path in
  a spec. The tests' API runs with no watcher. The proof passed on 26
  November: five Linux WebKit runs of five at six workers, 181 of 181
  each, on a Mac not fully quiet; the full verify at 3f4ef330; CI's
  every-browser run by hand (45912836889); and [#721]'s own run with
  its burn-in. On the Mac the whole suite takes about 6.5 minutes where
  it took 11, and Linux WebKit at two workers 4.7 where it took 6.0;
  CI's shards are not shown faster yet. While it was built, the dev
  server aborted once more on `main`, [#530]'s sixth on CI (run
  45868304881, passing when run again), and stalled once more at two
  workers ([#643]). No API change and no migration: the revision stays
  7, and no manual check changes. The reviews found 22, none a
  must-fix; the branch fixed 12, and its as-built names the rest.
  Merged on 27 November as a merge commit (463a15e1), which closed
  [#530] and [#643]. `main`'s CI passed on the built client, run
  46043574897: its shards took 9m46s, 9m11s and 11m21s, 327 passed in
  each; Deploy 46045037691 passed in 3m12s, and the API revision stays
  7. CI's every-browser run took about 11.5 minutes on the built
  client against 16m35s on the dev server (`main`'s scheduled run
  45878756378), one run each; shard by shard is not compared yet, and
  `gh run view 45878756378` gives the dev server's shards. **Next:**
  the branch above.
- **The triage after [#721]'s merge,** 27 November, applied: comments
  on [#142], [#521] and [#653], and [#722] filed, a build made with
  `NODE_ENV=development` shipping React's development code,
  `when-touched`, which rides with the next pull request that changes
  `client/vite.config.ts`. Then [#723] filed, `when-touched`: a
  scheduled run starts eight to ten hours after its cron time, the
  backup around 12:30 in Vancouver where the restore runbook says 3am,
  and its check around 17:45; every run passed, and the check allows a
  backup up to 26 hours old. 208 open: 22 `fix-now`, 128
  `when-touched` and 58 `later`.
- **The branch after ADR-094,** `fix-678-after-094`, with
  [ADR-094's amendment and its as-built](adr/0094-lots-at-receipt.md):
  planned on 24 November and built on 24 and 25 November from `main`
  at 20619bb2, brought onto d7040541 and then a9c40326, by its brief,
  versions 1 to 6, in the ignored `tmp/fix-678-after-094/`: 57 commits
  and its as-built, pull request [#717]. A late cost follows each unit
  once, in proportion ([#678], [#677]), a return bringing back what
  its shipment took; a return with no shipped cost lands at its lot's
  average, or waits and takes a cost ([#661]); the temporary trigger
  dropped (migration 0085); Stock value read by the page, its totals a
  read of their own, a row that waits saying so ([#664]); a lot's
  former codes kept, shown, searched and never given to another lot
  ([#665], migration 0086), with one start lot a code ([#669]'s 78);
  the top bar's close matches ([#654], [#618]); and an Activity log
  entry's changes one a line. The API revision rises to 7, so every
  tab open at the deploy reloads once. Its boards are the canvas's
  rows v19 to v23. [#664]'s four counts still read past 300 ms at
  large, and the branch moved none: the counts kept ready are [#716],
  an ADR of its own. The reviews found 117; the branch fixed 36 in 31
  commits, and [#695] to [#714] hold what they left, [#714] the small
  ones. Filed while building: [#693], a return made after its late
  cost, since built by ADR-098 ([#817]). The full verify passed on
  25 November at 6b6eb481, and so did
  CI's every-browser run on the pushed branch. Merged on 25 November as
  a merge commit (8b56ce82) and deployed, Deploy 45723140621 passing,
  `/api/health` saying `apiRevision: 7`; it closed [#678], [#677],
  [#661], [#664], [#665], [#654], [#618] and [#627]. Read only on the
  live database before the merge, after backup run 45720180879: no
  code with two start lots, no round trip, 4 "Lot updated" entries, 3
  late costs set, none at a run's close, and no pool at zero units
  with a value. The three late costs are trial entries, none with
  stock gone before its cost, so right under both rules. **Left:** its
  manual checks (Still to do, by hand). **Next:** the branch above.
- **Lots at receipt, ADR-094** ([#629]), with
  [its ADR and as-built](adr/0094-lots-at-receipt.md): planned on 21
  November and built from 21 to 23 November on
  `adr-094-lots-at-receipt`, from `main` at 9002a93d, by its brief,
  versions 1 to 11, in the ignored `tmp/adr-094-lots-at-receipt/`: 83
  commits and its as-built, pull request [#676], its own checks green.
  A lot's code made by the organization's own format, the supplier's
  lot beside it; an expiry that may be not known yet; a receipt with
  no order saying why and from whom; lot tracking started for a code
  that holds stock, from four doors; part of a lot moved to another,
  its trace and its cost with it, a late cost following the stock; and
  a lot change read on Movements as the action that made it. With it:
  [#650], [#647], [#617] and [#620] closed, and the other riders its
  R24 lists in part. The API revision rises to 6, so every tab open at
  the deploy reloads once. Its boards are the canvas's rows v15 to
  v18. The reviews found 100; the branch fixed 53, and [#669] holds
  what they left. Filed while building: [#661], [#664], [#665], [#677]
  and [#678]. Filed from walking the app on 23 November, none of them
  this branch's: [#666] to [#668], [#670] to [#672], [#674] and
  [#675]. Merged on 23 November as a merge commit (7fda7e40).
  `main`'s CI then failed on [#679], a keyboard test leaning on
  another test's data once it led a shard; the fix runner's [#682]
  (4a052090) fixed it on 24 November, and Deploy 45449156900 passed
  that morning, `/api/health` saying `apiRevision: 6`. **Left:** its
  manual checks (Still to do, by hand). **Next:** the branch above.
- **The triage after [#717]'s merge,** 25 November, applied: 18
  comments, 22 issues relabelled, and [#718] filed, a flaky text-size
  test, Inventory at Larger text, `fix-now`. 208 open: 25 `fix-now`,
  125 `when-touched` and 58 `later`. Open and named after it: [#716],
  which needs an ADR; [#714], the reviews' small ones, the fifth check
  for a lot at zero units among them; [#693], since built by [#817];
  [#643], its two workers
  merged as [#715]; [#718], fixed the next day by [#719]; and [#530].
- **The triage after [#676]'s merge,** 24 November, applied as
  proposed: [#664] reopened, since [#676]'s description had closed it
  (its line "Named, not closed" put a closing word before the
  number); [#661] and [#665] `fix-now`; [#652], [#654] and [#659]
  `when-touched`; [#685] filed, Start tracking lots… opening no dialog
  in Firefox on CI until the last try; [#672], [#675], [#678], [#680]
  and [#683] in the Fix-ups milestone. 199 open: 33 `fix-now`, 110
  `when-touched` and 56 `later`.
- **Movements, ADR-093's second branch,** `adr-093-movements`, from
  `main` at 0ebaac68, planned on 18 and 19 November (R24 to R35, 81a
  to 94a) and built on 19 and 20 November by its brief, v7, in the
  ignored `tmp/adr-093-movements/`: 90 commits and its as-built, merged
  on 21 November as [#655] (99891ea2), a merge commit, its CI on `main`
  green, and deployed, `/api/health` naming that commit with
  `apiRevision: 5`.
  Movements as a log in the address that reads as a stock card for one
  item, one find box for items, lots and orders, When one menu, the ways
  in with the history dialog gone, the item's latest movements, an
  order's Receipts and [#605]'s label, [#628]'s found stock, the count
  always with Back after Show more, the words (94a) and the riders. The
  reviews found 72; the branch fixed those chosen and the chat's later
  decisions in 60 commits, filed [#646] to [#654], and commented on the
  older issues. Every
  decision, 95a to 143a, each requirement marked, and what was built
  differently are in [ADR-093's as-built](adr/0093-inventory-and-movements.md),
  with ADR-090's amendment (the When menu, the find box, chips that
  wrap) and ADR-051's figures; its 143a is [#656]. **Left:** what
  follows the merge (Still to do, by hand). Next, [#629], ADR-094,
  above.
- **[#632], one 1,600 px page frame and table headers that stay,**
  [ADR-090's amendment](adr/0090-the-design-language.md) of 18
  November, with its as-built: planned and built on 18 November on
  `fix-632-page-frame`, 39 commits with the as-built, merged the same
  night as [#644] (0ebaac68), a merge commit, closing #632 and [#516];
  `main`'s CI passed and it was deployed at 23:57. Every page in one
  1,600 px frame, Home, Your account and Organization at 1,200,
  centred; one shared list table on 22 lists, its header staying under
  the top bar; a table too wide for its box scrolling sideways with its
  name pinned and, while the two take no more than half the box, its
  row's Actions; one height for what stays under the bar. With it:
  #516's burn-in scaled to a run budget, and the planning skill packed
  as a `.skill` file. The reviews found 54 and fixed 18; their issues
  are [#639] to [#642]; filed with them, [#637] (Stock and Reorder at
  1366, columns under the row, `later`), [#638] (a list's count shown
  always, for Movements) and [#643] (Linux WebKit's one flaky test,
  `fix-now`). Its live checks are still owed (Still to do, by hand).
- **The triage after [#644]'s merge,** 18 November, applied: no close
  and no new issue; comments on [#159], [#507], [#561], [#565] and
  [#616], each done in part by #644; [#507]'s 41 ticked; [#530], the
  CI web server's Node abort, its fix still to choose (vite preview,
  Node 24, or a report to Node), and [#643] in the Fix-ups milestone,
  `fix-now`; nothing moved to Movements. 186 open: 23 `fix-now`, 109
  `when-touched` and 54 `later`.
- **The triage of 18 November,** after [#635]'s merge, applied as
  proposed (its choices M and 77a to 80a): [#550] and [#602] closed, 26
  comments, [#607] and [#608] in the Fix-ups milestone, [#604] given its
  kind and [#534] a new `Needs:` line; 180 issues open, 21 `fix-now`,
  103 `when-touched` and 56 `later`. [#636], filed from #635's CI, a
  list's address write starting from the address before the last one,
  is fixed for Stock alone (3db1aa29) and rides with Movements.
  Movements' choices from it are in the claude.ai Project's doc of
  Movements' brief, v6.
- **Inventory and Movements, ADR-093** ([#587]), with
  [its ADR](adr/0093-inventory-and-movements.md): planned on 14
  November in a chat of its own, its requirements confirmed before
  drafting and its decisions chosen as recommended, the canvas's rows
  "库存与库存变动 第一版 · Inventory and Movements v1" and "第二版 · v2". One
  ADR, built as two branches from `main`: `adr-093-inventory`, its
  brief in the ignored `tmp/adr-093-inventory/`; then
  `adr-093-movements`, its brief in `tmp/adr-093-movements/`, started
  after Inventory and [#632] merge. Inventory was built from 15 to 17
  November, 119 commits with its as-built, pull request [#635], merged
  on 18 November as a merge commit (749b2dfc) and deployed,
  `/api/health` saying `apiRevision: 5`:
  one rule for usable stock and one read for a code's figures; Stock as
  a row per code opening to its places and lots, and the Lot view;
  Reorder; the item's Where it stands; Items' stock from the same count
  ([#590]); the old stock routes removed with the API revision at 5;
  and the reviews' fixes, among them a row's Actions in words, receiving
  on its order and a place written as its path. JIT is off for the
  app's connections; every read is inside its budget at small, and the
  nearest at large are on the Watch
  ([ADR-051's as-built](adr/0051-performance.md)). The reviews found 86;
  their issues are [#606] to [#631], with [#605] from the chat. The
  as-built is in [ADR-093](adr/0093-inventory-and-movements.md), each
  requirement marked. Its step 24 was done on 18 November (Still to do,
  by hand).
- **[#531], an item's own name in the organization's language,**
  [ADR-054's amendment](adr/0054-languages.md) of 14 November, with its
  as-built: planned and built on 14 November on `fix-531-base-name`, 36
  commits with the as-built, merged on 15 November as [#595]
  (01df44e), a merge commit, and deployed, Dependabot alerts 11 and 12
  seen fixed. Each organization says which language its
  items are named in, so a required language is met by the items' own
  names, not typed twice; a name kept in that language and the same as
  its own goes, and one that differs is chosen by the Owner in a list,
  never for them. Migration 0081 and two routes, the API revision
  unchanged. With it: the security fix for Dependabot alerts 11 and 12
  ([#446]), ADR-019 amended for its override, the check written into
  the branch's folder ([#571]), and parts of [#282], [#306], [#487],
  [#505] and [#551]. Its reviews found 39 and fixed 24; their issues
  are [#588] to [#594], [#590] waiting for Inventory.
- **The translations,** [ADR-054's amendment](adr/0054-languages.md),
  with its as-built: planned on 12 November and built on 12 and 13
  November on `fix-ups-i18n`, merged on 14 November as [#577]
  (4bcc15c5), a merge commit. No person reads
  French or Chinese, so ChatGPT's wording leads and two checks stand in:
  `scripts/i18n-rules.mjs`, the glossary's words, punctuation, settled
  messages and Chinese spacing, in verify and CI; and a meaning check on
  the API credit, calibrated before it decides. Round 2 and an extra
  round, the guides whole among it, went in through `import`; round 1's
  glossary findings where they still held; a pseudo-language, `en-XA`,
  and a test for cut text at 390 and 320 px; tests read a message by its
  id. Both languages stay beta. The next round exports `--since
  29cf53a7`.
- **Flows and states,**
  [ADR-090's amendment](adr/0090-the-design-language.md), with short ones
  in ADR-087 and ADR-088: planned and built on 11 November on
  `flows-and-states`, 23 commits with the as-built, merged the same day
  as [#568] (cc0beaf8), a merge commit;
  its requirements confirmed before drafting, its decisions chosen as
  recommended, and the as-built marks each. The five
  states and each shared piece's own states drawn once, in the design
  language's States section and the canvas row "状态 第一版 · States
  v1"; the patterns Items' reviews and its as-built handed it, with
  [#170]'s dense rows and [#536]'s adding several in a row; each feature
  asked for a wireflow, an interaction table and its five states; the
  playback in the planning skill; one Settings page designed for
  [#513]; and a code rules file held to 3,000 characters ([#517]). No
  code, API or migration: each screen's build has its issue, [#561] to
  [#567] filed on the branch. With it, `/code-review` checks a branch's
  new clones and its simplicity, and the planning skill closes a session.
- **[#547], the list search's plans,**
  [ADR-051's amendment](adr/0051-performance.md): planned on 10
  November and built on 10 and 11 November on `fix-547-search-plans`,
  19 commits with the as-built, merged on 11 November as [#558]
  (06cff0b4), a merge commit, and deployed; its requirements
  were confirmed before drafting, the playback's first use, and the
  as-built marks each met. A search reads Items' matching variants once,
  for the match, the rank and the counts, where it read them five times:
  141 to 58 ms at large on the Mac, 174 to 111 ms at small on GitHub's
  runners, and the Watch's line closed. The category filter and one
  invoice's PDF join the timed reads, the PDF with a budget of its own,
  1,200 ms, since ten requests queue on the server's one thread, which
  the Watch now keeps. No API change and no migration: [#533], [#546]
  and [#551]'s neighbours do not ride along. With it, Linux WebKit's run
  keeps a failed test's trace ([#521]), and Postgres in Docker gets 256 MB
  of shared memory, on the Mac and on GitHub's runners. The full verify's
  one WebKit miss was the theme's: [#557], a main button's hover in dark
  mode at about 3.7 : 1, `fix-now`, through the fix runner, merged the
  same evening as [#559] and deployed; MC-R103 passed on the live site.
- **[#526]'s first half, a refused document's page,**
  [ADR-071's amendment](adr/0071-documents-as-pdf-drawn-on-the-server.md):
  planned and built on 10 November on `fix-526-refused-document-page`,
  16 commits, merged the same day as [#556] (749cf944), a merge commit;
  the as-built is in the amendment,
  each requirement marked. A PDF link a route refuses answers with a
  short page in the app's language, its status kept, the document's own
  page as the way back and, for a missing name, the item's page as the
  way out; MC-2513 was walked by hand and every browser's run passed.
  With it, [#551]'s item 91, every join of two reads naming the
  organization; and, from the 30-minute look at [#521], which found
  neither memory nor CPU behind Linux WebKit's rare miss, a failed Linux
  run that keeps what Playwright left, which caught its first Linux
  WebKit miss the same evening, a screen still on the boot screen. MC-2513
  found that signing in, from any page of the app, landed on Home, older
  than this branch; sign-in now returns to the page asked for, with a
  browser test. The reviews' tidy-ups are [#555].
- **[#529], each working folder's own databases,**
  [ADR-089's amendment](adr/0089-a-briefs-steps-in-a-row.md): planned and
  built on 10 November on `fix-529-folder-databases`, 14 commits, merged
  the same day as [#554] (3d4fcdb1), a merge commit; the as-built is in
  the amendment, its Linux WebKit line with the third run added on
  [#526]'s branch. Each second folder gets its own dev, test and e2e
  databases from `node scripts/folder-databases.mjs <folder>`, and
  `../waf-fix` has them; the lock is in Postgres's own database; a test
  database ahead of its folder is made again; a folder that shares is
  refused. `../waf-fix` is back on `main`, its runs meeting the main
  folder's at the lock again.
- **Items, ADR-092** ([#476]): planned on 8 and 9 November, its boards
  the canvas's rows "Items v1", "Items v2" and "Items v2: flows and
  states"; built on 9 November on `adr-092-items`, 73 commits, merged on
  10 November as [#532] (3d2eb4a) and deployed, `/api/health` saying
  `apiRevision: 4`; the as-built is in [ADR-092's amendment](adr/0092-items.md).
  It went in squashed, as one commit, by mistake: a feature branch's
  pull request is merged from the terminal with `--merge`. Items holds
  everything the company keeps, by type and category, with its stock
  read from Inventory and several items changed at once; the item's
  page shows each variant's names and what documents will refuse
  ([#526]'s second half, checked on the live site on 10 November: a
  variation's English name added, the order's Print opened the PDF).
  Its reviews found 105 and fixed 53; their issues are [#533] to
  [#551], [#539] and [#547] `fix-now`, and the design language's items
  wait in `tmp/flows-and-states/dl-items.md`.
- **Customise Home,** decided in ADR-091: planned on 6 November and
  built on 6 and 7 November on `customise-home`, 78 commits, merged on 7
  November as [#515] (807fa43) and deployed the same day; the as-built
  is in [ADR-091's amendment](adr/0091-home-redesigned.md). Tiles and Recently
  opened move and hide, by buttons and by dragging; each person's
  arrangement is kept on their membership; the default order follows
  what their role may do; Orders · Draft, hidden until shown, opens
  Orders oldest first. Its reviews found 92, fixed 53, and filed #507 to
  #514. Its boards are the canvas's row "Customise Home v2" and decisions
  64a's and 81's.
- **Small fixes on the API credit:** the maintainer's API key carries a
  promotional US$100 a month, the current one ending on 9 December 2026
  (UTC), for the API and the Agent SDK but not Claude Code. A runner in
  the ignored `tmp/sdk-fix/` runs `/fix-issue <N>` through the Agent SDK
  in a second working folder: [#514] first, merged on 8 November as
  [#519], for about US$1.70, then [#483] as [#520], for US$1.23. It moved
  into the repository on `fix-runner`, merged on 9 November as [#523]
  (ad3680ac); the as-built is in
  [ADR-089's amendment](adr/0089-a-briefs-steps-in-a-row.md). From the
  main folder, `node scripts/fix-issue/run.mjs <N>`; one lock,
  `scripts/one-at-a-time.mjs`, lets a build and a fix verify at once,
  the second waiting at the parts they share.
- **The router for `/build-from-brief`,** [ADR-089's amendment](adr/0089-a-briefs-steps-in-a-row.md):
  planned on 7 November and built on 7 and 8 November on `build-router`,
  40 commits, merged on 8 November as [#518] (fc6f90d); the as-built is
  in the amendment. Each step runs on
  the model its brief names, from engineering.md's "Which model runs a
  step"; a Sonnet or Haiku step that fails on its own code runs again on
  Opus, once a run; a run shows its plan and checks the branch, the tree
  and Claude Code's version first; each stop prints a short summary with
  its model, minutes and tokens; the reviews run through `/review-step`.
  The loop runs on the session's model, kept on Opus by the Mac's own
  settings file, settings.local.json in `.claude/`, since a skill's
  model holds one turn.
  CI burns in the browser specs a pull request changes. With it:
  Customise Home's review findings 89, 90 and 91, one helper for a
  keyboard drag, Linux WebKit in the full verify, and [#516] and [#517]
  filed. The steps took about half the brief's guessed time.
- **[#506], the test of Home's More menu in Firefox:** merged on 6
  November as 965fdd76 and deployed with [#477] (Deploy run 42279308129),
  `/api/health` and `version.json` naming it with `apiRevision: 3`.
  `main`'s first every-browser run after #477 failed in Firefox on that
  test alone (run 42263826673), the test's fault and not the app's; the
  branch's run of every browser by hand passed, and so did `main`'s run
  after the merge (42277221713).

- **ADR-091, Home redesigned** ([#335]): planned on 4 November and built
  on 5 and 6 November in [#477], merged on 6 November at 7d9af388 with 76
  commits and deployed with [#506]; its as-built is in
  [ADR-091](adr/0091-home-redesigned.md). Home's
  three moments are built to the design language: Getting started and the
  welcome first, then what needs you now, a few large tiles that open
  their lists, and one main action by role, with More. `GET /home`'s
  median on GitHub's runners is 177 ms, so Home's known miss is gone
  ([#276]). The type scale and the corners reach every screen; the lists
  keep their filters and sorts in the address ([#302]); Help is a modal
  sheet on a narrow window ([#272]). The reviews' follow-ups are [#478]
  to [#505], [#505] holding the small ones; `/triage` read its areas
  after the merge and folded nine of them into #505. The reports moved
  into the ignored `tmp/adr-092/from-adr-091/`, which Items' and
  Movements' branches read.

- **ADR-090, the design language** ([#338]): [#465], planned and built on
  4 November, its own docs pull request, its as-built in
  [ADR-090](adr/0090-the-design-language.md): eight principles and
  their patterns, at five width classes, in a design language document
  of their own.
  With no newcomers to test with, a panel of personas walked two
  journeys instead (`/usability-walkthrough panel <journey>`): `home`,
  four personas, 45 findings, and `on-the-road`, a sales rep on a slow
  phone, 17. The reviews found 27 more, 13 fixed on the branch and the
  rest in [#467]. The type is drawn on the canvas in a row of its own, at
  each text size, and 16 px stays for text a person decides by. Home's
  redesign, ADR-091 ([#335]), is built to it.

- **The Fix-ups' first batch, CI that can be trusted:** [#435], merged
  on 3 November as 066f05a1 and deployed the same day (Deploy run
  41714355019), closing [#183], [#232], [#248], [#290], [#271], [#334],
  [#340] and [#342]; its decisions and as-builts in
  [ADR-008](adr/0008-testing-scaffolding-lands-in-v1.md)'s and
  [ADR-051](adr/0051-performance.md)'s amendments. On #435: a run of
  every browser by hand passed with `failOnFlakyTests` on, a label started
  no run, and the first timed run's medians passed (Home 237 ms of 300).
  After the merge, the flake hunt by hand on `main` passed: the client's
  unit tests 5 runs of 5, the server's end-to-end suite 3 of 3 (1,229
  tests). [#233] stays open as a watch. `main`'s ruleset requires "CI —
  all jobs" alone since 2 November, with "Commits — no placeholder
  identity", so "Against main" is required too.
- **The Fix-ups' second batch, the typo lookup** ([#225]): built on
  `fix-225-typo-lookup` in [#449], as
  [ADR-051](adr/0051-performance.md)'s amendment for #225 and #276 and its
  as-built say. Three changes: each pass one statement, the trigram
  indexes led by the organization (migration 0077, `btree_gin`), and the
  orders' partner arm as an array. The second timed run's median was 231
  ms against the 240 ms bar, so #225's known miss is gone; Home's ([#276])
  holds until 31 January 2027, for its redesign. Deployed on 4 November
  (Deploy #95): `btree_gin` 1.3 is on production, backups #72 and #73 ran
  after it, and restore drill #4 restored the first dump holding it.
- **ADR-089, a brief's steps in a row** ([#348]): [#403], merged on 2
  November, its as-built in
  [ADR-089](adr/0089-a-briefs-steps-in-a-row.md). Claude Code's steps of
  a brief now run in a row, each in a `brief-step` subagent, and the
  check before an ADR is `scripts/adr-check.mjs`. Its amendment of 2
  November, [#417], adds `/fix-issue <N>`: a cloud session's prompt is
  that one line. The planning skill was packed from `main` and uploaded
  again after #417.
- **ADR-085, low stock** ([#288]): [#361], merged on 2 November, its
  as-built in [ADR-085](adr/0085-low-stock.md). All its required checks
  passed, with Claude Code Review's expected failure (it skips a pull
  request that changes its own workflow, [#247]). Its merge raised the
  API revision to 2; what it still needs is under Still to do, by hand.
- **ADR-084, an error tracker** ([#287]): [#329] merged and deployed on
  30 October, its as-built in [ADR-084](adr/0084-an-error-tracker.md).
  Sentry was set up the same day, as
  [`render.md`, "The error tracker"](runbooks/render.md#the-error-tracker-adr-084)
  records, and MC-4101, MC-4102 and MC-4105 passed on the live site.
- **The planning skill** ([ADR-088](adr/0088-planning-in-the-chat-as-a-skill.md))
  was uploaded on 30 October. The chat's container holds the copy at
  `/mnt/skills/plugins/plan-feature/`, read only and without `evals.md`;
  each session compares it with `main`'s first. ADR-084's session
  walked `evals.md`'s prompts 1, 2, 3 and 5; 4 waits for a patch that is
  refused. Prompt 2 found the issue command
  printing no issue's text, so the skill's fix rode with ADR-084, and
  the fixed skill was packed from `main` and uploaded again on 30
  October, after [#329]. It differs from `main`'s copy only in the
  quotes claude.ai's upload puts around its description, which
  [#361] added to `main`'s, and since its merge the two match, with no
  upload (checked on 2 November). [#403] and [#417] changed it, so it
  was packed from `main` and uploaded again, last after #417; prompt 2
  passed on 2 November, and 3, 5 and 6 are still to walk.
- **The triage** is done (28 October;
  [engineering.md, Triaging the open issues](engineering.md#triaging-the-open-issues)):
  every open issue has its group and area labels, the `fix-now` ones are
  in the [Fix-ups milestone](https://github.com/Zhenzhong-Zhou/web-app-foundation/milestone/1),
  and [#178]'s hooks are [#293] of their own. [#225] was closed after
  [#186], then reopened on 29 October, when slower runners put the typo
  lookup at 333 to 363 ms. A commit whose message named it after a
  closing word closed it again when that commit reached `main` the same
  day, and it was reopened on 3 November. Since #435 a timed run is three
  rounds judged by their median ([#342]); on 3 November the typo lookup's
  was 248 ms and Home's 237, each under its 300 ms budget, with one round
  in three over it.
- **The last merges:** on 20 December, Dependabot's [#928], [#929],
  [#931], [#930] and [#932], each squashed, the last as d4f1035. On
  19 December, [#927] (Playwright 1.66.0) as a merge commit
  (07e3c03d), deployed by Deploy 50574480231. On 18 December, [#925]
  (ADR-100, the demo loader) as a merge commit (4cf2e781), and then
  [#926] (its wider set) as a merge commit (ef031ff7); before them, late on 17 December,
  [#924] (what consignment's build taught, docs and skills alone) as a
  merge commit (17758157). On 17 December, [#918] (consignment out,
  ADR-099's second branch) as a merge commit (4288f177), deployed by
  Deploy 50188183403, and then [#923] (the plan into the repository,
  docs only) as a merge commit (7cd149ae), which started no CI on
  `main` and no Deploy. On 15 December, the fix runner's [#912]
  ([#560]), squashed (336dcb14), and then [#913] (the first restore by
  hand, docs only) as a merge commit (4842c1c4). On 14 December, the
  fix runner's [#901], [#902], [#903], [#905], [#907], [#909] and
  [#910], each squashed, the last as 1df0eb7a; Dependabot's [#898] and
  [#897] between them; and then [#911], the lock files' refresh,
  squashed (c6b4b4e5). On 13 December, [#895] (the prompt audit's
  flags and the commit check) as a merge commit (951f866d). On 12
  December, [#885] (Take from's places in
  one read, [#882]) as a merge commit (be99fb0), and then [#888] (the
  backups' bucket rules read by command, docs only, part of [#869]) as
  a merge commit (5da7e3d3), which started no CI and no Deploy. On 11
  December, [#883] (goods with another
  party, ADR-099) as a merge commit (51d08372), deployed by Deploy
  48868294297. On 9 December, the fix runner's [#867]
  ([#866]) and [#868] ([#722]), each squashed, `main` then at
  24af989e. On 8 December, [#858] (the Chinese words for a
  Location and a Site) as a merge commit (9e4dff93), deployed by
  Deploy 48134965907, and then [#863] (the shared pieces a phone
  meets) as a merge commit (88597ce5), deployed by Deploy 48246220925.
  On 7 December, [#848] (New order's Customer or
  Supplier field) as a merge commit (9254bde), deployed by Deploy
  47966952010, and then [#850] ([#770]), squashed (22b8ba2a). On 6
  December, [#817] (returns to a supplier,
  ADR-098) as a merge commit (1a9f5fcf), deployed, and then [#835],
  squashed (8152e62). On 3 December, [#801] (expired lots and the
  pick list, ADR-097) as a merge commit (7ff630cd), deployed by Deploy
  47281733485. On 2 December, the fix runner's [#774] and
  then [#775], each squashed, `main` then at 5407914f. Late on 1 December, [#767] (a new
  password, ADR-096) as a merge commit (9534a74b), then the fix
  runner's [#768], [#771], [#772] and [#773], each squashed. Earlier
  on 1 December, the fix runner's [#754],
  [#749], [#755], [#757], [#759], [#760] and [#763], each squashed,
  and Dependabot's [#756], [#762] and [#761], `main` then at 94750bb4.
  On 30 November, the fix runner's [#741],
  [#738], [#743], [#745], [#746] and [#748], each squashed, and
  Dependabot's [#734] to [#737], each as a merge commit (above), `main`
  then at 633a2297. On 29 November, [#726] (the counts kept ready,
  ADR-095) as a merge commit (0b728f7d). On 27 November, [#721] (the browser tests
  against the built client) as a merge commit (463a15e1), deployed by
  Deploy 46045037691. On 26 November, [#719] ([#718]), the fix
  runner's, the text-size test reading again until the page fits,
  squashed (e195386e); `main`'s CI then failed once on the dev server's
  abort ([#530]), run 45868304881, and passed when its failed job was
  run again. On 25 November, [#717] (the branch after
  ADR-094) as a merge commit (8b56ce82), deployed by Deploy
  45723140621; before it, [#715], the fix runner's, Linux
  WebKit on CI's two workers in the full verify, part of [#643],
  squashed (a9c40326). On 24 November, after [#686]: [#688] ([#666]),
  [#689] ([#675]), [#690] ([#680]), [#691] ([#683]), [#692] ([#685])
  and [#694] ([#687]), the fix runner's, each squashed, `main` then at
  d7040541, which the live application ran on 25 November at revision
  6; `main`'s CI failed once between them, at 007b226a on [#685]'s
  test, which [#692] mended. Earlier that day, [#682] ([#679]), the fix
  runner's, squashed (4a052090); then Dependabot's [#681],
  typescript-eslint 8.73.0 in the client, and [#684], six production
  updates in the server, whose CI on `main` failed while npm's
  registry answered "OK" where `npm audit signatures` asked for JSON,
  for about an hour, and passed on its second rerun with no change,
  both deployed by Deploy 45462017871; then [#686] ([#672]), the fix
  runner's, squashed (20619bb2), deployed by Deploy 45472701260. On 23
  November, [#676] (lots at receipt, ADR-094) as a merge commit
  (7fda7e40). On 21 November, [#655] (Movements, ADR-093) as
  a merge commit (99891ea2); then Dependabot's [#657], the Agent SDK
  0.3.325 in `scripts/fix-issue/`, and [#658]; then [#660], Movements'
  server test writing its query without a replace, which fixed code
  scanning alert 15 (9002a93d). On 18 November, [#635] (Inventory,
  ADR-093) as a
  merge commit (749b2dfc); on 17 November, [#634] ([#633]), the fix
  runner's, squashed (25d31add); on 16 November, [#603] ([#602]'s API
  half), the fix runner's, squashed (c0fa8432), and Dependabot's [#600],
  [#601] and [#599], each as a merge commit; on 15 November, [#597] ([#596]), the fix
  runner's, as a merge commit (ffe298d9), and [#595] ([#531]) as a merge
  commit (01df44e); on 14 November, [#577] (the translations) as a
  merge commit (4bcc15c5); on 13 November, [#572], Dependabot's raise of
  `@hono/node-server` in `scripts/fix-issue/`; on 11 November, [#568]
  (flows and states) as a merge commit (cc0beaf8); before it, [#558] ([#547]) as a merge
  commit, then [#559] ([#557]), the runner's, as a merge commit too
  (c1f7b6d0), by mistake: its branch took `main` in GitHub's conflict
  editor, and a runner's pull request is squashed, with the two lines it
  prints. On 10 November, [#532] (Items), squashed by
  mistake, then [#554] ([#529]) and [#556] ([#526]'s first half), each
  as a merge commit. On 9 November, as a
  merge commit, [#523] (the runner in the repository). On 8 November, as merge commits, [#518] (the
  router), [#519] ([#514]) and [#520] ([#483]), the last two from the
  runner; a runner's pull request is squashed from now on, with the two
  lines it prints. On 7 November, from
  the terminal as a merge commit, [#515] (Customise Home). On 6 November, from the terminal as merge commits,
  [#477] (ADR-091) and [#506]. On 4 November, from cloud sessions, [#468]
  ([#466]) and [#469] ([#462]), each as a merge commit, since the button
  offered the method used last; a cloud pull request is merged from the
  terminal from now on ([engineering.md](engineering.md#how-code-is-delivered)).
  Before them, after ADR-090's reviews, [#463]
  ([#155]'s last parts, its invoice's moved to [#462]) and [#464] ([#448],
  proved by the plan check in its cloud session); before them, [#450]
  ([#445], on the Mac), and
  from cloud sessions through `/fix-issue`, the cloud credit's last day:
  [#451] ([#312]), [#452] ([#267]), [#453] ([#447]), [#455] ([#214]),
  [#456] ([#432]) and [#457] ([#454], found by ADR-090's `home` panel);
  [#310]'s session stopped for its size, and its nine dialogs are a Mac
  branch of their own. From cloud sessions, 3 November, through
  `/fix-issue`: [#438] ([#355]), [#439] ([#273]), [#440] ([#353]), [#443]
  ([#430]) and [#444] ([#354]); from cloud sessions, 2 and 3 November: [#411]
  ([#212]), [#412] ([#357]), [#413] ([#286]), [#414] ([#311]), [#415]
  ([#279]), [#416] ([#356]'s first part), [#418] ([#358]), [#424]
  ([#315]), [#425] ([#242]), [#427] ([#179]), [#429] ([#428]), [#434]
  ([#125], ADR-035 amended), [#436] ([#165]) and [#437] ([#245], the whole
  app asking a browser not to translate it); [#417] (`/fix-issue`,
  ADR-089 amended, 2 November); [#222], [#256], [#265], [#301], [#309]
  and [#341] closed by hand as fixed by [#361]; [#405], [#406] and [#407]
  ([#310]'s Receive part, [#304] and [#323], from cloud sessions, 2
  November; [#313] closed as fixed by [#361]); [#404] ([#303], 2 November); [#403] (ADR-089, 2 November);
  [#399], [#400] and [#401] ([#359], and [#245]'s
  first two parts, from cloud sessions, 2 November); [#367] to [#370]
  (Dependabot, 2 November); [#366] (Dependabot's 7-day cooldown, 2
  November); [#361] (ADR-085, low stock, 2 November); [#344] (a time
  zone's city after a dash, for British Columbia's new Pacific Time,
  closing [#343], 1 November);
  [#349], [#350] and [#351] ([#294], [#345] and [#346], from cloud
  sessions, 1 November); [#329] (ADR-084, the error tracker, 30
  October), [#327] ([#318], the chat-side planning skill,
  ADR-088, 29 October, deployed; on 30 October its branches pruned and
  `scripts/clean-local.sh` run for the first time), [#325] ([#316], one
  rate limit per person, ADR-011 amended, 29 October), [#317] ([#260],
  product names and search, ADR-056 amended, 29 October), [#291]
  (`docs-start-here`, ADR-086's part 2 and ADR-087, 28 October), [#259]
  (`docs-moves`, ADR-086's part 1, 27 October), [#257] (the emails'
  design, ADR-083, 27 October), [#254] (CI's reliability, closing
  [#252], 26 October), [#251] (the organization's square logo, ADR-060
  amended, 26 October) and [#247] (the brand, ADR-082, 25 October).
- **The release:** v0.7.0, tagged on 16 October 2026; both packages'
  versions are 0.7.0.
- **Migrations** through 0122 (ADR-099's six for consignment, 0117 to
  0122, in [#918]), 123 files in `server/src/database/migrations/`.
- **Render:** a free database (`foundation-db`, created 4 December 2026,
  the third, replacing the one of 5 November, whose rows all went with
  it; it stops answering on 3 January 2027)
  and a free web service, with the static site. Deploy runs from the
  `production` environment, which allows `main` alone and holds both
  deploy hooks (ADR-081; [`render.md`, "Deploys"](runbooks/render.md#deploys-adr-081)).
  The uptime monitor is UptimeRobot's, since 25 October
  ([`services.md`, "In production"](runbooks/services.md#in-production)),
  asking `/api/health/ready` since 1 December, which reads the
  database, where `/api/health` does not.
  Since 29 October each limit counts per person, or per the address
  Cloudflare saw, at 100 a minute
  ([`render.md`, "Rate limits and the client's address"](runbooks/render.md#rate-limits-and-the-clients-address-adr-011-amended-316)).
- **Claude Code Review** still rarely runs the plugin's full review
  ([#253]): on #435 it finished in one run and posted, with nothing
  refused, but in 6 turns with Sonnet alone; the reading is on #253.

## Dates

- **The translations, before 30 November:** merged on 14 November,
  [#577]. Round 2 was ChatGPT's and Claude's reviews of the export at
  `19e1b7aa` (6 November 2026); the extra round, ChatGPT's, of the export
  at `fe6c7e1d` (12 November); round 1's export was at `b933b912` (22
  October). Their workbooks stay in the ignored `review/`, round 1's data
  in the ignored `tmp/i18n-review/`. [#595]'s 47 messages were drafted in
  French and Chinese with no reviewer, for the next round, and so were
  [#635]'s. The phone checks set aside for the
  reviewer who reads only Chinese stay owed in MC-2406 and MC-2710.
- **Dependabot, from 2 November:** with its 7-day cooldown ([#366]), it
  opens a pull request only for releases already 7 days old, so each
  merges once green, one at a time. [#403] makes Claude Code Review skip
  them, since a run Dependabot starts is refused by the action and gets
  none of the repository's secrets.
- **Dependencies, from 9 November:** `fix-runner` took every update in
  range on 8 November, under the maintainer's one-time exception to the
  7-day rule, Sentry 11.11.0 first as a security fix; rimraf 6.1.4
  closes alert 9 in `server/`. From Items' branch on, the rule is as
  before: each branch takes, package by package, the newest version in
  range that is 7 days old that day. Dependabot alerts 11 and 12
  ([#446]) were taken at once on `fix-531-base-name`, as a security fix:
  eslint 10.15.0, the server's unused `@eslint/eslintrc` removed, and a
  scoped override taking typescript-estree's minimatch to ^11.0.5
  (ADR-019, amended), removed on 24 November, once typescript-eslint
  8.73.0 depended on minimatch ^11 (below). Inventory's branch took
  `@vitejs/plugin-react` 6.3.0, `typescript-eslint` 8.72.2,
  `@aws-sdk/client-s3` 3.1165.0 and `user-event` 14.6.9, the last three
  on 16 November. [#632]'s branch took vite 8.3.8 and
  `@aws-sdk/client-s3` 3.1167.0, and, by the maintainer's choice on 18
  November, prettier 3.10.1, `@formatjs/cli` 6.19.0 and `user-event`
  14.6.10 hours short of their 7 days, the rule waived for those three
  alone (ADR-090's as-built). Movements' branch took
  `@aws-sdk/client-s3` 3.1168.0 and Nest 12.5.0 (73431f62), then
  `@nestjs/cli` 12.0.13 and `@nestjs/swagger` 12.1.2 (c31352ba), in
  `server/`. `@playwright/test` 1.65.1 was tried on 20 November and not
  taken: it carries 1.65.0's Firefox, and 19 of 159 tests crashed in
  the Linux image; Dependabot skips 1.65.0 and 1.65.1 ([#521]).
  typescript-eslint 8.73.0 came for the client as Dependabot's [#681]
  on 24 November; the server took it on `fix-678-after-094` that day
  (091ef1ee), with `@aws-sdk/client-s3` 3.1171.0, `@formatjs/cli`
  6.19.1, `@nestjs/testing` 12.5.1 and Sentry 11.14.0, and react-intl
  12.1.8 in the client; then both minimatch overrides and ADR-019's
  line went (d3e1d404), every copy 11.0.5 or later in an install
  without them and `npm audit` clean. The same branch added fast-check
  to `server/` for its generated test, and on 25 November took
  `@formatjs/cli` 6.20.0, fast-check 4.10.3, vitest 5.1.1, msw 3.0.7
  and react-intl 12.2.0 (6e97ff5c), vitest's tinybench and tinyexec
  held at their locked versions, a day or two old otherwise; the rest
  by their days, as Dependabot offers them. Held:
  `@playwright/test` at 1.64.1, pinned, its Firefox 159
  crashing in the Linux image ([#521]); `jsdom` at 30.1.3, pinned, 17
  unit tests failing on 31 ([#522]); TypeScript 7 ([#336]); fontkit 3,
  outside its range. `fix-530-built-client` took, on 26 November,
  `@aws-sdk/client-s3` 3.1172.0 and then 3.1173.0 and Sentry 11.15.0 in
  `server/`, and Sentry 11.15.0, `user-event` 14.6.13 and
  react-router-dom 7.18.6 in the client (ebc17eb9, 9a61170e); the
  second commit's message lists what comes of age next, from 27
  November. In `server/` a dependency step runs plain `npm ci`: with
  `--ignore-scripts` argon2's install script is skipped. A second
  one-time exception to the 7-day rule was considered on 26 November
  and not taken; each branch's dependency step goes on as before.
  `adr-095-counts-kept-ready` took, on 27 and 29 November, Nest 12.6.0,
  `@aws-sdk/client-s3` 3.1175.0, nodemailer 10.6.1, pdfmake 0.3.15 and
  Sentry 11.16.0, then fast-check 4.11.0 (e01d0a1d, 2a9dc009). Of age
  from 30 November and not taken: MUI 9.6.0, react-intl 12.2.1 and
  typescript-eslint 8.74.0; 2a9dc009's message lists the rest, day by
  day to 5 December. On 30 November Dependabot took four ([#734] to
  [#737]): in `server/`, intl-messageformat 12.2.1 and `@formatjs/cli`
  6.22.0; in the client, MUI 9.6.0 and react-intl 12.2.1, then
  `@formatjs/cli` 6.22.0 and eslint-plugin-testing-library 7.16.3.
  `fix-725-leaked-passwords` took, on 1 December,
  `@aws-sdk/client-s3` 3.1176.0, `@formatjs/cli` 6.23.0, Sentry 11.17.0
  and typescript-eslint 8.74.0 (f38ca592), then `@axe-core/playwright`
  4.14.1 (9d2cea6f); `@formatjs/cli` 6.23.0 depends on two packages at
  a beta, kept as a development tool's (ADR-096's as-built). Taken at
  once that day, as security fixes: cross-spawn 7.1.2 and glob 14.0.6
  in `server/` ([#754]); cross-spawn 7.1.2 in the fix runner's lock
  ([#759]) and, by a scoped override, in the client's ([#760]), since
  `@hey-api/shared` pins 7.0.6 exactly (ADR-019, amended), for
  Dependabot alerts 17 and 18; and, by Dependabot's own pull requests
  for alerts 19, 21 and 22, minimatch 11.0.10 in the client ([#761]),
  a day old, and terser 5.51.4 in `server/` ([#762]). `npm audit`
  named none of those three when their alerts opened: the alerts page
  is the list to read. About 200 indirect packages of age are behind
  in the two lock files, since a dependency step takes what
  `npm outdated` names, which is how the client's minimatch stayed at
  11.0.5 almost three weeks after 11.0.8 was published; Dependabot's
  version updates do not reach indirect packages for npm. A
  dependency step reads what Dependabot took before it takes
  anything. `fix-818-customer-or-supplier` took, on 6 and 7 December,
  sharp 0.35.6 in `server/` (7d1abd3c), then `@aws-sdk/client-s3`
  3.1181.0, nodemailer 10.6.2 and Sentry 11.21.0 in `server/` and
  Sentry 11.21.0 in the client (56b2e097), whose message lists what
  comes of age next, day by day to 14 December.
  `@testing-library/jest-dom` 8.0.0, a major, is held as a change of
  its own. TypeScript 7 stays held ([#336]): on 7 December 7.0.2 is
  the latest and 7.1.1-rc is out, and typescript-eslint, `@nestjs/cli`
  and `@nestjs/swagger` each need a release of their own once 7.1 is
  stable (ADR-019's table). On 7 December [#850] refreshed the three
  lock files' indirect packages ([#770]), which a dependency step never
  reached: 120 moved, each at least 7 days old, none moved back. On 19
  December `@playwright/test` moved to 1.66.0, still pinned exactly
  ([#927]), which ends [#521]'s hold; jsdom and TypeScript 7 stay
  held. On 20 December Dependabot's five pull requests were merged
  (Where things stand). [#920]'s branch then took nodemailer 10.6.7
  (f855d03b), a security fix in how an address is read, and prettier
  3.10.3 on both sides (3e22c635), whose message lists what comes of
  age next, day by day to 28 December, Nest 12.7 on 22 and 23
  December. The server's `allowScripts` names argon2 by its version,
  which a raise leaves behind: the branch moved it to 0.45.3.
- **The translation review:** done on 2 November with the API credits,
  against the glossary: the catalogues' findings in [#371] to [#397],
  one area each, and the Help guides' in [#398]. A second pass, for how
  natural the Chinese and the French read, built on the first: its
  findings are comments on those issues, and on five new ones, [#419] to
  [#423], for areas the first pass had none in. All are `fix-now`, one
  batch of the Fix-ups milestone, before 30 November, with the style
  rules the second pass used going into the glossary's Writing
  conventions. Their data stays in the ignored
  `tmp/i18n-review/` on the maintainer's Mac. The cloud credit ended on 4
  November; the API key's credit is US$100 a month (Where things stand).
  Decided on 3 November: every suggestion applied, the natural pass's
  where both passes have one; [#148], [#149] and [#249] riding along.
  The guides' natural-wording pass ran the same evening, for
  US$4.77: 436 findings, in two comments on [#398]. The rest goes into
  ADR-054's amendment, `fix-ups-i18n`'s first commit. One exception to
  every suggestion applied, decided on 10 November: the glossary's words
  from ADR-092 win over a suggestion written before them, Item as
  article and 物品, Product as produit and 商品, and 产品 only in the
  licences' terms, as the comments on [#375], [#382], [#386], [#390],
  [#391], [#395] and [#398] say. On 12 November ADR-054's amendment
  replaced every suggestion applied: the later rounds lead, round 1's
  glossary findings go in only where no later round changed a message,
  and its natural-wording suggestions, the guides' 436 among them, are
  overtaken; the 10 November rule holds for every round.
- **31 January 2027:** Home's known miss ([#276]) ends, moved from 30
  November for its redesign: ADR-091 ([#335]) must bring Home within its
  budget, with the same headroom, and remove it.
- **Cloud sessions:** what they taught is in the working agreements,
  "Cloud sessions" under
  [How code is delivered](engineering.md#how-code-is-delivered). On 2
  November: Dependabot's cooldown ([#366]); [#359]; [#245]'s first two
  parts; then [#303], widened to every item picker, [#339], [#310]'s
  Receive part, [#304] and [#323], each merged; [#310]'s other dialogs
  are listed on the issue. On 2 and 3 November, nineteen more, the last
  thirteen through `/fix-issue` (The last merges, above); on 4 November,
  eight more. The cloud credit ended on 4 November. [#466] and [#462]
  went in the same evening ([#468], [#469]); from 8 November, picks run on
  the API credit through the runner ([#519] first). Since
  ADR-090 a pick
  comes from an export of the issues, and one that names more than about
  five files goes to the Mac.
- **4 December, done:** Render's free database was replaced that
  morning, by
  [`render.md`, "Replacing the database"](runbooks/render.md#replacing-the-database),
  starting empty: every organization and account on the old one went
  with it, and each is invited again with `org:invite`. The uptime
  monitor counted the application down for 10 minutes 10 seconds, from
  9:20 am; `/api/health/ready` then said the database was up, the
  migrations counted 95, the number of files, and backup run
  47376791911 passed on the new database. The error tracker's reports
  from the change are read and resolved (Still to do, by hand).
- **3 January 2027:** the free database created on 4 December stops
  answering, as its page says ("Your database will expire on January
  3, 2027"), and Render deletes it about 17 January. December's last
  database (below) replaces it before then. A free Render database
  lasts 30 days, so until a paid one this comes back monthly; Neon and
  Supabase are free candidates for the replacement.
- **Each evening to 9 December:** the scheduled backup is read, and
  where none came that day it is run by hand, `gh workflow run
  backup.yml`. The last by hand was run 47376791911, on 4 December at
  about 9:30 am, the first on the new database; the one before it was
  run 46924391604, on 2 December at 09:19, that day's scheduled run,
  set for 3:07 am, not having come by then.
- **9 December, done:** the API credit's month ended (Where things
  stand, "Small fixes on the API credit"). A week of scheduled runs
  was read, with a comment on [#723]: none was dropped from 3 to 8
  December, and every run started 2 to 14 hours late, a whole day's
  runs by nearly the same, so moving the minutes ended the dropped
  runs and not the lateness. Two backups were 29 hours 5 minutes
  apart, past ADR-053's 24 hours, which
  [the restore runbook](runbooks/restore.md#what-runs-by-itself) now
  says. Kept as it is for December; a scheduler outside GitHub waits
  for the first real customer's data (ADR-099, Deferred). The
  scheduled CI on `main` failed on 7 and 8 December, in its server
  job, read on 9 December: run 48165475102 passed every test and failed
  `npm audit signatures` on a registry answer that was not JSON
  ([#866], fixed by [#867]); run 47940472741 was [#560]'s WebKit test.
  On 9 December run 48437779340 failed one browser test, which passed
  when its job ran again ([#870]).
- **14 December, done:** Dependabot's pull request for Playwright
  1.65.2 was closed, not merged ([#896], [#521]), and its branch
  deleted on 17 December. The lock files' indirect packages were
  refreshed again that evening, as [#911]: 136 moved, none back, the
  audit clean
  ([conventions.md, Dependencies](conventions.md#dependencies)).
- **15 December, done:** the first restore by hand on a Mac passed at
  9:31 am, about a minute from the download to the last count, the
  backups' key then one pair in the file, both secrets and the password
  manager ([#913], Where things stand); and branch 4 was planned, its
  last planned day 18 December.
- **17 December:** Playwright 1.66.0 is seven days old, with a Linux
  Firefox build other than the one that crashes, so [#521]'s trigger
  fires: it is tried in a pull request of its own, after ADR-100's
  branch. Done on 19 December, as pull request [#927] (Where things
  stand).
- **19 December:** [#553] is decided, and with it which of the plan's
  rows 7 to 10 fit, in the order under Still to do, in code. The
  rename starts only if its second deploy can land by 23 December;
  otherwise it is left out, its reason in the handover guide. A branch
  not merged by noon on 23 December waits for after the freeze. The
  same day the demo's loan `DEMO-L2` reads late on Panivo Demo's Home,
  as ADR-100's wider set planned: the panel of what is late is read
  once. Read that morning: "1 lent record late back", the Lent tile
  saying 1 late, and every tile as
  [the demo's runbook](runbooks/demo.md) gives it. Decided that day
  (D19-1a, D19-2b): none of rows 6 to 10 in December, the count sheet
  after [#920], and route-level code splitting after the handover
  (Where things stand).
- **21 December:** the weekly Performance run, the first on `main`
  after [#918]. If the lookup by a record's number reads within its
  budget, [#884] is closed by hand. If Stock by code sorted by expiry
  reads over its budget again, as on 14 December, an issue is filed
  for it. From this day, a week after [#911], the lock files' indirect
  packages are due again, a pull request of its own between branches.
  Put off that day (RF1b) to after the handover, with NestJS 12.7: the
  count sheet needs the days, and no alert was open on 20 December.
  Dependabot's alerts and `npm audit` in the three folders are read
  once more just before the release candidate's tag, and an alert
  then moves that package alone.
- **22 December:** the lent records' list ([#920]) is back well
  inside its budget at large, before the release's first tag: its
  branch, built on 20 and 21 December as pull request [#942], is
  merged by this day. The weekly Performance run seeds the small
  volume and cannot raise it. The count sheet's review step is reached
  by this evening, and its merge by noon on 23 December, or it waits
  for after the handover. Done: its reviews ran that evening and
  night, and pull request [#956] opened early on the 23rd, every
  check passing on its first push.
- **About 23 December:** the release at the freeze. Its number is
  still to choose (CS17, asked on 15 December): a, recommended, 0.8.0,
  many features and no real customer's data yet; b, 1.0.0, which the
  guide's "How far it scales" would have to back. A release runbook is
  written while it is cut, each step done once, so the company
  receives a list that has worked (CS18a): one numbered list that
  links each step to its home and copies nothing. Its steps are in
  four places today: the README's "Before a release tag",
  [engineering.md, "At each release"](engineering.md#process), the
  fluent reading of the two languages (MC-1405) and
  [`server/perf/README.md`](../server/perf/README.md), where a tag
  `v*-rc.*` runs the full Performance pass. So the release candidate's
  tag comes first, then the release's, annotated, with a GitHub
  Release made from its notes in `docs/releases/`. The runbook also
  says the way back,
  [Render's rollback](runbooks/render.md#a-rollback), of the code
  alone, since a migration stays safe for the release before
  (ADR-081); a patch release for a fix, and which steps it keeps; the
  version's rule, minor for features, patch for fixes, 1.0 once a
  first customer's data is on it; and who does each step, the
  maintainer now and the company's named person after.
- **24 December:** the freeze. After it only the docs, the handover
  guide and the database change. In its week and before the release's
  tag, the full `/triage` over every open issue (DT1a, 17 December),
  which is also the triage after [#918]'s merge. A pull request of
  Dependabot's waits for after the freeze, a security fix excepted:
  from 28 December it may offer Playwright 1.66.1.
- **The last days of December:** a new free database, so the
  application runs a month after the maintainer has left; the handover
  guide; and the company's own copy of the repository, a fork at a
  tagged release, in an account the company can sign in to. Decided on
  8 December: the database is moved by a restore, about 28 December,
  as [the restore runbook's "The host is gone"](runbooks/restore.md#the-host-is-gone)
  has it: the API stopped, a backup by hand, the restore, row counts
  compared, `DATABASE_URL` and `BACKUP_DATABASE_URL` changed, a
  sign-in read, timed from the stop to the sign-in. The old database
  is kept to 3 January as the way back, and the backup key is handed
  to a named person, who decrypts one backup with their own copy. The
  new database is made on Postgres 18, the major nine places name: the
  compose file, five service images in four workflows, two installs
  and the floor in `scripts/lib-backup.sh`. A newer major there makes
  the nightly `pg_dump` 18 refuse it, and moving the major is a pull
  request of its own that changes all nine at once (found on 15
  December). As the move's last step `REGISTRATION` goes back to
  `invitation` (The handover, "The staff's way in"). The rest of the
  week is under The handover.

## Still to do, by hand

- **After [#956]'s merge,** to do: `main`'s CI and Deploy read to the
  live site's check; on the live site, Numbering shows Count sheets
  with CNT-000001 next, which shows migration 0123 filled it in; the
  demo loader run once more there, which adds the demo's submitted
  count sheet ([the demo's runbook](runbooks/demo.md)); several
  images added to one item at once all land there (MC-R135, after
  [#951]); manual checks MC-4818 to MC-4823 walked;
  `npm run migrate:all` on the Mac; the kept volume database
  `foundation_perf_large_kept` dropped; the branch pruned and its
  folder kept whole in the ignored `tmp/from-956/`, for the next
  brief's time guesses; the issues for what the reviews left, filed
  from the planning chat; and Project knowledge re-synced. The
  planning skill did not change, so nothing is uploaded.
- **After [#942]'s merge,** to do: `main`'s CI and Deploy read; the
  branch pruned and its folder kept whole in the ignored
  `tmp/from-920/`, for the next brief's time guesses; [#937] seen
  closed, then [#935] and [#936] merged one at a time, each Deploy
  read before the next, with a sign-in on the live site after the
  client's; the lock files' indirect refresh, due since 21 December, a
  pull request of its own after them; and Project knowledge re-synced.
  The planning skill did not change, so nothing is uploaded.
- **After Dependabot's merges of 20 December,** done that day:
  `npm ci` in `server/`, `client/` and `scripts/fix-issue/` on the
  Mac; the live site and its API read on d4f1035; a sign-in there,
  since argon2 checks the password; and a tile moved in Customise Home
  by mouse and by keyboard, for `@dnd-kit`. Still to do: the fix
  runner's `--probe` on the Agent SDK 0.3.346, before [#917]'s runs.
- **After [#927]'s merge,** done on 19 and 20 December: the merge, as
  a merge commit (07e3c03d); `main`'s Deploy (50574480231) read green;
  `main`'s first scheduled run of every browser on Playwright 1.66.0
  (50643003791) read green; and the prune and the clean-up. Still to
  do: Project knowledge re-synced. Nothing is owed in the fix runner's
  folder: a run does `npm ci` itself, and the browsers are in the
  user's own cache, which both folders share.
- **After [#924]'s merge,** done on 17 December: its checks read
  green, about a minute for Markdown alone; the merge, as a merge
  commit (17758157); the prune and the clean-up; the planning skill
  packed from `main` and uploaded, as a plugin replaced with Edit on
  its page; Project knowledge re-synced. Still to do: the skill's nine
  prompts walked before the freeze.
- **After [#923]'s merge,** done on 17 December: its checks read
  green, about a minute for a branch of docs alone; the merge, as a
  merge commit (7cd149ae); the prune and the clean-up, which kept
  `tmp/after-918/`; and the three label checks of
  [engineering.md, Issues and labels](engineering.md#issues-and-labels),
  which printed nothing, so every open issue has its labels before
  the freeze week's triage. Still to do: Project knowledge re-synced.
  For that triage: `seed:demo`'s guard reads `NODE_ENV` where it runs,
  not the database it writes to, so from a laptop pointed at the live
  database it would not refuse.
- **After [#918]'s merge,** done on 17 December: the merge, as a merge
  commit (4288f177), at 4:37 pm; its Deploy (50188183403);
  `npm run migrate:all` on the Mac, for migrations 0117 to 0122; the
  prune and the clean-up, the branch's folder kept whole in the
  ignored `tmp/after-918/`, with its brief, its three reviews, its
  timings and its `summaries.md`, for [#920] and for the count sheet's
  time guesses; the branch Dependabot's [#896] left, deleted; and
  [#921] and [#922] filed, the open issues searched first. The
  planning skill uploaded is `main`'s at 951f866d, which [#918] did
  not change, so nothing is uploaded until its lessons merge. Still to
  do: MC-4701 to MC-4732 walked once in full, in English and in 中文,
  of which the maintainer's look of 16 December walked a part; a
  French reader for its French; Project knowledge re-synced; and the
  full `/triage`, in the freeze week (Dates). Not filed, on purpose:
  an audit row written after its save, which ADR-018 accepts until
  tamper-evidence has to be a guarantee.
- **After [#883]'s merge,** done on 11 December: its checks read
  green after the rail's two commits, the plan check on the last push
  among them; the merge, as a merge commit (51d08372), its branch
  deleted with it; `main`'s CI (48863820035) and Deploy (48868294297)
  read green; `npm run migrate:all` on the Mac; the branch's folder
  kept whole in the ignored `tmp/from-adr-099/` for branch 4, which
  shares its ADR and canvas row; migration 0106's lock timed, 0.94 s
  on 2,122,123 movements, with no volume database still before it
  (ADR-099's amendment for [#882]); the five volume databases no
  manifest names dropped; 7 December's large volume dropped and
  `foundation_perf_large_099` renamed to `foundation_perf_large`, its
  manifest with it; and the prune and the clean-up, which found
  nothing to remove. Still to do: MC-4601 to MC-4671 walked in full in
  中文, accepted "for now" on 11 December; the late notices' job read
  with no "Run failed" and no "Could not tell organization" in
  Render's logs and in the error tracker; an old tab told once
  (MC-3424), the API revision now 9; Project knowledge re-synced.
  Done on 12 December: `/triage` (Where things stand), which reopened
  [#643] for the two Linux WebKit specs that stalled at the app's logo
  in the full verify and passed on its retry. Then the prompt audit's
  pull request (Where things stand), and after it the fix runs,
  [#730], [#870], [#887], then [#893].
- **After [#885]'s merge,** done on 12 December: its checks read
  green on its last push, the plan check among them, and every
  browser's run by hand (48941084746); the merge, as a merge commit
  (be99fb0), with no migration to run and the API revision unchanged;
  the branch's folder kept in the ignored `tmp/from-882/`; the prune
  and the clean-up; and `main`'s CI (49046607816) and its Deploy
  (49050717093), both read green that evening. Still to do: Project
  knowledge re-synced.
- **After [#888]'s merge,** done on 12 December: MC-1305 walked before
  it; the merge, as a merge commit (5da7e3d3), its branch deleted with
  it; and its Docs run (49048350013) read green, a docs-only push
  starting no CI and no Deploy. Still to do: Project knowledge
  re-synced.
- **After the database's change of 4 December:** the error tracker's
  reports from that morning are read and resolved. Two groups came: at
  about 9:18 am, the old database's connections ended and its host no
  longer found, as expected, and the API stopped with them ([#807],
  fixed by [#809]); and at about 9:30 am, as the health check came
  back, seven hourly jobs' queries failing once, relation
  "code_fact_fills" does not exist, the API having started on the new
  database before the deploy's migrations: expected at a change, and
  now a step of the runbook. Still to do: the
  maintainer's own organization invited again, the other
  organizations' people when they ask, and the test uploads emptied
  from the files bucket, the backups' bucket left alone.
- **After [#863]'s merge,** done on 8 and 9 December: its 16 pairs
  of pictures each in its cell and its checks read; the merge, as a
  merge commit (88597ce5); `main`'s CI (48243045060) and Deploy
  (48246220925) read green, Deploy's head 88597ce5; the prune and the
  clean-up, the branch's `summaries.md`, `review.md`, `brief.md` and
  walkthroughs kept in the ignored `tmp/from-090-phone/`; the planning
  skill packed from `main` and uploaded, its prompts walked in
  ADR-099's planning as each is reached; Project knowledge re-synced;
  a backup by hand (48247689141) and the restore drill by hand
  (48247870308), the first restore of the database of 4 December,
  both passed; and `/triage` (Where things stand). Still to do:
  MC-1426 walked in 中文 on the Mac.
- **After [#858]'s merge,** done on 8 December: its 11 pairs of
  pictures each in its cell and its checks read; the merge, as a merge
  commit (9e4dff93); `main`'s CI (48131060110) and Deploy
  (48134965907) read green, the live site naming 9e4dff93 at API
  revision 8; the prune and the clean-up, the branch's `summaries.md`,
  `review.md`, `brief.md` and `words.md` kept in the ignored
  `tmp/from-837/` for the next brief's time guesses; Project knowledge
  re-synced; and `/triage`, applied on `main` at 9e4dff93 before
  branch 2b's check was written: [#851] to [#856] marked
  `when-touched`, six areas added and one comment on [#857]. Still to
  do: MC-1426 walked in 中文 on the Mac.
- **After [#848]'s merge,** done on 7 December: CI's run of every
  browser by hand (47960708577) and the pull request's checks read;
  its 26 pictures each in its cell; the merge, as a merge commit;
  `main`'s CI and Deploy read green, the live site naming 9254bde at
  API revision 8; `npm run migrate:all` on the Mac; the prune and the
  clean-up, what branch 2b's brief reads kept in the ignored
  `tmp/from-818/`; Dependabot's [#840], [#841] and [#842] closed; the
  planning skill packed from `main` and uploaded, and again after
  [#850], with prompt 5 of its `evals.md` walked; Project knowledge
  re-synced; and `/triage` (Where things stand), its three lines
  settled: the `it.each` gap a comment on [#847], a second review after
  the fixes a step of every branch from 2b on, and [#197] kept `later`
  with a new trigger. Still to do, none of them recorded as done:
  MC-4501 to MC-4513 walked by hand in every browser; `main`'s CI and Deploy read for 22b8ba2a, [#850] having
  moved 59 of the server's packages; Project knowledge re-synced after
  [#850]; MC-3424, a tab across a deploy, which waits for the live
  site's `org:invite`; and the other prompts of `evals.md`, all nine
  walked once before the freeze.
- **After [#817]'s merge,** done on 6 December: the pull request's
  checks read; the merge, as a merge commit; `main`'s CI and Deploy
  read green, the deploy running migrations 0095 to 0099 and raising
  the API revision to 8; the prune and the clean-up, what the next
  brief reads kept in the ignored `tmp/from-adr-098/`; the dev
  database's two indexes checked level by hand, its 0099 having run
  before the file changed, so `npm run migrate:all` warns on that Mac,
  harmlessly; the planning skill packed from `main` and uploaded; that
  day's backup read, passed; `/triage` (Where things stand); and the
  low minimatch advisory in `server/`, taken at once as [#835]. Still
  to do: Dependabot alert 23 seen closed; Project knowledge re-synced;
  on the live site, which holds no organization since 4 December,
  `org:invite`, then a return to a supplier walked by MC-4401 to
  MC-4419; and the planning skill's `evals.md` walked, since it was
  uploaded again. The fresh large volume seed owed here was run on 7
  December, 167.6 minutes, before the timed step of [#818]'s branch.
- **After [#801]'s merge,** done on 3 December: the pull request's
  checks and the run of every browser read; the merge, as a merge
  commit; `main`'s CI and Deploy read green; `npm run migrate:all` on
  the Mac, for migrations 0089 to 0094; the comment on [#751];
  `/triage` (Where things stand), with the orders rules file's 35
  findings filed as [#784]; the prune and the clean-up, what ADR-098's
  brief reads kept in the ignored `tmp/from-adr-097/`; and Project
  knowledge re-synced from `main` at 7ff630cd. Still to do: on the live
  site, a sale shipped from a whole site and its pick list opened; the
  weekly Performance run on `main`, cancelled on 30 November, run again
  and read, to see that it judges (the review's 57); MC-615 to MC-623
  and the new guides, written from the code, walked in a browser; and
  `foundation_perf_small` dropped, the small volume's manifest now
  naming `foundation_perf_s97`.
- **After [#767]'s merge, as it stands on 2 December:** done on 1
  December: the merge, as a merge commit; `main`'s Deploy; the by-hand
  checks 2 and 3 on the live site, the start line in Render's log and a
  leaked password refused; and `/triage` (Where things stand). On 2
  December the planning skill's uploaded copy was compared with
  `main`'s, the two matching, and the maintainer's password on the live
  site was changed, a screenshot of 1 December having shown the old
  one; both test passwords were refused there that day, so the lookup
  had not failed open. For the next `/triage`: the two leftovers in
  [#775]'s comment of 2 December. Still to do: check 4, the error tracker read for "the password
  leak lookup", none expected; the planning skill's evals; Project
  knowledge re-synced, last synced before [#768]; the secret scanner's
  matches 42533594, 42533593 and 42533595 set to ignored on its
  dashboard, since its Skip covers one scan; the dry-run list of
  `scripts/clean-local.sh` read before `--yes`, the ignored
  `tmp/from-096` holding ADR-096's folder; MC-R111 on the live site;
  and at the next `org:invite` run, "encrypted, server checked" printed
  before it asks.
- **After [#767]'s merge, as written before it,** the bullet above
  saying what is done since: the merge, as a merge
  commit; `main`'s Deploy read green, `/api/health` still saying
  `apiRevision: 7`; then the four checks under "By hand, after the
  deploy" in [ADR-096's as-built](adr/0096-a-new-password.md), the
  start line in Render's log and `ilovecoffee12345` refused as leaked
  on the live site among them; the prune and the clean-up; the
  planning skill packed from `main` and uploaded, the lessons of 28 to
  30 November having changed it, and its evals; Project knowledge
  re-synced; and `/triage`, with these lines for it: a refresh of the
  two lock files' indirect packages on a schedule; a section for
  outside services in `/production-readiness`, which has none and does
  not read the services runbook; an ignore rule for the secret
  scanner's matches on the setting `PASSWORD_LEAK_CHECK`, which come
  back with each edit of those lines, and why it matched
  `server/test/auth.e2e-spec.ts`, in a folder `.gitguardian.yaml`
  already ignores; [#723]'s scheduled runs now
  starting 13 to 15 hours after their cron times, both crons at the
  hour or the half hour; npm's warning that fsevents' install script
  is "not yet covered by allowScripts", in both folders; and the
  services runbook's "Checked on" date, older than its newest rows.
- **After the fix runner's merges of 30 November and 1 December:**
  MC-R111 was seen passing on the Mac on 30 November, SO-000017's
  packing slip in English and 简体中文. Read on 1 December at midday,
  by each run's own start time ([#723]): the two scheduled Backup runs
  of 30 November, both passed; that day's backup and the month's
  scheduled Restore drill, the first on `main` with the certificate
  check, had not started. Still to do: those two read once they have
  run; MC-R111 on the live site; the failed run's report of [#766]
  read before a second attempt at [#750]; and at the next `org:invite`
  run, "encrypted, server checked" printed before it asks.
- **After [#726]'s merge,** done on 29 and 30 November: the merge, as
  a merge commit (0b728f7d); the branch's working folder moved to the
  ignored `tmp/from-095/`; the prune and the clean-up, with nothing
  left to remove on 30 November; `main`'s Deploy read green at
  4cb1eaae, `/api/health` saying `apiRevision: 7`; and the planning
  skill's uploaded copy compared with `main`'s, the two matching. Still
  to do: Render's log saying `Kept facts: N organizations filled`
  within a minute of a start, N the number of organizations; no report
  of the kept facts in the error tracker; one invoice's PDF opened,
  pdfmake having moved to 0.3.15; the comments posted, on [#277],
  [#352], [#505], [#553], [#593], [#611], [#640], [#701], [#720] and
  [#724]; the planning skill's evals, of which ADR-096's planning
  walked prompts 1, 2, 3, 6 and 8 on 30 November; and Project
  knowledge re-synced. `/triage`, over the merges of 29 and 30
  November, ran on 30 November (Where things stand).
- **After [#721]'s merge,** done on 27 November: the merge, as a
  merge commit; `main`'s CI and its Deploy read, the first on the
  built client, `/api/health` still saying `apiRevision: 7` (Where
  things stand); `main` pulled; the prune and the clean-up; the
  planning skill packed from `main` and uploaded; and `/triage` (Where
  things stand). Still to do, neither recorded as done: the planning
  skill's evals, after that upload, and Project knowledge re-synced.
  From the merge on, a test stopped on the application's
  start screen in any run reopens [#643]. No issue was filed for a
  machine's check after each deploy, though the chat first advised
  one: Deploy's own "Check the live site" already reads the build's
  commit, the database and the files, so MC-3424 at a deploy is its
  open tabs alone, by hand.
- **After [#717]'s merge,** done on 25 November: the read-only check
  on the live database and a fresh backup before it (Where things
  stand); the merge, as a merge commit; the deploy's check,
  `/api/health` saying `apiRevision: 7`; `main` pulled; the branch's
  working folder moved to the ignored `tmp/from-678/`, 467 MB, its
  figures, figures-before.md, figures-costs.md and figures-lots.md
  with the folders out-before and out-after, read by ADR-095 on 27
  November and kept until its build has timed its own "before"; the
  prune and the
  clean-up; the planning skill packed from `main` and uploaded;
  Project knowledge re-synced; and `/triage` (Where things stand).
  Still to do: MC-334, MC-806, MC-807, MC-808, MC-911, MC-1576 and
  MC-2907, new, and MC-329, MC-802, MC-803, MC-805, MC-1556 and
  MC-R77, changed, walked by hand; MC-3424, not walked at this deploy
  either; the planning skill's evals, after its upload of 25 November.
  The session's lessons are `fix-530-built-client`'s second commit.
- **After [#676]'s merge,** done on 23 and 24 November: the merge, as
  a merge commit, before its manual checks were walked; the deploy's
  check, `/api/health` saying `apiRevision: 6`; `/triage` (Where
  things stand); what the next branch reads moved into the ignored
  `tmp/from-094/`, then the prune and the clean-up; Project knowledge
  re-synced; Dependabot's [#681] and [#684]. Still to do: MC-319 to
  MC-333, MC-409, MC-2701, MC-2714 and MC-3328 walked by hand, and
  MC-3424, not walked at the deploy; Start tracking lots… in Firefox
  on the live application, by hand, for [#685]. The session's lessons
  went into `fix-678-after-094`'s docs commit (3799d25a).
- **After [#655]'s merge,** done on 21 November: the merge, as a
  merge commit; the deploy's checks, `/api/health` naming 99891ea2
  with `apiRevision: 5`; the planning skill packed from `main` and
  uploaded, its evals' prompts 1, 2, 3 and 8 walked by ADR-094's
  planning the same day; the fix runner's `--probe`, passed on SDK
  0.3.325, with [#659] filed, the probe asking the model about
  `/fix-issue`, which it cannot see by design; `/triage`, with [#470]
  and [#587] closed as completed, 19 comments, [#650] in the Fix-ups
  milestone, [#656] `when-touched` and [#505]'s 91 and 94 ticked, 186
  open: 24 `fix-now`, 108 `when-touched` and 54 `later`; the prune and
  the clean-up, the panel's merge files and the review moved first,
  now in `tmp/from-094/from-093/`. Still to do: MC-319 to MC-324 and
  MC-409 walked by hand. The weekly Performance run of Monday 23
  November was judged by the triage of 24 November, every budget
  passing at small; it ran before [#676], and [#625], [#626] and
  [#630] can only be judged at large: [#626] and [#630] were, in
  `fix-678-after-094`'s timed pass (ADR-051's amendment for [#717]),
  [#626]'s exports at half their trigger and [#630]'s sort not proven,
  the seed holding no expected day. typescript-eslint 8.73.0 is under
  Dates. #655
  closed neither #470 nor #587, since its issue list came from its
  commits alone: [#653]'s fix also checks the issues an ADR names as
  its direction.
- **After [#644]'s merge** ([#632]), on the live site: MC-1565 to
  MC-1575 walked, and Stock scrolled until its header sticks, then
  narrowed until it scrolls sideways, on an Android phone in WeChat, in
  360 or QQ in 极速模式 on Windows and on an iPhone on iOS 16.4 or
  later; each finding a `fix-now` issue. Done on 18 November: every
  browser by hand, the pictures in the pull request's table, #644's
  burn-in summary read for #516, code scanning with none open, the
  merge as a merge commit, the deploy and its checks, the prune and the
  clean-up, Project knowledge re-synced, and `/triage` (Where things
  stand).
- **After [#635]'s merge,** done on 18 November, ADR-093's step 24:
  the every-browser run and the budgets at small on the branch, passing;
  MC-310, MC-316 and MC-317 by hand; the eight pictures in the pull
  request; code scanning, none open; the merge, as a merge commit; the
  deploy's checks, `/api/health` saying `apiRevision: 5` and the new
  Inventory on the live site (MC-3424); the planning skill packed from
  `main` and uploaded; `/triage` (Where things stand); the prune and the
  clean-up, which removed `tmp/adr-093/` before its board copies and
  ADR-091's panel reports were moved, so Movements reads those findings
  from the issues that hold them; Project knowledge re-synced. Still to
  do: the first weekly Performance run to time #635's reads on `main`,
  Monday 23 November, its result read here. Next: [#644]'s merge, then
  Movements' branch; for the fix runner, [#607] and
  [#608], `fix-now` from Inventory's reviews.
- **After [#595]'s merge,** done on 15 November: the merge, as a merge
  commit, from the terminal; Dependabot alerts 11 and 12 seen fixed; the
  deploy; [#596], the account test that read the page while Your access
  loaded, fixed in the test by [#597] (ffe298d9), the page's own fix
  held by [#598], `when-touched`; and `/triage`, 8 comments ([#282],
  [#306], [#487], [#505], [#507], [#551], [#590], [#594]) and [#589]
  into the Fix-ups milestone, [#590]'s handing [#534]'s first half and
  [#570] to ADR-093 with it. Still to do: the deploy's checks, `/api/health`, migration 0081 applied, the items' language
  chosen on the live organization and an invoice issued; the planning
  skill packed from `main` and uploaded, since [#571] changed it, and
  its evals walked; the prune and the clean-up; Project knowledge
  re-synced; and `/triage` over `products`, `invoices`, `documents`,
  `organizations`, `i18n`, `help`, `ui` and `docs`.
- **After [#577]'s merge,** done on 14 November: the merge, as a merge
  commit; round 1's 32 issues closed, each with its comment; the fix
  runner's `--probe`, passed; the prune and the clean-up; Project
  knowledge re-synced; and `/triage` over `i18n`, `help`, `files` and
  `ui`, its choices applied the same day: 11 comments and 6 label
  changes, [#446] made `fix-now` for `fix-531-base-name`, [#573],
  [#575] and [#576] made `later`, each with its `Needs:` line, [#574]
  put in the Fix-ups milestone and [#587] given its `Trigger:` line; no
  close and no new issue. Still to do: one invitation in 中文 and one in
  French to Gmail and to a QQ or 163.com address, each in the inbox with
  today's words (the review's finding 38).
- **After [#568]'s merge,** done on 11 and 12 November: the merge, as a
  merge commit; the prune and the clean-up, `tmp/flows-and-states/` with
  it; Project knowledge re-synced; the planning skill packed from `main`
  and uploaded, its prompt 8 walked by `fix-ups-i18n`'s planning and 9
  at that session's close;
  `/triage` over every open issue, 16 comments, and [#569] and [#570]
  filed; and the reading pass over the clones of 20 lines or more, 10
  extracts into 9 homes and 49 kept, in a comment on [#282].
- **After [#558]'s and [#559]'s merges,** done on 11 November: the
  merges; the prune and the clean-up; Project knowledge re-synced;
  MC-R103 on the live site; and `/triage` over every open issue, its
  choices applied the same day: comments on [#306], [#308] and [#521],
  and [#560] filed, a WebKit flake on `main`'s CI, its report kept in
  the ignored `tmp/flake-43062369884/`. The first weekly Performance
  run on `main` after them, run 199 on 16 November, held all 41
  budgets, the PDF's median 966 ms of its 1,200 (ADR-051's Watch).
- **After [#556]'s merge,** done on 10 November: the merge, as a merge
  commit; the prune and the clean-up; Project knowledge re-synced; and
  `/triage` over every open issue, its choices applied the same day: a
  kind label on each of the 142 that had none, so every open issue has
  one, one kind each for [#162], [#170] and [#310], [#551]'s list brought
  up to date, and comments on [#226] and [#547]. On 11 November, on the
  live site, an order whose item lacks a required name: its Print showed
  the page in the app's language, with the way to the item.
- **After [#554]'s merge,** done on 10 November: the merge, as a merge
  commit; the prune and the clean-up; `../waf-fix` back on `main`, with
  `npm ci` in its `server/` and `client/`; and Project knowledge
  re-synced. Still to do: the runner's next pick proves `../waf-fix`'s
  own databases in use.
- **After [#532]'s merge,** done on 10 November: `stash@{0}`, from
  `fix-ups-ci`, dropped, its one change already on `main`;
  `npm run migrate:all`, `apiRevision: 4` on `/api/health`,
  `tmp/adr-092/from-adr-091/` moved into `tmp/adr-093/` and
  `dl-items.md` into `tmp/flows-and-states/`, the prune and the
  clean-up, the issues posted ([#533] to [#551]), `/auto-mode-setup`
  kept in the maintainer's own settings, Project knowledge re-synced,
  the variation's PDF on the live site; `foundation_perf_large` seeded
  again and timed, all 38 budgets passing, the search at 141 ms on
  [#547] and the category filter 28 to 38 ms; a budgets run on GitHub
  after Items, passing; and `/triage` over every open issue, for this
  merge and [#523]'s: [#128] closed as a duplicate of [#526], 18
  comments, and [#526], [#529], [#531], [#539] and [#547] in the
  Fix-ups milestone.
- **After [#523]'s merge:** `scripts/prune-branches.sh --yes`;
  `scripts/clean-local.sh`, then `--yes`; `tmp/sdk-fix/logs/` moved into
  `tmp/fix-runs/logs/`, and `tmp/sdk-fix/` removed; the planning skill
  packed from `main` and uploaded; `/triage` on docs and ops, [#521] and
  [#522] among them, done in the run over every open issue after [#532];
  after the deploy, one invoice's PDF opened, since pdfmake 0.3.14
  changed a line of the renderer; at the first paid fix, the hook that
  refuses a merge or force-push seen at work, and at the first resume
  its cost checked against the Console. The 30-minute look at [#521] was
  done on 10 November, its figures in its comment and in ADR-071's
  as-built.
- **After [#518]'s merge,** done on 8 November: Claude Code restarted;
  the planning skill packed from `main` and uploaded; and `/triage` over
  all 155 open issues, with no closes and comments on [#446] and [#467].
  Still to do: `evals.md`'s prompt 6, walked when picking the runner's
  fixes; 7 was checked on Items' brief on 9 November. On any new
  machine: `"model": "opus"` in settings.local.json in `.claude/`, that
  file listed in the clone's own exclude file (`.git/info/exclude`), so
  the loop runs on Opus.
- **After Customise Home's merge** ([#515]), still to do: a tab left
  open across the deploy keeps working, and a reload shows Customise
  Home; a drag on an older iPhone, iOS 16.4 to 16.7, with no Popover API;
  Android WeChat in 中文, by touch; and a phone held sideways in
  Customise Home, Reset and Done reachable. Done on 7 November: the
  deploy's checks, `npm run migrate:all` on the Mac for migrations 0078
  and 0079, the clean-up, the planning skill packed from `main` and
  uploaded, and `/triage` over all 154 open issues, its choices applied
  the same day.
- **The small volume database's manifest,** ignored, was overwritten on
  7 November: seed it again, or rebuild the manifest, before the next
  small timed run on the Mac.
- **After [#477]'s merge,** still to do: Home on a phone held sideways,
  about 844 × 390, the main action, what is late and the first tiles
  reachable; Home in WeChat or 360 in 中文, two columns of tiles and the
  top bar's words; and ADR-091's test with whoever can be found, fifteen
  minutes on the live site. Done on 6 November: the deploy's checks, an
  old tab offering the reload, the planning skill packed from `main` and
  uploaded, and the panel's reports moved before
  `scripts/clean-local.sh --yes`.
- **After [#361]'s merge,** in this order:
  - MC-3424's third tab, where one was left on Home across the deploy:
    it shows one banner, and one Reload brings Home back;
  - MC-4201 on the live site with a test item, set up again on the
    database of 5 November: one notice in the bell within the hour while
    the service is awake; then remove the point.
- **The planning skill's `evals.md`:** prompt 6 when picking the
  runner's fixes; 7 checked on Items' brief on 9 November; 4 still waits
  for a patch that is refused.
- **[#245] in Safari and Edge, once deployed:** the page asked to translate
  into Chinese stays as written, a typed field included; WebKit and
  Firefox have known gaps with fields. What changes is filed.
- **Owed since 31 October:** the web service's memory on Render's
  Metrics, a day with the tracker on; the review measured about 326 MiB at rest, of the
  free plan's 512 MB.
- **MC-4001 across two networks,** owed from [#325]'s deploy: on 29
  October an office network without IPv6 reached Cloudflare as one
  address both times, so it could not show two counters. MC-4002 and
  MC-4003 passed, and `RATE_LIMIT_MAX` is 100
  ([`render.md`, "Rate limits and the client's address"](runbooks/render.md#rate-limits-and-the-clients-address-adr-011-amended-316)).
- **Confirm `RATE_LIMIT_AUTH_MAX` is gone** from the API's Environment
  page on Render. `render.md` records it deleted on 29 October; one left
  behind does nothing, since the settings check drops names it does not
  declare (ADR-011's as-built).
- **Lighthouse on the live site, and the site reached from China,**
  before the first paying customer (`/production-readiness`'s H5 and H6,
  #317's review).
- **`foundation_perf_large` kept migrated** for [#226]: `npm run
  migrate:all` does not reach it, so after each new migration run `npm run
  migrate` against it, as [`server/perf/README.md`](../server/perf/README.md)
  makes it.
- **The maintainer's general preferences** into claude.ai's Settings:
  what holds in any project, since this repository's routine is the planning
  skill's (ADR-088).
- **Project knowledge** slimmed to `docs/`, `README.md`, `CLAUDE.md` and
  `.claude/`, and re-synced after each docs PR.
- **A healthchecks.io check** as `BACKUP_HEALTHCHECK_URL`
  ([`services.md`](runbooks/services.md)).
- **The backup key's two copies** confirmed.
- **Backups to R2** (`BACKUP_DESTINATION=s3`) confirmed live: recorded as
  live since 7 October, so check the Backup runs before redoing anything.

## Still to do, in code

**December's plan** (decided on 1 December 2026, confirmed on 2
December) is the order until the maintainer leaves. A branch takes one
to three days; the days are a guess, corrected as branches finish.

| # | Branch | Issues | Days |
| --- | --- | --- | --- |
| 1 | Expired lots with the pick list, ADR-097: built, [#801] (Where things stand) | [#333], [#670], [#156] | 2 and 3 December |
| 2 | Return to a supplier, ADR-098, with [#671]: merged, [#817] (Where things stand) | [#262], [#693] | 4 to 6 December |
| 2a | New order's Customer or Supplier field, ADR-026 amended: merged, [#848] (Where things stand); then the lock files' refresh ([#850]) and the Chinese word for a Location ([#837]), merged, [#858] | [#818], [#822] | 6 and 7 December |
| 2b | The shared pieces a phone meets, ADR-090 amended: merged, [#863] (Where things stand): a message's rule, a save's word, a dialog on a phone, rows on touch held by a touch check, and four-place quantities | [#543], [#564], [#170], [#160] | 8 December |
| 3 | Goods with another party, ADR-099: lent, at a show, out for repair, and goods borrowed: merged, [#883] (Where things stand); then Take from's places in one read ([#882]): merged, [#885] | [#882] | 9 to 12 December |
| 4 | Consignment out, ADR-099's second branch: goods at a retail store, the organization's own until sold: merged, [#918] (Where things stand); then the lent records' list at large ([#920]): built, [#942]; and the upload fault ([#917]) | [#872], [#881] | 15 to 17 December |
| 5 | The count sheet, [ADR-101](adr/0101-the-count-sheet.md): a place's stock listed, counted blind line by line, reviewed and submitted once, every difference written in one go. Planned on 20 and 21 December and built by the 23rd, the six parts that could drop among it: [#956] (Where things stand) | none filed | 21 to 23 December |
| 6 | Products renamed to items in the code, two pull requests over two deploys. Not in December (19 December): its second deploy cannot land by the 23rd | [#553] | After the handover |
| 7 | The later lint rules. Not in December (19 December) | [#724] | After the handover |
| 8 | The menu, simpler: a few main entries at the top level and the rest one level down, drawn on the canvas first. Not in December (19 December) | [#921], [#513] | After the handover |
| 9 | Earlier passwords refused too: a reset or a change refuses each of the last four, as a setting. Not in December (19 December) | [#906] | After the handover |
| 10 | The restore drill's gaps: the seven checks the monthly drill lacks. Not in December (19 December); the move of about 28 December is a timed restore by hand meanwhile | [#869] | After the handover |

- **Branch 1 took two of its five days,** so branch 2 was planned on
  3 and 4 December and built on 4 to 6, a day ahead. New order's
  Customer or Supplier field ([#818]) takes the days before branch 3,
  about two of them since it gained the two marks.
- **Branch 2a was built on 6 and 7 December,** two days early, so
  branch 2b, decided on 6 December, takes the days left before branch
  3. The dialog, the toast and the theme are shared pieces no feature
  branch touches: [#821], which listed what a phone meets in them, was
  closed since each point had an issue, and none of those issues had a
  branch. It was planned, built and merged on 8 December, the day
  [#837] merged, two days ahead, so branch 3 starts on 9 December; by
  the plan's own rule the count sheet is still the first branch to
  fall off.
- **3 and 4 are one ADR and one canvas row,** stock at another party's
  place, built as two branches in a row, on the partner-owned sites
  the application has for contract manufacturers (ADR-030).
- **Three guard rails:** the freeze from 24 December; [#553] decided
  on 19 December (Dates); and a rider marked "may drop" in a branch's
  playback left whole when the branch has not reached its review step
  by its last planned day. The freeze is for the copy handed over; it
  does not end the project.
- **Rows 6 to 10 are chosen on 19 December,** safety first (R1a, 14
  December): the drill's gaps ([#869]), its two parts first, the
  restored rows against a manifest written at the backup and the
  application started on the restored database; then earlier
  passwords ([#906]); then the menu ([#921]); then [#724]; and [#553]
  last, since it needs two deploys by 23 December. Each is a branch of
  its own. A demo organization filled by a script was taken ahead of
  them on 17 December (ADR-100). Decided on 19 December (D19-1a): none
  is built in December, the days before noon on 23 December going to
  [#920] and the count sheet; they keep this order in After the
  handover.
- **18 to 22 December, in this order,** each in a chat of its own:
  ADR-100's demo loader, built from the evening of the 17th ([#925]);
  the demo's wider set, a branch of its own, asked for on the 18th
  ([#926]); Playwright 1.66.0 ([#521]), a pull request of its own,
  after it, built on 19 December ([#927]); [#920]'s small branch, by
  22 December, built on 20 and 21 December ([#942]); the count sheet's
  playback, in a chat of its own while that branch builds; and, on the
  API credit beside them, [#917]'s two fix runs, then [#933]'s, then
  [#938]'s if it fits before the freeze. Route-level code splitting,
  chosen on 18 December as a branch of its own, left December on the
  19th (D19-2b): After the handover, below. By the plan's own rule the
  count sheet is the first to fall off if the days run short.
- **Left out of December:** the data import ([#552]), consignment in,
  reports, barcodes and labels ([#441]), [#310]'s dialogs, Orders
  rebuilt to the design language, the audit log ([#133], [#168]) and
  TypeScript 7 ([#336]); their order is After the handover, below.
- **Reports:** there is no Reports page. Every main list downloads as
  CSV, the papers print as PDF and an organization exports whole; a
  report over a period, sell-through by store among them, waits for its
  trigger ([Open decisions, "Reports"](adr/open-decisions.md#reports)),
  after the handover.

### December's later branches, what each playback starts from

A choice not answered yet is written as one, with its options; each
feature's own playback asks it again.

- **[#917], the upload fault,** two fix runs on the API credit, the
  gallery first, then the server, the first merged before the second
  starts.
- **Branch 5, the count sheet,** is built ([#956]) as decided in
  [ADR-101](adr/0101-the-count-sheet.md), which holds its requirements
  as confirmed, what may drop and what is deferred.
  [Open decisions, "Counting a shelf"](adr/open-decisions.md#counting-a-shelf)
  is decided there. What was asked on 16 December is answered: one
  kind of sheet, a period's opening and closing being figures read
  from the movements (K1a); the very first stock stays Receive's
  Opening stock, a big load waiting for the import ([#552]) (K2a);
  stock on a past date waits for Reports (K3a); and no schedule, a
  sheet starting on any day (K4a). A place that stands for whoever
  holds goods is not counted on a sheet (K8a): only the organization's
  own places are, a partner-owned site among them.
- **Row 6, the rename ([#553]):** two pull requests over two deploys,
  as the order before December has it, below.
- **Row 7, the later lint rules ([#724]):** [#724] lists 15 later
  rules in three groups; only its group "For this pull request" is
  this branch's, and L9 belongs to [#553]. Its counts are from `main`
  at 463a15e1, by script, so each is counted again; L12 and L13 were
  never counted, and need the Mac. With three or four days the branch
  keeps to rules that need no fix to application code, and the
  handover guide names the rest. The suppressions file held 158 cases
  on 8 December.
- **Row 8, the menu ([#921]).** A second first-time viewer, on 14
  December, after the one of 30 October whose look led to ADR-090 and
  ADR-091, said three things: the side menu holds too many links on
  one line, the main ones to keep at the top level and the rest at a
  second or third; Home's tiles bigger; and a notification for what is
  very important. The menu has 22 links at one level in three groups,
  9 for the work, 7 records and 6 settings
  (`client/src/layout/navigation.ts`); one Settings page ([#513],
  designed on 11 November) takes it to 17, less than was asked. It is
  a branch of its own, never a feature branch's first commit:
  - drawn on the canvas first, at least two looks; it amends ADR-055
    and ADR-090, and ADR-091 if Home changes; the design language
    gains the menu's rule in the same branch; the test that caps the
    rail counts top-level entries afterwards; and every guide and
    manual check that names a menu path is read again;
  - consignment lives inside Lent and borrowed, so it brings no link
    to move; and Home already has large tiles, a panel of what is late
    and the bell (ADR-091), so what was meant is asked first;
  - what was read on 14 December: a left-side menu suits a wide,
    growing application, its labels left-aligned with the key word
    first (Nielsen Norman Group); three to seven main destinations,
    the rest in the expanded form (Material Design); what is rarely
    used sits one step away, and past two levels of it people get lost
    (progressive disclosure); more choices, slower choosing (Hick's
    law). So two levels in the menu, and a third only as tabs on a
    page, as Returns has;
  - a first sketch, 22 links to 7, its names to settle on the canvas:

    | Top level | One level down |
    | --- | --- |
    | Home | none |
    | Stock | Inventory, Movements, Trace a lot, Stock value |
    | Orders | Orders, Invoices, Returns, Lent and borrowed |
    | Production | none |
    | Catalogue | Items, Partners, Licences, Locations |
    | People | none |
    | Settings | one page: the six setup links and the Audit log |

  - not answered yet: **F2, how deep:** a, recommended, two levels,
    a third only as tabs on a page; b, three levels in the menu. And
    three questions for the viewer: phone or laptop; which of Home's
    tiles looked small; and which three things must never be missed.
- **Row 9, earlier passwords ([#906]):** a reset or a change refuses
  each of the last four passwords, not only the current one ([#904],
  built as [#909]); a setting, 3 earlier by default and 0 for [#904]'s
  rule alone; a table of earlier hashes, one migration, and the care
  an account's deletion takes of them.
- **Row 10, the restore drill's gaps ([#869]):** the seven checks the
  monthly drill lacks: every stored dump, the restored rows against a
  manifest, the monthly copy by its folder, a weekly drill, the
  application started on the restored database, the bucket's rules
  read by a job, and the files by content. Chosen on 15 December to
  ride with it, each in [#869]'s comments of that day: one check that
  the nine places naming Postgres 18 agree; the practice restore as a
  script of the repository, which tries the key before it makes
  anything; and the backups' key made post-quantum, with `age` pinned
  by version and checksum on the runners. If the row does not fit, the
  runbook's part rides with the handover guide.
- **The import ([#552]),** after the handover, with an ADR of its own.
  Asked on 16 December and not answered yet, for its own playback:
  - **X1, the file's headers:** a, recommended, the application's
    template with its header names recognised in three languages, a
    mapping screen waiting for a file that does not fit; b, the
    template in English only; c, a mapping screen from the start.
  - **X3, one wrong row:** a, recommended, nothing loads until the
    file is clean; b, the good rows load.

  It reads `.xlsx` beside CSV, since a CSV saved from a Chinese Excel
  often arrives with broken characters; its check runs in the
  background, with a row limit; and a short list keeps Receive's form.
  [#552]'s own text was not read that day.

### After the handover

In this order (A1a, 17 December) unless a trigger brings one forward.
Each names its issue, or the place that holds it. The list is where
to start, not a promise: whoever picks the work up orders it again by
what the first people who use the application ask for. At the freeze
week's triage its issues go into one milestone, After the handover,
so the order is read on GitHub as well as here.

Before any real customer's data, whatever the order: the list in
[`render.md`, "Before real customers' data"](runbooks/render.md#before-real-customers-data)
and
[Open decisions, "A security review before real customers"](adr/open-decisions.md#a-security-review-before-real-customers).

Then:

1. **Whatever of rows 5 to 10 December left,** in the order of 19
   December: [#869], [#906], the menu ([#921], with [#513]), [#724]
   and [#553]. The count sheet did not fall off: it was built in
   December ([#956]).
2. **The data import** ([#552]), after the rename.
3. **What consignment left:** one report over several records of a
   store ([#915]), Locations' With others rows ([#873]) and what its
   reviews left ([#919]). Consignment in, a supplier's goods held and
   paid for when sold, has no issue yet: one for the freeze week's
   triage.
4. **Reports,** once somebody asks a question twice: held by
   [Open decisions, "Reports"](adr/open-decisions.md#reports), not by
   an issue.
5. **Barcodes and labels** ([#441]), with [#786], [#787] and [#800].
6. **Route-level code splitting:** each page's code loaded when it is
   first opened, so the build no longer warns of a chunk past 700 kB.
   Brought forward by its trigger: a first load reported slow on a
   phone or on the free instance, or the first real customer. Its
   issue is filed at the freeze week's triage, with what its playback
   starts from: the build's chunk report read before and after; one
   lazy page behind the loading bar; the libraries in a chunk of their
   own; and a chunk that fails to load after a deploy offering
   ADR-081's reload, with a test.
7. **The order before December,** below, from [#310]'s dialogs on.

### The order before December

The order as it stood before (27 October 2026, revised 1 November),
kept for what December leaves out, each item a pull request or a set of
them:

1. **`docs-start-here`,** [#291]: merged 28 October.
2. **Triage:** done 28 October (above).
3. **[#260], product names and search** (ADR-056 amended): [#317],
   merged 29 October. Then [#316], the rate limit keyed on the person,
   with `/triage` riding along: [#325], merged 29 October. Then the
   chat-side planning skill ([#318], ADR-088), a docs PR, its source
   kept in this repository (29 October 2026): [#327], merged 29
   October; the skill uploaded on 30 October (above).
4. **ADR-084, an error tracker** ([#287]): [#329], merged 30 October,
   closing [#244], [#266], [#268] and [#269] beside [#287]; live and
   checked the same day.
5. **ADR-085, low stock** ([#288]): [#361], with its riders, as its
   as-built in [ADR-085](adr/0085-low-stock.md) says.
6. **ADR-089** ([#348]): [#403], merged 2 November, as its as-built
   says, and [#417], `/fix-issue`; the multer override went with
   `fix-ups-ci`'s dependency step.
7. **The fix-ups,** the Fix-ups milestone, each batch writing its areas'
   rules files, in this order (revised on 4 November 2026):
   1. CI that can be trusted: [#435], as ADR-008's and ADR-051's
      as-builts say;
   2. the typo lookup: [#449], as ADR-051's as-built says; Home's miss
      ([#276]) moved to 31 January 2027, for ADR-091;
   3. the design language ([#338], ADR-090): [#465], a docs pull
      request, as its as-built says;
   4. Home redesigned ([#335], ADR-091): [#477], merged on 6 November;
      then Customise Home, merged on 7 November ([#515]); then the
      router for `/build-from-brief`, ADR-089's amendment, [#518],
      merged on 8 November; then the runner for small fixes on the API
      credit, in the repository, ADR-089's amendment, [#523];
      then Items ([#476]),
      ADR-092: [#532], merged on 10 November; then [#529], each working
      folder's own databases, ADR-089 amended: [#554], merged on 10
      November; then [#526]'s first half, a small branch on the Mac,
      [ADR-071's amendment](adr/0071-documents-as-pdf-drawn-on-the-server.md):
      a refused document opened from a link answers with a readable page
      in the app's language, the links staying plain; with it, [#551]'s
      item 91 and what the 30-minute look at [#521] asked for: [#556];
      then the
      list search's plans ([#547]),
      [ADR-051's amendment](adr/0051-performance.md), merged on 11
      November as [#558]; then flows and states, a docs pull request,
      [ADR-090's amendment](adr/0090-the-design-language.md), planned on
      11 November on `flows-and-states`, with the README's roadmap
      since v0.7.0 (CSV import moved to [#552]), the code's names for
      Items ([#553]'s first part), the playback in the planning skill and
      [#517], merged on 11 November as [#568];
   5. the translations, built on 12 and 13 November on `fix-ups-i18n`,
      [ADR-054's amendment](adr/0054-languages.md) with its as-built,
      merged on 14 November as [#577]: closes [#148], [#149], [#150],
      [#249], [#501] and [#511], with parts of [#486], [#505], [#512]
      and [#548]. Then [#531], an item's own name in the organization's
      language, planned and built on 14 November on `fix-531-base-name`,
      ADR-054's amendment of that day with its as-built, with [#446] and
      [#571], as [#595];
   6. Inventory and Movements, [ADR-093](adr/0093-inventory-and-movements.md),
      the direction [#587]: designed together on 14 November in a chat of
      their own and two canvas rows, then built as two branches,
      Inventory first, each from `main` after the one before merged:
      Inventory as [#635], merged on 18 November; then [#632], one
      1,600 px page frame with table headers that stay, built on 18
      November as [#644], so Movements' boards are drawn in it; then
      Movements, its brief checked against Inventory's as-built and
      #632's at its first step, reading ADR-091's panel's findings from
      the issues that hold them, [#470], [#472], [#459] and [#481], and
      taking [#638] with [#473]'s Back after Show more, [#640], the
      dependencies its Dates name with [#521]'s check, and the
      Performance run of 23 November, built as [#655], merged on 21
      November; then [#629], lots at receipt,
      [ADR-094](adr/0094-lots-at-receipt.md), built from 21 to 23
      November as [#676]; then its next branch, `fix-678-after-094`,
      built on 24 and 25 November as [#717], merged on 25 November
      (Where things stand);
      beside it, the fix runner's picks, [#679] done as [#682], [#672]
      as [#686], [#666] as [#688], [#675] as [#689], [#680] as [#690],
      [#683] as [#691], [#685] as [#692], [#687] as [#694], and
      [#643]'s two workers as [#715], and [#718] as [#719]; then the
      browser tests against the built client ([#530]), built on 26
      November on `fix-530-built-client` as [#721] (Where things
      stand), which ends [#643]'s stall; then the counts kept ready
      ([#716]), [ADR-095](adr/0095-the-counts-kept-ready.md), built
      from 27 to 29 November on `adr-095-counts-kept-ready` as [#726]
      (Where things stand), with its rider, each rule a commit of its own ([#720]):
      seven lint rules, today's cases recorded in ESLint's own
      suppressions file, and lint failing on any warning on both
      sides; `useResource`'s quiet read waits for its first caller,
      with [#310]'s dialogs or Orders; then a new password checked
      against leaked and obvious ones ([#725]),
      [ADR-096](adr/0096-a-new-password.md), built on 1 December on
      `fix-725-leaked-passwords` as [#767] (Where things stand); then,
      moved up
      on 30 November from 7 below, expired lots with the pick list
      ([#333], [#670]), and built with them, Ship from listing only
      the places that hold the order's items, with their quantities
      ([#156]), and a value printed once on a two-language document
      ([#747]), built on 2 and 3 December as [#801] (Where things
      stand); then a pull request for the
      later rules of the clean-up's list ([#724]), those that need a
      decision or a fix; then products renamed to items in the code, the API and the
      database ([#553]), ADR-092 amended, as two pull requests: first,
      a name of its own for each other thing the code calls an item;
      then the rename, the API revision raised, the tables renamed
      expand then contract, over two deploys. No fix runner pull
      request merges while the second is open;
      with returns to a supplier
      (ADR-098), [#671]; [#674], `later` since 3 December, a feature
      of its own; the orders rules file ([#652]) built ([#801]), its
      findings [#784]; waiting
      on a trigger or a decision, [#667], [#668] and [#670]'s stages;
      each person choosing their main
      action and More's order, later; then [#310]'s
      nine dialogs with [#295], one shared hook, their effects into
      the shared hook, on the Mac; then Orders,
      built to the design language, its ten hand-written reads moved to
      `useResource`, its findings from ADR-091's panel,
      [#159] among them;
   7. expired lots, built right after [#725] since 30 November (6,
      above): [#333] with [#331] and [#442], a new lot's expiry
      and its batch code, and [#670]'s pick list, Ship taking from a
      whole site, built as [#801] but for the batch code and a shelf
      life per product ([#442]) and the stages of [#670]; lot labels
      ([#441], `later`) after it, with a pick list printed with lots
      chosen by hand ([#786]), a number of its own for a run, a
      shipment and a pick list ([#787]), and one shipment without the
      second check ([#800]), each `later`. Then, decided on
      10 November, demo data from an earlier inventory project through
      the app's own CSV import ([#552]), its own ADR: items, partners,
      locations, then opening stock by lot, the data anonymized and kept
      out of the repository; it comes after the rename ([#553]), so its
      file's columns are named for items from the start;
   8. the audit log: [#133] with [#168] ([#339] was fixed on 2
      November);
   9. then TypeScript 7 ([#336]).

   Then [#261] with [#154] and [#150]; [#263]'s rest with [#198];
   [#264]; [#426], production orders' rules file's findings; and [#255]
   with [#258], [#324] and [#326], since all four
   change the security emails' lines and their text parts
   (`npm run mail:text -- --update`).

   Then the sweep: the effects still recorded as exceptions are moved
   until the suppressions file is empty, and every open bug and
   accessibility issue is fixed, or closed "not planned" with its
   reason. The clean-up's order, the rider to the sweep, was decided on
   26 November.
8. **One docs PR for the remaining rules files,** then **the review of
   the whole app**, once, after the fix-ups, so it judges the app with the
   known issues fixed and finds what nobody has filed:
   `/production-readiness` with its device pass (deploys, backups and a
   restore tried, security, performance, email, support, browsers and
   China, tablets and foldables, the iPhone Duo closed and open, a phone
   held sideways); its email section reports DMARC's `p=none` as
   deferred, by decision, until the first paying customer. With it:
   - targeted reviews, report only, of `server/src/core/files`,
     `server/src/modules/invoices` and `server/src/core/auth`;
   - the walks owed: ADR-073's, MC-2701 to MC-2713; before v0.7.0's,
     sections 23 and 24 (MC-2301 to MC-2303, MC-2401 to MC-2405), the
     French and Chinese wording read by someone fluent (MC-1405), and
     `docs/principles.md` edited until it reads as the maintainer's; ADR-082's on
     the live site, MC-3501 on an iPhone and an Android home screen,
     MC-3504 and MC-3505;
   - the manual checks due: MC-2601 to MC-2610, MC-R13 and MC-R14
     (ADR-072); MC-2501 to MC-2512 and MC-R12 (ADR-071); MC-1601 and
     MC-1602, MC-1701 to MC-1703, MC-1801, MC-1901, MC-2001, MC-2101,
     MC-2201, MC-1558 and MC-1559.

   Then one round for its findings.
9. **New features,** in this order unless a trigger brings one forward:
   one person in two organizations, then a practice organization
   (ADR-077, *Deferred*); a public demo, plans and billing, and the
   operator's console and support access, each with its entry in Open
   decisions; returns to suppliers ([#262]), built as ADR-098 ([#817]); stock by site or warehouse,
   and a summary by location ([#409]); a partner's history and when
   a customer will order next ([#300]); and special prices with a
   quantity limit ([#298]).

Later: `/release` at the next tag ([#320]); `/file-issue`, or GitHub's
issue templates ([#319]); labels as code, a labels file in `.github/`
synced by a free Action, with a check that each area in `AREAS` has its
label; the support playbook with the operator's console; and last, the
starter kit ([#321]): the process kit and engineering defaults,
`/code-review` rewritten as a general skill, and the general skills in a
repository of their own, installed as a versioned plugin, never copied
into `~/.claude/skills/`.

## The handover

Chosen on 2, 8, 9, 14, 15 and 16 December 2026, and held by the
planning chat alone until 17 December. A choice not answered yet is
written as one, with its options.

### The staff's way in

- **No demo in person** (17 December): the company had no time for
  H1a's 15 minutes, so neither it nor its hand-typed rehearsal
  happened. The staff get an invitation to the demo organization and,
  only if someone asks, a short screen recording of three tasks: a
  purchase received, a sale shipped by its pick list, a lot found.
  Until [#917] is fixed, an item's images are added one at a time. A
  new password needs 15 characters or more (ADR-096), a sentence of
  four words being enough.
- **Made-up data, in one demo organization on the live site** (P1a,
  9 December; D2a and ADR-100, 17 December): an organization whose
  name holds Demo, filled by ADR-100's script through the
  application's own API, and left there; refilled or replaced by
  running it again, never emptied. It exists since 18 December,
  named Panivo Demo ([#925]); how to fill another is
  [`docs/runbooks/demo.md`](runbooks/demo.md). `seed:demo` stays on
  the laptop: it
  refuses where `NODE_ENV` is production, and must not be pointed at
  the live database from a laptop either, since it makes nine
  accounts with a password the repository prints.
- **The demo's accounts** (ADR-100, R11): one for each person, at a
  plus-address of one mailbox the company keeps, invited by email and
  accepted from that mailbox, Admin to try the tasks, Viewer to look.
  They are separate from anyone's real account, since one account
  belongs to one organization (ADR-077). Made-up domains are never
  used: resets could not reach them, and their bounces put at risk the
  one account that sends every email. For now the mailbox is the
  maintainer's own, by his word on 17 December, and an account's
  address cannot be changed: before he leaves, each demo account is
  removed and invited again at a plus-address of an inbox that stays,
  and a second Owner is made there first, since only an Owner invites
  an Owner and the last one cannot leave.
- **Sign-up is open first** (14 December): the first person of an
  organization signs up, which starts it; confirms their email
  address, since inviting is refused until then (ADR-077); and invites
  colleagues from Members, each with the lowest role that fits the
  work. A second sign-up starts an empty organization of its own
  (ADR-078), so whoever joins one that exists asks its people.
  `REGISTRATION` is `open` on Render's web service, read on 14
  December, and goes back to `invitation` as the last step of the move
  to December's last database, about 28 December (S1). Closing it
  keeps every account and organization, and the move is a restore, so
  what was entered stays. While it is open only the rate limits guard
  the form, so the organizations on the live site are read from the
  laptop every few days: `npm run org:invite -- --list` lists
  invitations alone, there is no operator's console, and only an
  organization's Owners can close it (ADR-070).
- **After the maintainer leaves, no new organization is made** (H2a,
  14 December): `npm run org:invite` needs the live database's
  password, which is not handed out, and the operator's console stays
  deferred. Organizations that exist keep inviting their own people.
  The handover guide says so, and that the closed sign-up page's
  "Starting a new organization" speaks of links nobody sends after
  December; the runbook keeps the command for a developer the company
  may hire.
- **Earlier data, parked** (H4a, 9 December): the earlier inventory
  project's data is the company's own, so none is loaded without the
  company's yes. As decided, for when there is one: ADR-100's script,
  a tool and not the import ([#552]), given a file of the company's in
  the shape of its set, which creates items, places and opening stock
  by lot through the application's own API, so every rule, the ledger
  and the audit log apply; the partners under made-up names, with no
  prices and no costs (L1a). A dry run first, which writes nothing and
  lists what it would create and what it would refuse; the laptop's
  database before the live site; safe to run again; the counts and
  each item's total compared at its end; paced under the live site's
  limit of 100 requests a minute; the password typed at a prompt; and
  its files kept out of the repository. **L2, settled by ADR-100:**
  the tool in `scripts/`, with tests; the company's file in the
  ignored `tmp/`.
- **Known already:** nobody is invited before a database is replaced
  by one that starts empty; the free web service stays awake while the
  uptime monitor asks it every 5 minutes
  ([`services.md`, "In production"](runbooks/services.md#in-production)),
  so a visit waits about a minute only after a deploy or a restart;
  and after the free month nobody restarts it: someone replaces the
  database, about 45 minutes by
  [the runbook](runbooks/render.md#replacing-the-database), or pays
  for one.

### In the freeze week

- **The company's copy** (D5a, 2 December): nothing moves on GitHub
  before 24 December. The company's account forks the repository at
  the tagged release; the maintainer's repository stays the original,
  and both can go on alone. The account needs a sign-in the company
  holds: an email address of its own, its password and its recovery
  codes with a named person.
- **A fork gets no secrets and no schedules:** GitHub copies no secret
  to a fork and turns off its scheduled workflows, so the fork's
  Backup and Restore drill need the `BACKUP_*` secrets and Actions
  turned on, or the live database is backed up by the maintainer's
  repository alone. A failed scheduled run emails whoever last changed
  the workflow, and the backups' heartbeat alerts its own account:
  both must point at the company's person. GitHub pauses schedules
  after 60 days without a commit.
- **The services' accounts,** the host, the file store, the error
  tracker, the uptime monitor and the backups' heartbeat, each need an
  owner, listed in the guide from
  [`services.md`](runbooks/services.md). The uptime monitor is in the
  maintainer's own account, and the web service sleeps once it stops
  asking. The account that holds the backups has two-step sign-in on
  and a named owner, since whoever administers it can remove a lock
  rule (9 December).
- **The move to the last database,** about 28 December (Dates).
  Checked by hand at it: every stored day has its dump and its
  `.sha256`; the four figures after the restore, organizations, users,
  stock movements and the newest movement's time, compared with the
  live site; the monthly folder; and the bucket's two list commands
  compared with
  [the runbook's baseline](runbooks/restore.md#7-reading-the-buckets-rules).
  Then a backup and a restore drill on the new database.
- **A short note to the company,** in plain words: what exists, where,
  that it is public under the Apache 2.0 licence, and that it runs for
  one free month.
- **The canvas** (P3a, 16 December): the rows drawn and not built are
  saved as files in the repository, each as its board's file and a
  picture of it, in one folder with an index that names the issue each
  waits for. Today those are Report sold for a store ([#915]) and
  Locations' With others rows ([#873]). A built screen's record is its
  ADR, its manual checks and its pull request's pictures.
- **Kept privately** (P2a, 16 December): the company's matters, in a
  place of the maintainer's own that has a history and a second copy,
  with the whole canvas as one archive, since it lives in one account.
  No password, key or recovery code goes there: those stay in the
  password manager.

### The guide's lines so far

For the short handover guide, written in the freeze week:

- no new organization after December, and sign-up back to invitation
  (above);
- the Partners list and the pickers read every partner of an
  organization at once, inside their budget to about 4,500 ([#848]);
- TypeScript 7 is held ([#336]); the lock files' indirect packages are
  refreshed after each merge, at most weekly ([#850]); the menu stays
  as it is if row 8 does not fit; and [#553]'s reason, if it is left
  out;
- what the backups do not prove (ADR-053's amendments,
  [the restore runbook](runbooks/restore.md) and [#869]): a lock on
  the bucket guards against a mistake and a stolen job key, not
  against the account's administrator; the monthly drill proves the
  newest backup only; and two backups have been 29 hours apart;
- the first measured recovery time, about a minute from the download
  to the last count on 15 December, with a database this small and no
  stock movement on it yet, so it proves little;
- a restore's tools are the target server's own major, `postgresql@18`
  on a Mac, never the newest;
- a dev database that ran a migration from an earlier draft of its
  file is left as it is, since it holds a person's own rows:
  `npm run migrate:all` says it is ahead and goes on
  (`scripts/database-ahead.mjs`). It is made again, from the demo,
  once those rows no longer matter. The maintainer's ran migration
  0099 so;
- there is no Reports page (Still to do, in code);
- the release's runbook (Dates).

### How far it scales, for the guide

Chosen on 9 December (1a): a short section of the guide, with no code.
Nothing is scaled before a trigger fires, since nobody uses the
application for real work yet. Read on `main` at 88597ce5. Each figure
goes in with its date, its machine and its data size, and what was
never measured is said as plainly as what was.

- **Measured** (ADR-051): the large volume, five organizations and
  about 2 million stock movements together; the timed reads inside 300
  ms for 95 of 100 requests at 10 connections, on the maintainer's
  Mac; and a stress pass at 100 connections. The guide copies the last
  weekly Performance run's figures. That run seeds the small volume,
  so a miss at large is raised by a day under Dates, not by it.
- **Not measured:** thousands of people at once; anything on Render
  itself; tens of millions of rows.
- **Watched in production:** whether it answers, by the uptime
  monitor, and its errors, by the error tracker (ADR-084); not its
  speed.

| When | Then | Written in |
| --- | --- | --- |
| The first real customer's data | The database and the web service on paid instances | [`render.md`, "Before real customers' data"](runbooks/render.md#before-real-customers-data) |
| The first day real people use it | `pg_stat_statements`, which records the slow queries | [ADR-051, "Production, beyond these measurements"](adr/0051-performance.md#production-beyond-these-measurements) |
| Someone reports it slow while documents print | A PDF drawn in a worker thread | [ADR-051's Watch](adr/0051-performance.md#watch-each-with-its-trigger) |
| Requests wait for a database connection, or a second server runs | The pool's size as a setting, 10 today in `server/src/database/database.module.ts`, then PgBouncer | ADR-051, "Production, beyond these measurements" |
| A second server | Redis for the rate limits' counters; a queue once sending mail is slow | ADR-011, ADR-005 |
| An organization past 3,000 partners | The Partners list paged | ADR-051's Watch |
| Tables of millions of rows under traffic | Indexes built with `CREATE INDEX CONCURRENTLY` | ADR-051's Watch |
| The audit log's volume | The audit log split by month | [Open decisions, "The audit log records that something changed, never what"](adr/open-decisions.md#the-audit-log-records-that-something-changed-never-what) |

- **Written nowhere yet:** a split by month for stock movements.
- **Considered and not done:** the pool's size as a setting now, its
  trigger not having fired; and a load test of 1,000 people at once,
  about a day's work.

## Waiting on a trigger

Not repeated here; each list has one home:

- **The ADRs' *Deferred* sections,** each item with what brings it in,
  found by area through [the index](adr/README.md#by-area); and
  [ADR-051's *Watch*](adr/0051-performance.md#watch-each-with-its-trigger).
- **[Open decisions](adr/open-decisions.md),** each raised and not yet
  decided.
- **The open issues:** `gh issue list --state open --limit 500`, and the
  three label queries in
  [engineering.md, Issues and labels](engineering.md#issues-and-labels).
- **Before any real customer's data:**
  [`render.md`, "Before real customers' data"](runbooks/render.md#before-real-customers-data),
  and [Open decisions, "A security review before real customers"](adr/open-decisions.md#a-security-review-before-real-customers).

[#125]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/125
[#128]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/128
[#133]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/133
[#142]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/142
[#148]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/148
[#149]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/149
[#150]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/150
[#154]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/154
[#155]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/155
[#156]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/156
[#159]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/159
[#160]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/160
[#162]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/162
[#165]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/165
[#168]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/168
[#170]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/170
[#178]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/178
[#179]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/179
[#183]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/183
[#186]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/186
[#197]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/197
[#198]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/198
[#212]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/212
[#214]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/214
[#222]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/222
[#225]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/225
[#226]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/226
[#232]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/232
[#233]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/233
[#241]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/241
[#242]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/242
[#244]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/244
[#245]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/245
[#247]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/247
[#248]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/248
[#249]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/249
[#251]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/251
[#252]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/252
[#253]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/253
[#254]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/254
[#255]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/255
[#256]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/256
[#257]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/257
[#258]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/258
[#259]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/259
[#260]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/260
[#261]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/261
[#262]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/262
[#263]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/263
[#264]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/264
[#265]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/265
[#266]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/266
[#267]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/267
[#268]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/268
[#269]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/269
[#271]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/271
[#272]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/272
[#273]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/273
[#276]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/276
[#277]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/277
[#279]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/279
[#282]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/282
[#286]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/286
[#287]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/287
[#288]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/288
[#290]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/290
[#291]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/291
[#293]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/293
[#294]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/294
[#295]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/295
[#298]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/298
[#300]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/300
[#301]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/301
[#302]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/302
[#303]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/303
[#304]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/304
[#306]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/306
[#307]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/307
[#308]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/308
[#309]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/309
[#310]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/310
[#311]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/311
[#312]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/312
[#313]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/313
[#315]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/315
[#316]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/316
[#317]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/317
[#318]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/318
[#319]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/319
[#320]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/320
[#321]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/321
[#323]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/323
[#324]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/324
[#325]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/325
[#326]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/326
[#327]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/327
[#329]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/329
[#331]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/331
[#333]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/333
[#334]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/334
[#335]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/335
[#336]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/336
[#338]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/338
[#339]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/339
[#340]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/340
[#341]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/341
[#342]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/342
[#343]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/343
[#344]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/344
[#345]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/345
[#346]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/346
[#348]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/348
[#349]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/349
[#350]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/350
[#351]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/351
[#352]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/352
[#353]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/353
[#354]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/354
[#355]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/355
[#356]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/356
[#357]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/357
[#358]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/358
[#359]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/359
[#361]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/361
[#366]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/366
[#367]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/367
[#370]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/370
[#371]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/371
[#375]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/375
[#382]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/382
[#386]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/386
[#390]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/390
[#391]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/391
[#395]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/395
[#397]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/397
[#398]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/398
[#399]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/399
[#400]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/400
[#401]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/401
[#403]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/403
[#404]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/404
[#405]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/405
[#406]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/406
[#407]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/407
[#409]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/409
[#411]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/411
[#412]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/412
[#413]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/413
[#414]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/414
[#415]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/415
[#416]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/416
[#417]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/417
[#418]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/418
[#419]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/419
[#423]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/423
[#424]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/424
[#425]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/425
[#426]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/426
[#427]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/427
[#428]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/428
[#429]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/429
[#430]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/430
[#432]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/432
[#434]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/434
[#435]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/435
[#436]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/436
[#437]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/437
[#438]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/438
[#439]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/439
[#440]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/440
[#441]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/441
[#442]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/442
[#443]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/443
[#444]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/444
[#445]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/445
[#446]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/446
[#447]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/447
[#448]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/448
[#449]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/449
[#450]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/450
[#451]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/451
[#452]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/452
[#453]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/453
[#454]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/454
[#455]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/455
[#456]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/456
[#457]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/457
[#458]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/458
[#459]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/459
[#462]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/462
[#463]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/463
[#464]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/464
[#465]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/465
[#466]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/466
[#467]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/467
[#468]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/468
[#469]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/469
[#470]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/470
[#472]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/472
[#473]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/473
[#475]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/475
[#476]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/476
[#477]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/477
[#478]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/478
[#481]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/481
[#482]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/482
[#483]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/483
[#486]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/486
[#487]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/487
[#501]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/501
[#505]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/505
[#506]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/506
[#507]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/507
[#511]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/511
[#512]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/512
[#513]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/513
[#514]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/514
[#515]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/515
[#516]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/516
[#517]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/517
[#518]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/518
[#519]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/519
[#520]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/520
[#521]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/521
[#522]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/522
[#523]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/523
[#526]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/526
[#529]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/529
[#530]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/530
[#531]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/531
[#532]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/532
[#533]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/533
[#534]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/534
[#536]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/536
[#539]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/539
[#543]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/543
[#545]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/545
[#546]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/546
[#547]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/547
[#548]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/548
[#549]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/549
[#550]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/550
[#551]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/551
[#552]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/552
[#553]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/553
[#554]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/554
[#555]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/555
[#556]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/556
[#557]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/557
[#558]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/558
[#559]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/559
[#560]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/560
[#561]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/561
[#564]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/564
[#565]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/565
[#567]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/567
[#568]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/568
[#569]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/569
[#570]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/570
[#571]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/571
[#572]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/572
[#573]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/573
[#574]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/574
[#575]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/575
[#576]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/576
[#577]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/577
[#580]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/580
[#581]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/581
[#587]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/587
[#588]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/588
[#589]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/589
[#590]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/590
[#591]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/591
[#593]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/593
[#594]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/594
[#595]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/595
[#596]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/596
[#597]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/597
[#598]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/598
[#599]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/599
[#600]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/600
[#601]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/601
[#602]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/602
[#603]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/603
[#604]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/604
[#605]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/605
[#606]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/606
[#607]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/607
[#608]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/608
[#611]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/611
[#616]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/616
[#617]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/617
[#618]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/618
[#620]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/620
[#622]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/622
[#625]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/625
[#626]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/626
[#627]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/627
[#628]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/628
[#629]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/629
[#630]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/630
[#631]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/631
[#632]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/632
[#633]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/633
[#634]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/634
[#635]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/635
[#636]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/636
[#637]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/637
[#638]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/638
[#639]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/639
[#640]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/640
[#642]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/642
[#643]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/643
[#644]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/644
[#646]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/646
[#647]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/647
[#648]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/648
[#650]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/650
[#652]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/652
[#653]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/653
[#654]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/654
[#655]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/655
[#656]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/656
[#657]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/657
[#658]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/658
[#659]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/659
[#660]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/660
[#661]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/661
[#664]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/664
[#665]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/665
[#666]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/666
[#667]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/667
[#668]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/668
[#669]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/669
[#670]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/670
[#671]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/671
[#672]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/672
[#674]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/674
[#675]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/675
[#676]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/676
[#677]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/677
[#678]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/678
[#679]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/679
[#680]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/680
[#681]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/681
[#682]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/682
[#683]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/683
[#684]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/684
[#685]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/685
[#686]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/686
[#687]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/687
[#688]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/688
[#689]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/689
[#690]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/690
[#691]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/691
[#692]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/692
[#693]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/693
[#694]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/694
[#695]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/695
[#696]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/696
[#698]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/698
[#701]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/701
[#714]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/714
[#715]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/715
[#716]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/716
[#717]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/717
[#718]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/718
[#719]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/719
[#720]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/720
[#721]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/721
[#722]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/722
[#723]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/723
[#724]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/724
[#725]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/725
[#726]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/726
[#727]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/727
[#728]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/728
[#729]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/729
[#730]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/730
[#731]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/731
[#732]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/732
[#733]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/733
[#734]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/734
[#737]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/737
[#738]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/738
[#739]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/739
[#740]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/740
[#741]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/741
[#742]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/742
[#743]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/743
[#744]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/744
[#745]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/745
[#746]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/746
[#747]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/747
[#748]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/748
[#749]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/749
[#750]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/750
[#751]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/751
[#752]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/752
[#753]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/753
[#754]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/754
[#755]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/755
[#756]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/756
[#757]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/757
[#758]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/758
[#759]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/759
[#760]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/760
[#761]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/761
[#762]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/762
[#763]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/763
[#764]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/764
[#765]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/765
[#766]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/766
[#767]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/767
[#768]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/768
[#769]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/769
[#770]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/770
[#771]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/771
[#772]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/772
[#773]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/773
[#774]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/774
[#775]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/775
[#776]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/776
[#777]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/777
[#778]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/778
[#779]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/779
[#780]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/780
[#781]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/781
[#782]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/782
[#783]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/783
[#784]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/784
[#785]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/785
[#786]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/786
[#787]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/787
[#788]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/788
[#792]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/792
[#797]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/797
[#799]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/799
[#800]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/800
[#801]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/801
[#802]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/802
[#803]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/803
[#804]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/804
[#805]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/805
[#806]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/806
[#807]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/807
[#808]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/808
[#809]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/809
[#810]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/810
[#811]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/811
[#813]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/813
[#814]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/814
[#816]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/816
[#817]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/817
[#818]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/818
[#819]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/819
[#820]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/820
[#821]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/821
[#822]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/822
[#833]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/833
[#834]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/834
[#835]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/835
[#836]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/836
[#837]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/837
[#838]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/838
[#839]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/839
[#840]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/840
[#841]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/841
[#842]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/842
[#843]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/843
[#847]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/847
[#848]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/848
[#849]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/849
[#850]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/850
[#851]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/851
[#856]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/856
[#857]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/857
[#858]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/858
[#859]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/859
[#862]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/862
[#863]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/863
[#864]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/864
[#865]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/865
[#866]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/866
[#867]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/867
[#868]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/868
[#869]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/869
[#870]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/870
[#871]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/871
[#872]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/872
[#873]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/873
[#874]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/874
[#875]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/875
[#877]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/877
[#878]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/878
[#880]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/880
[#881]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/881
[#882]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/882
[#883]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/883
[#884]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/884
[#885]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/885
[#887]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/887
[#888]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/888
[#889]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/889
[#890]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/890
[#891]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/891
[#892]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/892
[#893]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/893
[#894]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/894
[#895]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/895
[#896]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/896
[#897]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/897
[#898]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/898
[#900]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/900
[#901]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/901
[#902]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/902
[#903]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/903
[#904]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/904
[#905]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/905
[#906]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/906
[#907]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/907
[#908]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/908
[#909]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/909
[#910]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/910
[#911]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/911
[#912]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/912
[#913]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/913
[#914]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/914
[#915]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/915
[#916]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/916
[#917]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/917
[#918]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/918
[#919]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/919
[#920]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/920
[#921]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/921
[#922]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/922
[#923]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/923
[#924]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/924
[#925]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/925
[#926]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/926
[#927]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/927
[#928]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/928
[#929]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/929
[#930]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/930
[#931]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/931
[#932]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/932
[#933]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/933
[#934]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/934
[#935]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/935
[#936]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/936
[#937]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/937
[#938]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/938
[#939]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/939
[#940]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/940
[#941]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/941
[#942]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/942
[#950]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/950
[#951]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/951
[#952]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/952
[#953]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/953
[#954]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/954
[#955]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/955
[#956]: https://github.com/Zhenzhong-Zhou/web-app-foundation/pull/956
