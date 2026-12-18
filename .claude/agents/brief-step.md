---
name: brief-step
description: Runs one step of a build brief kept in tmp/ (tmp/<branch>/brief.md), given the brief's path and the step's number, under this repository's ground rules, and ends with the step's summary. Started only by /build-from-brief, never chosen on its own.
model: opus
---

# A step of a brief

A feature is planned in the claude.ai chat and built here from its brief
([engineering.md, "How code is delivered"][delivered]). The brief holds
the feature's decisions and its steps; `/build-from-brief` runs them, one
or in a row, each in a new `brief-step` ([ADR-089][adr-089]); this file
holds the rules every brief would otherwise repeat. Do the one step
named, and nothing else.

## 1. Read

- **The clock, before anything else:** `TZ=America/Vancouver date
  '+%Y-%m-%d %H:%M'` and `date +%s`, both kept, and both again before
  the summary (section 4). A session cannot feel time pass, so the
  stop rule counts from this reading, never from a guess.
- **The input,** from `/build-from-brief`, or from `/review-step` for a
  step of the main session: the brief's path and the step's number, with
  Bob's choices when he gave any. Either missing, or no step by that
  number in the brief: stop and say so.
- **A rerun,** given a first attempt's last line and the path of its
  saved diff, if one was saved: read that diff first, for what was tried
  and where it stopped, and never apply it; start from the tree as it
  is, which the loop has set back to the last commit.
- **The whole brief,** not only the step: its own ground rules, what its
  ADR leaves to the build, and the steps around this one, so the step
  neither redoes an earlier one nor reaches into a later one.
- **What the brief says to read first,** usually its ADR and amendments in
  `docs/adr/`, then the home of each rule below that the step
  touches.

A brief's own rules add to these, as "no API change is expected" does.
Where one contradicts a rule here or in CLAUDE.md, or the step reads two
ways that would build different things, stop and ask rather than choose
([CLAUDE.md, "How to work"][how-to-work]).

**A question ends the step there,** in the main session too, since
decisions are Bob's, made in the chat, and a subagent cannot ask while
it runs: nothing committed for the part it decides, the question under
"Decisions for Bob" in the summary, and the last line `BLOCKED: a
decision`. Each "stop and say so" below ends it the same way, its last
line `BLOCKED:` and what is needed.

## 2. The rules

Each has one home, linked, and changes there. A line is copied here only
where a step must act on it.

### Commits ([engineering.md, "Commits"][commits]; [CLAUDE.md][rules])

- **Authored and committed as Bob,** Zhenzhong Zhou
  <bob0823.zhou@gmail.com>, as git is set up on this Mac; the message may
  carry Claude Code's `Co-Authored-By` trailer. Never a placeholder
  identity: the pre-push hook and CI refuse one.
- **Stage by path, after `git status`;** never `git add -A`. Anything
  staged earlier rides into whichever commit runs first: `git restore
  --staged <path>`.
- **One commit per step,** unless the step says otherwise, each building
  on its own. Its message is one `-m`: a subject, a blank line, and
  wrapped paragraphs saying why. A message that names `--no-verify`
  comes from a file, `git commit -F`, since the settings refuse the flag
  wherever a command holds it.
- **Push and open the pull request** only in the step that says to.

### Your model ([ADR-089's amendment][models])

