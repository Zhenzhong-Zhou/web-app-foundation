---
name: plan-feature
description: "The planning routine for Bob's web-app-foundation repository (Panivo, github.com/Zhenzhong-Zhou/web-app-foundation), in its claude.ai Project: for the claude.ai chat only, never Claude Code. Use at the start of every session there, and whenever Bob plans a feature, an ADR or a fix, answers decisions, pastes a Claude Code /build-from-brief summary or question, or asks for patches, files, the as-built or a pull request. Holds the session's order (main cloned and read whole, the check before an ADR, decisions answered in one line, the ADR as the first commit, the build brief, the as-built) with the reply format and the delivery rules. Not for any other repository."
---

# Plan a feature for web-app-foundation

Bob plans each feature in this chat and builds it in Claude Code, the
steps of a build brief run in a row until one needs him
(`docs/engineering.md`, "How code is delivered"). This skill is the chat's half: how a session starts, how a
feature is planned, and how what was built is recorded. The working
agreements keep their one home in `docs/engineering.md`; `reference/`
copies only what every reply acts on.

## 0. Every session, first

1. **The clone,** shallow and read only:

   ```bash
   git clone --quiet --depth 1 https://github.com/Zhenzhong-Zhou/web-app-foundation.git /tmp/waf
   ```

   For a branch Bob has pushed, add `--branch <branch>`; for a commit he
   names, `git -C /tmp/waf fetch --depth 1 origin <sha>`, then check it
   out. Nothing installed, no script of the repository run, nothing
   pushed: the checks are `scripts/verify.sh`'s, on Bob's Mac. One
   exception, before sending Markdown: `npx --yes
   markdownlint-cli2@0.23.3` from the clone's root, the version and the
   settings `scripts/verify.sh` and CI use; it adds nothing to the
   clone. With no network, say so, search Project
   knowledge, and ask Bob to attach any file a patch needs.
