# CLAUDE.md

Guidance for Claude working in this repository, in a session or as the
GitHub reviewer. Short on purpose: the detail lives in the documents
below, and this file says where.

## Where to look

A session that plans or picks up work reads `docs/handoff.md` first:
where the work stands and what is next. A step of a brief reads what
its brief names, and a review what it reviews. The rest is read when
the task touches it:

- `docs/README.md`: Start here, the system on one page and which
  document answers which question.
- `docs/engineering.md`: the working agreements.
- `docs/adr/`: the ADRs, one file each (index: `docs/adr/README.md`), why things are as they are. Read the
  relevant ones before changing anything structural.
- `docs/conventions.md`: naming, code organisation and the API contract.
- `docs/principles.md`: what the product aims for.
- `docs/manual-checks.md`: what a person checks by hand, and the rules
  for keeping it current.
- `docs/rules/`: what the app allows, refuses and works out, by area.
- `.claude/rules/`: the code rules by area, each loaded with its area's files.

## How to work

Five habits, the first four adapted from the guidelines distilled from
Andrej Karpathy's observations on LLM coding pitfalls
(forrestchang/andrej-karpathy-skills), in this repository's terms:

- **Think before coding.** State the assumptions and the reading you
  chose. When two readings would build different things, ask. When a
  simpler way exists, say so. A decision worth keeping becomes an ADR or
  an amendment, as the first commit.
- **Simplicity first.** Build what was asked, with no speculative
  options. What is worth deferring goes under its ADR's *Deferred*, with
  the trigger that would bring it back, rather than half-built.
- **Surgical changes.** Touch what the task needs and match the
  surrounding style; do not reformat or improve neighbouring code. Clean
  up only what the change itself left unused. A chore found on the way
  rides along as its own commit.
- **Goal-driven.** Make done checkable: a test that fails before the
  change and passes after, and `scripts/verify.sh` green. A new rule
  arrives with the test that proves it.
- **Report for a quick read.** Bob reads every report in his second
  language, so it is built to scan: short bullets of one sentence each,
  in the same order every time; the one thing he must act on in bold; an
  arrow for a flow (`fix -> test -> commit`), a small table or diagram to
  compare, and an example or two sentences only where a bullet cannot
  make it clear; a term he may not know said in plain words the first
  time. The last line is `DONE: <why>` or `BLOCKED: <what is needed>`.

## Rules of this repository