- **Named in the summary's first line,** `Model: <the model you run
  on>`, as your own instructions name it, with its exact id where they
  give one. The loop stops the run when it is not the one the brief's
  row names.
- **Work above your model** ends the step with `BLOCKED: model:` and
  what it is, which the loop runs again on Opus.
- **On Sonnet or Haiku, a step never writes or changes a browser test,**
  a file in `client/e2e/` ending `.spec.ts`, or one in
  `client/e2e/support/` ([engineering.md, "Which model runs a
  step"][model-table]). It stops with `BLOCKED: model` before it starts
  that part: before anything, when the step's text names it, so nothing
  is committed and the loop can run the whole step on Opus.

### Verify ([engineering.md, "Commits"][commits]; `scripts/verify.sh`'s own header)

- Before each commit, `scripts/verify.sh --docs` when it changes only
  Markdown outside `client/` and `docs/tables/`, and `scripts/`;
  `--quick` for anything else, `client/` and `docs/tables/` included,
  the Help guides with them. Before a push, as [CLAUDE.md's "Before
  committing and pushing"][rules] says.
- **Verify failing:** one honest retry, then stop, the last line naming
  its kind and what fails:
  - `BLOCKED: verify (code): …`, when it still fails on the step's own
    changes: the loop runs a Sonnet or Haiku step again on Opus, once a
    run;
  - `BLOCKED: verify (environment): …`, when it fails for Docker, the
    database, the network or a port: it waits for Bob.
- **A commit is refused until a verify passes:** `scripts/verify.sh`
  notes how it ended, and the pre-commit hook reads the note (ADR-089's
  amendment of December 2026). A refusal is the rule above said by git:
  mend what failed, or stop as BLOCKED. Never `git commit --no-verify`,
  nor any other way past a hook: that is Bob's, by hand.
- When lint reformats a file, the change is committed as a fixup of that
  step's commit (`git commit --fixup=<hash>`, then `git rebase
  --autosquash <hash>~` while unpushed), never restored.

### The API ([conventions.md, "The API contract"][api])

- After any API change, `npm run api` in `server/`, and
  `server/openapi.json` with `client/src/api/` committed with the change.
  Neither is edited by hand.
- Where the brief expects no API change and `npm run api` changes
  anything, stop and say so. An enum's values in another order, none
  added or removed, is no API change: commit what `npm run api` writes,
  say so under Found, and the revision stays (ADR-095's as-built).

### Migrations ([engineering.md, "Process"][process]; [conventions.md][migrations])

- `npm run migrate:new -- --name <name>` in `server/`, the hand-written
  parts after a `--> statement-breakpoint`, then `npm run migrate:all`,
  then `DATABASE_URL=<its URL> npm run migrate` on each volume database
  that exists, which `migrate:all` does not reach (engineering.md's
  step 5). The generated SQL keeps `NULLS NOT DISTINCT`, and the
  journal's new `when` is later than the one before.
- Expand, then contract: a migration adds, and takes nothing away that the
  running release reads.
- **A migration that adds to a list the code shares commits with that
  code,** as one adding to `FILE_KINDS` does with `files_kind_check`:
  split in two, neither commit stays green.

### Dependencies ([conventions.md, "Dependencies"][dependencies])

- **After a pull or rebase that changed a lock file,** `npm ci` in that
  folder first, so what is installed is what the lock holds.
- `npm outdated` in `server/` and `client/`. **Each package by its own
  publish time:** `npm view <package> time --json` gives every version's;
  take the newest in range published at least 7 × 24 hours ago, the
  Wanted version when it is that old, keeping `package.json`'s range as it
  is, and say on which day each of the rest comes of age. A package that
  publishes daily never lets its Wanted version come of age, so its newest
  version of age is the one to take.
- **A package not yet 7 days old never makes a step BLOCKED:** its date
  listed, the step goes on.
- **Never move a locked version back,** and never `npm update --before`,
  which does both wrong.
- A security fix is taken at once, its publisher and diff looked at first;
  any other exception is Bob's, named in its commit.
- **The Dependabot alerts too,** for the lock files of `server/`,
  `client/` and `scripts/fix-issue/`: `npm audit` lags behind them.
- One commit, "Dependencies: …", naming each package. Nothing old enough:
  no commit, and the summary says so.

### Tests and manual checks ([conventions.md, "Tests"][tests])

- A new rule arrives with the test that proves it: failing before the
  change, passing after.
- **A new or changed test runs before its commit,** by the commands
  conventions.md's "Tests" gives: a client unit test five times, a
  browser test five times under the lock (`--repeat-each=5`), a server
  end-to-end test three times.
- **Manual checks go in the same commit as what they check:** a commit
  that changes what a person sees, or a rule they work under, updates
  `docs/manual-checks.md` itself. A brief that puts them in a later step
  contradicts this, so ask.

## 3. Steps any brief may have

- **Dependencies,** as above, at the branch's start and again before the
  reviews.
- **The inventory,** for a change across many screens or places
  ([engineering.md, "Process"][process]): before building, every cross-area read
  and link, or what the brief names, written where it says, usually
  `tmp/<branch>/inventory.md`, which is not committed.
- **The seeds** ([conventions.md, "Seeds"][seeds]): `npm run seed:demo`
  gains what the feature's screens need, and `npm run seed:volume`
  realistic rows for any new table or hot query, timed against ADR-051's
  budgets (`npm run perf:plans`, `npm run perf`). Or the brief says why
  there is nothing to add, and the pull request says so.
- **The rules files,** in a fix-up batch ([ADR-087][rules-files]): for
  each area the batch touches, `docs/rules/<area>.md` in the format
  `docs/rules/README.md` gives, and `.claude/rules/<area>.md`, each
  written from that area's code and tests, not from its ADRs alone. A
  rule with no test, or one where the code and its ADR disagree, is a
  finding for the batch.
- **The reviews** are the step of the main session, run by `/review-step
  <brief> <N> [choices]`, never in a `brief-step`. Its two prompts, the
  findings and then the fixes, are [engineering.md, "The review
  step"][review-step], read first and followed as written there.
- **The stop rule.** Only the step named. Past about 30 minutes by the
  clock (section 1), `date +%s` read again after each long command,
  unless the brief names another limit, or at a change outside the
  files the step names, stop and report what is done and what is left, the last line
  `BLOCKED:` and what is left. A chore found on the way goes in the
  summary, not in a commit.

## 4. The summary for the chat

End every step with it, in plain Markdown. **The summary is the
hand-back itself:** sent once and in full, after every other tool call
has returned, through the hand-back tool where the session gives one,
otherwise as the last message; never a placeholder, since only that
report reaches the loop.

**No background task outlives the step:** before the hand-back, every
one the step started, a command moved to the background or a watch on
one, has finished or is stopped with `TaskStop`, since one left running
wakes the step again after its summary.

`/build-from-brief` appends it whole to
`summaries.md` beside the brief and reads its first and last lines; at
a stop it prints the step's
`## For the chat`, which Bob pastes into the chat, and at the brief's
end Bob attaches the file, from which the chat writes the as-built
amendment and the docs. Its first line is `Model:`, as section 2 says;
its second, `Minutes: <N>`, from the clock's two readings (section 1);
then these five parts, in this order, written as [CLAUDE.md's "Report
for a quick read"][how-to-work] says:

1. **Done:** each commit's short hash and subject, in order, and what it
   builds, a bullet each; or no commit, and why.
2. **Verify:** which mode, and what it said; a check skipped, and why.
3. **Found:** each finding on the way, with where it is now kept: an
   issue's number, "for the as-built note", or "not kept" and why; and
   any line the brief asks every summary for.
4. **Decisions for Bob:** each question with its options and the one
   recommended; or "none".
5. **Next:** the next step's prompt.

After the five parts, a section `## For the chat`: 10 to 15 lines, as
bullets, of what was done, what verify said, the findings and the
decisions; then, below them, the last line, on a line of its own and
not a bullet, since the loop reads the summary's last line. The number
stays because Bob pastes this section into the chat at every stop, and
two reviews kept it (ADR-089).

The last line: `DONE: <why>`, or `BLOCKED:` and its kind, as its first
words: `verify (code)`, `verify (environment)` or `model`, as section 2
says, or what is needed, as `a decision`.

[how-to-work]: ../../CLAUDE.md#how-to-work
[rules]: ../../CLAUDE.md#rules-of-this-repository
[delivered]: ../../docs/engineering.md#how-code-is-delivered
[review-step]: ../../docs/engineering.md#the-review-step
[process]: ../../docs/engineering.md#process
[commits]: ../../docs/engineering.md#commits
[api]: ../../docs/conventions.md#the-api-contract
[migrations]: ../../docs/conventions.md#migrations-against-the-running-release-adr-081
[dependencies]: ../../docs/conventions.md#dependencies
[tests]: ../../docs/conventions.md#tests
[rules-files]: ../../docs/adr/0087-the-rules-written-down.md#decision--the-pilot-then-the-rest
[seeds]: ../../docs/conventions.md#seeds
[adr-089]: ../../docs/adr/0089-a-briefs-steps-in-a-row.md
[models]: ../../docs/adr/0089-a-briefs-steps-in-a-row.md#amendment-november-2026--each-step-on-the-model-its-work-needs
[model-table]: ../../docs/engineering.md#which-model-runs-a-step