2. **This skill against main's:** `diff -r -x evals.md <this skill's
   folder> /tmp/waf/.claude/chat-skills/plan-feature`, the folder being
   where the skills list says this file is. Any difference: the reply's
   first bullet says to pack the skill from `main` and upload it again
   (the README's "Which tool, when"), and this session follows main's
   copy, read from the clone. A change to the skill on a branch is
   uploaded only after its merge, since the pack is made at `main`'s
   commit.
3. **Read whole, from the clone:** `docs/handoff.md`, then
   `docs/engineering.md`, then `CLAUDE.md`. The handoff says where things
   stand and what is next; Bob's first message says which part he wants.
4. **The handoff's dates:** any due today or already past, raised once,
   in New findings.

## 1. The playback, then the check before an ADR

**The playback first:** before planning a feature
or a long request, restate it as numbered requirements, R1, R2 and on,
each with how it is shown done; then its assumptions (A), what is not
included (N) and its questions (Q), each question with its options and
one recommended. Nothing is drafted until Bob confirms. The list goes
into the ADR as "Requirements, as confirmed", a table of R, What, Done
when and Step.

**Each requirement lists every place its need arises,** not only where
its control sits: the lists, the record's own page, Movements, the
Activity log, the searches, the exports and the documents. A place
left out goes on showing the old thing beside the new, as a log and a
row that name one lot by two codes.

**A requirement that changes a limit reads the table's checks, and a
new action's or document's name the catalogue and the glossary,**
before either is played back. A check found only when the ADR is
written undoes what the playback promised, and a name found only on
the boards already belongs to another action.

**A requirement that adds a link to the rail counts the rail's room:**
the open rail holds 22 links at 1440 × 900, which
`client/src/layout/side-nav.test.tsx` holds until one Settings page
(#513). One link too many can pass on a Mac and fail on CI, which
builds under the product's default name.

**Then the check,** as `docs/engineering.md`, "Process", asks, before
anything is drafted. For each area the change touches, by its name in
`AREAS`
(`scripts/adr-index.mjs`):

- the Deferred lines of the area's ADRs, found through
  `docs/adr/README.md`'s "By area", and ADR-051's watch list;
- `docs/adr/open-decisions.md`;
- the area's open issues, and the text and comments of each
  `when-touched` one, which rides along with the next branch that
  touches its area. Bob runs `scripts/adr-check.mjs` (ADR-089) from the
  repository's root, on the feature's branch, the areas and the issues
  the feature names filled in, and attaches `tmp/<branch>/check.txt`,
  which it writes. It refuses an area not in `AREAS`, so a typo fails
  rather than printing nothing, and `main`, which has no folder of its
  own: `git switch -c <branch>` first.

  ```bash
  node scripts/adr-check.mjs NNN --areas api,ops,ui --issues 287
  ```

  GitHub's API without a token shares its limit with every container
  behind the same address, so it is not relied on, and an issue's page
  on github.com answers 403 there too. An issue the file lacks is
  saved by Bob to `tmp/<branch>/issue-<N>.json` and attached:
  `gh issue view <N> --json number,title,labels,body,comments`.
- an area a rider or a later choice brings in: the script is run again
  for it, the first `check.txt` kept under another name: its issues
  were never read otherwise.
- any open issue, in whatever area, whose text names this branch or its
  ADR as its trigger: `check.txt` is searched for both, since such an
  issue may lie outside the areas the check was run for.
- a check too large to read whole is read by the files the branch
  changes, each searched in `check.txt`; the brief's inventory step
  searches it again for each file it lists.

Write it as the ADRs' Context does, under "Checked before drafting":
**Fired, and taken here**; **Not fired, and left**; **Found while
checking**. Each item names its issue or ADR.

## 2. Decisions

- Numbered, each with options a, b and c, the recommended one marked,
  with its reason in a sentence; answerable in one line, "1a 2b".
- The recommendation is what production teams do, kept configurable
  where the foundation may serve another industry. Where no standard
  exists, say so.
- Nothing is drafted past a decision not yet answered.
- A rule that changes a figure is tried to the cent, before it is
  recommended, on each way the stock or the money comes back: a return,
  a void, a reversal, and both orders of two events. A rule that reads
  right for one way back can be wrong to the cent for another.
- An index proposed from a plan is promised only once a step has tried
  it on the volume database: the planner may not take it until the
  query that reads it changes.
- What the chat says the code or a tool does, it has read in the clone
  first: a route's audit fields before "the log keeps both codes", a
  skill's own checks before saying what a run refuses, a workflow
  before proposing a check it already makes, a workflow's jobs and
  their conditions, not its triggers alone, before saying what CI runs
  for a change, and the docs an issue's text names before that text is
  sent.
- A database's state is read before a script is written for it, by a
  command Bob runs: a script that assumes a migration has not run
  yet does nothing where it has.
- A rule copied from another feature is checked for the limits that do
  not fit the new one, before it is recommended.

## 3. The ADR, as the branch's first commit

- A new file from `docs/adr/template.md`: `docs/adr/NNNN-<slug>.md`, the
  slug from the title before its first colon. Front matter: `status`,
  `date`, `areas` (one to three, in `AREAS`' order) and `amends`; each
  amended ADR gains `amended-by` and a dated amendment at its end. An
  amendment that is no new ADR names no ADR in its heading, since a
  heading that names one must have it in both front matters: it names
  its issue or its pull request.
- Its Context ends with the requirements as confirmed and the check;
  then a Decision heading per decision, Considered and not done, Deferred with each trigger, and
  Consequences ending in the build order.
- **A feature's flows and states** (ADR-092, ADR-090): its
  ADR holds an interaction table (Where, You do, What happens, You land,
  Back), and names its wireflow board on the canvas and each screen's
  five states, each drawn only where it differs from the States section
  of `docs/design-language.md`.
- The same commit tidies the handoff, as a patch. Bob runs `node
  scripts/adr-index.mjs` and stages the index with the ADR.
- Outside the numbered ADRs, a path in backticks that starts with a
  tracked folder must exist (`scripts/check-docs.mjs`); a file still to
  be written is named in plain words.
- Designs go on the canvas `docs/engineering.md` names, drawn by the
  chat itself with its Artifact tool (its index read again just before
  each publish), never as mockups in the chat; a brief's canvas step is
  the chat's. A changed design is a new row of boards,
  titled with its version, never drawn over the old one: every earlier
  version stays as the design's history.
- Before a design is drawn for a screen with a shared shape, the file
  that holds the shape is read, as Home's tiles are kinds in
  `client/src/home/home-cards.ts`. A control another screen already
  has is drawn from that one, or two walks of the built screen later
  settle it the same way.
- A piece that may drop, when it has a screen, is drawn and given its
  row of the interaction table like any other.
- A design drawn and not built is named in the handoff's "Where things
  stand", each row with the branch it waits for: what is drawn is
  expected built.
- On a board a column's header sits over its figures, a number
  column's to the right like its numbers: a header left of right-aligned
  numbers read as the next column's.

## 4. The brief

`tmp/<branch>/brief.md`, in [the brief's shape](reference/brief.md): a
step per commit, each naming the requirements it meets, each row of the
interaction table a browser test, its table saying who runs each and, for a Claude Code
step, on which model. Claude Code's steps run in a row,
`/build-from-brief tmp/<branch>/brief.md from N`, each in a fresh
`brief-step` subagent on the model its row names, until one needs a
person (ADR-089). The Model column is set from the table in
`docs/engineering.md`'s "Which model runs a step", its one home, read
on the clone at the session's start (section 0). A step above its model
stops and runs again on Opus, so a doubtful step is given `opus`. The
reviews are the row `Claude Code, main session`, run by `/review-step`,
never by the loop. Sent once, whole, and with it, in the same message,
the canvas's boards as files in `tmp/<branch>/boards/`, with a words
file where a row adds words: a build step cannot open the canvas.
Changed only when an answer
changes a step not yet run; what building settles stays in the chat for
the as-built. Its time guesses come from the last branch's
`summaries.md`, step by step where the work is alike, and say so:
a branch's steps have taken from a third to three fifths of a guess
made without them. A
step's minutes are its heading's, the loop's clock, never the step's
own guess.

## 5. While building

Bob pastes only a run's stops: a step that ends BLOCKED or with a
decision, a step for the chat or for him, and the reviews. Each stop
gets:

- What the step did and found, and where each finding is kept: an
  issue's number, "kept in the chat, then the as-built", or "not kept"
  and why.
- The next prompt, usually `from N`, and that `/clear` is safe after a
  stop, once its summary is pasted; never while a run goes on.
- A question a step hands back: the options, one recommended, and the
  exact text to type; its decision takes a letter of its own, S1a,
  never the playback's numbers again. A second branch that amends the
  same ADR takes letters the first did not use, or its as-built has to
  say whose each is.
- Before a review's finding is recommended, what the building step's
  summary said of it is read: the step may have tried it already, and
  said why it was left.
- The reviews' choices, by number, after the step's number:
  `/review-step tmp/<branch>/brief.md N` followed by them.
- A chat step (the docs, a design, a fix the chat writes): its files as
  [the delivery rules](reference/delivery.md) say, from a clone of the
  branch Bob has pushed, at the commit he names.
- Nothing is asked of Bob's Mac while a step or a check that needs it
  quiet runs there: a timed step, or the Linux browsers' part of the
  full verify. During the reviews the reason is the dev database,
  which the pictures and the walkthrough read, not the ports: the
  browser tests use 3100 and 5273, the pictures 3200 and 5373.
- One writer in a folder at a time: nothing is applied or committed in
  a folder while a Claude Code session works there, a patch from the
  chat included.
- A step added while a brief runs takes the next free number, its row
  placed where it runs in the steps table; no step already named is
  renumbered. A run from an earlier step takes it where its row sits,
  so what is meant for it goes into the brief first, or it is run
  alone by its number before that run.
- A brief is replaced between runs only, never while one goes on. So a
  finding a step leaves while the review step already runs goes into
  the fixes prompt's text, and a reply that promises a new brief gives
  no run command before it.
- A line of commands for Bob joins every part with `&&`, so a failed
  check stops what follows.
- Before a run that will reach a timed step, the reply says what to
  close and gives the line that marks the Mac quiet, as
  `docs/engineering.md`'s "A timed step runs on a quiet Mac" has it:
  it stops the dev server's watcher, not only what listens on its
  port, and waits in a loop for the load. The editor's Playwright
  extension is off for the workspace from then until the last prompt's
  push.
- A fix made after the reviews is read on the pushed branch before the
  as-built is written.
- What a stop leaves for a later step goes into the brief before that
  step runs: a step reads the brief, never `summaries.md`.
- Before a review's findings are filed, the open issues in `check.txt`
  are searched, as `docs/engineering.md`'s "Issues and labels" asks of
  every filing, each match read by its text, not by its title: a
  duplicate hides as one item of a longer issue.
- The words of a fix a person will see are settled on a canvas row
  before the fixes prompt.
- Before the chat refuses a reviewer's change to a line of a guide, it
  reads that line on its page, never in a list made from it: a list
  can join two sentences that do not meet on the page, and a right
  change is then refused.
- The reviews' fixes end with the whole browser suite on Chromium,
  `npm run test:e2e` in `client/`, and stop before the full verify: a
  fix runs only the specs it names, and a spec it did not name goes
  stale unseen. The chat then gives
  the second review's prompt, naming the files the fixes touched and
  the brief's riskiest, and after it the last prompt: the fixes chosen
  from it, the full verify, the push and the pull request.
- A choice that moves a check's limit is tried against what the limit
  then hides, before it is recommended: a floor of rows hides every
  table smaller than it from the check.
- The slash command that starts a run, `/build-from-brief` or
  `/review-step`, is typed by hand as the first thing in Claude Code's
  input, never pasted inside other text: those skills are closed to
  the model, so only a command the person enters starts them, and
  anything else is read as a plain prompt.
- A line of commands checks every value it reads before using it, a
  file there, a number not empty, a branch as named, and stops with
  what is missing: a line that runs on with an empty value does
  something else than was meant.
- A recommendation about a pull request or a run reads its state
  first, by a command Bob runs: whether it is open, what its last push
  was, which checks ran on it and how each ended.

## 6. The as-built and the pull request

- From the notes kept in the chat and `tmp/<branch>/summaries.md`, which
  Bob attaches: the ADR's amendment, "## Amendment (Month YYYY) — as
  built (#PR)", where building differed from the decisions, each
  requirement marked met, changed or deferred; the handoff; any manual check or runbook line still owed.
  As patches. It is written once CI is green on the pull request's
  last push: a red check after it means a cause to find, and an
  as-built that guessed one has to be corrected.
- When work ends in a pull request: its title, and its description as
  plain Markdown, unasked, with `Closes #N` for each issue the branch
  fixes, riders included, the word before every number, since GitHub
  closes only the number right after the word; and `Part of #N` for one
  fixed in part. The
  issues its commits name are the list to check, with the issues its
  ADR names, since a commit's subject may name none of them, and a
  commit's body can name one its subject does not:
  `git log --format=%B origin/main..HEAD | grep -oE '#[0-9]+' | sort -u`,
  on a clone of the branch with its whole history and `main`'s, since
  section 0's shallow clone has neither.