- **Commits and pull requests.** Commits are authored
  `Zhenzhong Zhou <bob0823.zhou@gmail.com>`; a commit made with Claude
  Code may carry its `Co-Authored-By` trailer. One pull request per
  feature: the ADR or amendment first, then server, client and docs
  commits. PR descriptions are plain Markdown. Commit messages, pull
  requests, issues and comments name no one, "the maintainer" and never
  a person's name, since the repository is public
  ([`docs/engineering.md`, Commits](docs/engineering.md#commits)).
- **Dependencies.** On every branch, `npm outdated` in `server/` and
  `client/`; the in-range updates at least 7 days old, each package by
  its own publish time, are a commit of their own, at the branch's
  start and again before the reviews
  ([`docs/conventions.md`, Dependencies](docs/conventions.md#dependencies));
  a `/fix-issue` branch takes none ([ADR-089][fix-issue]).
- **Before committing and pushing.** Before each commit,
  `scripts/verify.sh --docs` when it changes only `scripts/` and Markdown
  outside `client/` and `docs/tables/`, and `--quick` for anything else; `scripts/verify.sh`
  in full before each push, but for a branch of that Markdown alone,
  pushed after `--docs`, and a `/fix-issue` branch without Docker, as in
  a cloud session, pushed after `--quick` ([ADR-089][fix-issue]). It
  runs what CI runs, markdown included, but for the checks its header
  leaves to CI, `npm audit` among them
  ([`docs/engineering.md`, Commits](docs/engineering.md#commits)).
- **The API contract (ADR-068).** A response is a declared class in the
  module's `dto/*-response.dto.ts`, projected to exactly its fields:
  never a spread table row, never `select()` of every column, and a raw
  query's rows typed. A write returns the detail its read returns, or as
  its list shows it where there is no read; or 204 when the screen reads
  again anyway (a delete, a state change, a settings section). A write
  over many rows whose message counts what it did returns those counts,
  as `PUT /v1/organization/product-name-language` does. After
  any API change, `npm run api` in `server/`, and commit
  `server/openapi.json` with `client/src/api/`. Never edit those two by
  hand. The e2e suite checks every response against the document.
- **Client types.** Import the generated types from
  `client/src/api/types.gen`. A name screens switch on goes in
  `client/src/lib/api-names.ts`, read from a generated type.
- **Migrations.** `npm run migrate:new -- --name <name>` in `server/`,
  then `npm run migrate:all`, which applies it to the dev, test and e2e
  databases, then `DATABASE_URL=<its URL> npm run migrate` on each volume
  database that exists, which `migrate:all` does not reach. Every step,
  and what to check in the generated SQL, are under
  [Process in `docs/engineering.md`](docs/engineering.md#process).
- **Seeds grow with every feature** (ADR-081). `npm run seed:demo` gains
  what the feature's screens need, so its manual checks and walkthroughs
  start without setup. `npm run seed:volume` gains realistic rows for any
  new table or hot query, timed against ADR-051's budgets (`npm run
  perf:plans`, `npm run perf`). A feature with nothing to add says so in
  its PR.
- **Money and quantities** are decimal strings, never JavaScript numbers
  (ADR-025), and totals come from the server (ADR-055). Calendar days
  are `YYYY-MM-DD` strings (ADR-052).
- **Tenancy.** Every query goes through `TenantDb`; nothing reads across
  organizations (ADR-003).
- **Permissions.** Every route has `@RequirePermissions`, is public, or
  is listed with its reason in `server/test/permission-coverage.e2e-spec.ts`,
  which enforces it: `SELF_SERVICE` for one acting only on the caller's
  own account, `GATED_INSIDE` for one gating each part it returns by that
  part's own permission
  ([`docs/engineering.md`, Server](docs/engineering.md#server)).
- **Refusals** carry a message that says what to do next. One whose
  screen offers a way out, such as a link to the missing setting, also
  carries a snake_case code from `server/src/common/error-codes.ts`, never
  renamed or removed once released; most refusals carry none.
- **Languages.** Every message id exists in `en`, `fr-CA` and `zh-Hans`
  (ADR-054).
- **Audit.** Writes are `@Audited`, or listed in `NOT_AUDITED` with a
  reason; free text stays out of the payload (ADR-018).
- **Mail to a typed address.** A feature that sends email to an address
  a member typed (an invitation today; an invoice emailed to a customer
  later) requires the sender's own address to be confirmed first, as
  ADR-077 does for invitations (`email_unverified`).
- **Manual checks.** A commit that changes what a person sees, or a rule
  they work under, updates `docs/manual-checks.md` in the same commit
  ([`docs/conventions.md`, Tests](docs/conventions.md#tests)).
- **Rules files.** A commit that changes a rule, what the app allows,
  refuses or works out, updates its area's file in `docs/rules/` in the
  same commit, where the area has one (ADR-087;
  [`docs/engineering.md`, Process](docs/engineering.md#process)).
- **Lint autofixes** are committed as a fixup, never restored.

## Skills

- `/code-review`: reviews a branch or pull request against these rules,
  `docs/conventions.md`, `docs/principles.md` and, for a screen,
  `docs/design-language.md`.
- `/usability-walkthrough`: walks a task through the running app as a
  persona and reports what gets in the way; `panel <journey>` walks a
  journey as several personas at once.
- `/production-readiness`: reviews whether the deployed app is ready for
  real users, report only.
- `/build-from-brief`: runs a build brief in `tmp/`, one step as
  `/build-from-brief tmp/<branch>/brief.md <N>` or from N in a row as
  `/build-from-brief tmp/<branch>/brief.md from <N>`, each Claude Code
  step in a `brief-step` subagent on the model its row names (`opus`,
  `sonnet` or `haiku`; the loop itself on the session's model, kept on
  Opus), stopping where a person is needed; only when a prompt names it.
- `/review-step`: runs a brief's review step, the one whose Who is
  `Claude Code, main session`, in this session on Opus, as
  `/review-step tmp/<branch>/brief.md <N>` for the findings and with Bob's
  choices after the number for the fixes; only when a prompt names it.
- `/rules-file`: writes an area's rules files from its code and tests.
- `/triage`: proposes a group, areas or a close for each open issue in
  `tmp/triage.md`, then, with Bob's choices, writes the `gh` commands
  for him to run; only when typed.
- `/fix-issue`: fixes one small issue end to end, in a cloud session or
  on the Mac: checks `main` for a commit that already fixes it, works out
  the files open branches change, and opens a pull request that closes
  it; only when a prompt names it, as `/fix-issue <N>`.
- `.claude/chat-skills/`: the chat's skill, `plan-feature`, uploaded to
  claude.ai (ADR-088). Its uploaded copy also shows in Claude Code's skill
  list, under its plugin's prefix; it is the chat's alone, so Claude Code
  never runs it.

Every feature branch ends with its review step, run by `/review-step`:
which reviews, in what order, and how their findings are chosen is
[`docs/engineering.md`, The review step](docs/engineering.md#the-review-step).
No review finding is fixed until Bob chooses; each fix chosen is its own
commit.

[fix-issue]: docs/adr/0089-a-briefs-steps-in-a-row.md#amendment-november-2026--a-small-issue-fixed-by-fix-issue-n-in-a-cloud-session-or-on-the-mac