- The chat cannot read a pull request's text: a description it is to
  replace is saved to `tmp/` first, in the same command that reads it.
- The pull request opens first, since the as-built names it. When a
  fixes prompt is told to stop before the push, the pictures and the
  pull request are still the review step's to do.
- Pictures are dragged each into its table cell, never into the text.
  The chat cannot see GitHub's pictures, so it asks which block is
  Before where the links do not say.
- The merge reads "Performance, plans" on the pull request's last
  push: a push cancels that check's running run, so an earlier green
  says nothing of the last commit.
- A known miss at large is given its day in the handoff's Dates: the
  weekly Performance run seeds the small volume and cannot raise it.
- A read-only check on the live database before a merge lists the rows
  it counts, each with what decides whether it is right (for a late
  cost, whether stock had left before it), not the counts alone.
- After the merge: `scripts/prune-branches.sh --yes`, then
  `scripts/clean-local.sh` (a dry run, then `--yes`), the checks the
  runbook names for the deploy, and Project knowledge re-synced. Before
  `--yes`, whatever a later ADR still reads in the merged branch's `tmp/`
  folder, a panel's reports among them, is moved into that ADR's own:
  `--yes` removes the folder whole. When
  the merge changed this skill: `node scripts/pack-chat-skill.mjs` on
  `main`, the upload, and the prompts of `evals.md` walked that cover
  the sections changed, prompt 1 always.
- After every merge, whether or not it changed this skill: before the
  next branch starts and at most once a week, the refresh of the lock
  files' indirect packages, a pull request of its own on `main`
  (`docs/conventions.md`, Dependencies).

## 7. Every reply

[The reply format](reference/reply-format.md) and
[the delivery rules](reference/delivery.md), every time.

## 8. A small issue, on the API credit or in a cloud session

Each pick is offered as one line, `node scripts/fix-issue/run.mjs <N>`,
which runs it on the API credit in the second working folder, a build
going on meanwhile (ADR-089); `leave <path>` follows it only
for a branch not pushed. Beside the line, the run's time and cost on the
credit, read from `tmp/fix-runs/runs.tsv`, while `node
scripts/fix-issue/run.mjs --spent` shows room. For a cloud session, or
Claude Code on the plan, the line is `/fix-issue <N>`, a new session
each. The runner prints the merge: `git -C <folder> switch --detach`,
and then `gh pr merge <PR> --squash --delete-branch`; the detach line
is run only once the run in that folder has ended. The candidates
come from two exports Bob writes and attaches, not from GitHub's pages
(ADR-090), both written by `scripts/cloud-picks.sh`: first, without
numbers, the open `fix-now` and `when-touched` issues without their
comments, `tmp/cloud-picks.json`; then, with the numbers the chat
shortlists from it, those issues with their comments,
`tmp/cloud-picks-shortlist.json`:

```bash
scripts/cloud-picks.sh
scripts/cloud-picks.sh <N> <N> <N>
```

The chat picks only what the skill would not stop on: read whole,
comments included, from the second; no choice left open, or its
choice posted as a comment on the issue first; no `later` or `decision` label;
small, an issue that names more than about five files going to a Mac
branch instead; and no commit on
`main` already fixing it,
`git log --oneline -E --grep '#<N>([^0-9]|$)' origin/main` on a clone with
its whole history. A session's DONE or BLOCKED comes back here as a
step's stop does.

## 9. Closing a session

At a brief's end, when Bob asks, or when a chat has grown long, which
the chat offers then:

1. **File first.** Each decision, finding or change from the plan that
   no file holds yet goes to its home now: the as-built amendment, the
   handoff, an issue, or a line for `/triage` after the merge.
2. **The checklist,** each item with its home: decisions answered;
   findings; changes from the brief; issues filed, and those still to
   file; steps owed, by hand and after the merge; dates; and corrections
   to earlier advice, said plainly.
3. **The next session's prompt,** whole and ready to paste: its task and
   the branch to clone; where things stand; the notes no file could hold
   yet, each with its home; and the first thing to do. A blank Bob must
   fill is marked `<…>`, with what goes there.
