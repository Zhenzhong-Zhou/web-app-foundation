---
name: fix-issue
description: Fix one small issue end to end, in a cloud session or on the Mac, as engineering.md's "Cloud sessions" says. Reads the issue whole, checks main for a commit that already fixes it, stops when it needs a decision or more than a small fix, works out the files open branches change, then fixes it with a test that fails before, verifies, pushes and opens a pull request that closes it. Runs only when a prompt names it, as /fix-issue <N>.
argument-hint: <N> [leave <path> ...]
disable-model-invocation: true
---

# Fix an issue

The chat picks a small issue and the prompt is one line, `/fix-issue
<N>`; this skill holds what the session then does ([ADR-089's
amendment][adr-089]). Its home is [engineering.md, "Cloud
sessions"][delivered]: where the two differ, the home holds. It runs the
same in a cloud session and in Claude Code on the Mac.

## Rules

- **Nothing changed on GitHub but the branch and its pull request.** No
  merge, label, close or comment: those are the maintainer's, each given
  to him as a command in the report.
- **One issue, the smallest change that fixes it.** Past about 20
  minutes on the fix itself, counted from step 6 by the clock, since
  the setup before it can take as long in a cloud session and a session
  cannot feel time pass: `date +%s` when step 6 starts, and again
  after each long command; or more files than the issue
  names, with their tests, `docs/manual-checks.md`, the three catalogues
  and its area's `docs/rules/` file: stop. What is done
  is committed and pushed on its branch, with no pull request, since a
  cloud session's files are gone when it ends, unless its last verify
  did not pass (section 7, the hook's bullet); the report says what is
  left, and the maintainer says whether the pull request opens.
- **Each stop in steps 1 to 4 ends the run with nothing committed,** its
  reason in the last line.

## 1. The arguments

`$ARGUMENTS`: the issue's number, then, if given, `leave` and the paths
to leave alone besides those worked out in step 4. Anything else: stop,
saying so.

## 2. The issue, whole

`gh issue view <N> --comments`, its text and every comment. **Stop** when
it:

- is closed;
- is labelled `later` or `decision`, or its text or a comment leaves a
  choice open (two fixes offered, "decide", "Needs:" a design or an
  ADR): `BLOCKED`, the choice with the options as the issue gives them;
- needs a sweep, a load proof, the large seed or Docker, which stay on
  the Mac's own runs (in a cloud session);
- needs more than a small fix: `BLOCKED`, saying what it would take.

## 3. Already fixed?

1. All of `main`'s history: `git fetch origin main`, with
   `--unshallow` when `git rev-parse --is-shallow-repository` says
   `true`.
2. `git log --oneline -E --grep '#<N>([^0-9]|$)' origin/main`.
3. A commit there that fixes what the issue expects, read against what
   step 2 read and `main`'s code, not one that only names it (a docs
   commit, a handoff): **stop,** `DONE: already fixed by <commit> in #<PR>`, the
   pull request from `gh pr list --state merged --search <commit>`, with
   the command that closes it, for the maintainer:

   ```bash
   gh issue close <N> --reason completed --comment "Fixed in #<PR>: <commit> <what it did>."
   ```

4. Fixed in part: go on with the rest alone, and say which part is done.

## 4. The files to leave alone

Worked out, never guessed:

- **Every open pull request's files:** `gh pr list --state open --limit
  100 --json number,headRefName,files`.
- **Every pushed branch still in work:** `git fetch --prune origin
  '+refs/heads/*:refs/remotes/origin/*'`, so a branch deleted on GitHub
  is gone here too. For each branch but `main`, skipped when `gh pr list
  --state all --head <branch> --json state` shows its pull request
  merged or closed (a branch squashed into `main` is never its
  ancestor), or `git merge-base --is-ancestor origin/<branch>
  origin/main` says `main` holds it; otherwise `git diff --name-only
  origin/main...origin/<branch>`. A branch built on the Mac shows here
  only once it is pushed, which no stop of its run does: one not pushed
  is named by `leave <path>`.
- **The paths after `leave`** in the arguments.

`docs/manual-checks.md` and the catalogues (`client/src/locales/*.json`,
`server/src/i18n/*.json`) are not on the list: branches add their entries
in different places, which merge cleanly, and a rare conflict is settled
as the home says. Two fixes open at once are the exception, each adding
its Regressions entry at the same line, so the next fix starts once the
one before it is merged ([engineering.md][merge]). When the fix needs any other file
on the list, **stop:** `BLOCKED`, naming the file and the branch or pull
request that changes it.

## 5. The Node and the packages

Only now, since steps 2 to 4 need only `git` and `gh`, so a run that
stops there stops in seconds: the Node in `server/.node-version`,
installed and used, since a container may start on an older one, where
the client's tests fail; then `npm ci` in `server/` and `client/`.

## 6. The fix

- **A branch from `origin/main`:** `fix-<N>-<a few words>`, or
  `test-<N>-<a few words>` when the issue asks for tests alone.
- **The change the issue expects,** by `CLAUDE.md` and the rules files
  that load with what it touches. New words in `en`, `fr-CA` and
  `zh-Hans`, by `docs/glossary.md`.
- **A test that fails before:** the fix's own files set aside, never
  its tests: `git diff -- <fix files> > "${TMPDIR:-/tmp}/fix.patch" &&
  git restore -- <fix files>`; the test run, failing; then `git apply
  "${TMPDIR:-/tmp}/fix.patch"` and the test run again, passing. Never
  `git stash`, which would set the new test aside too, so the run before
  proves nothing, and which every working folder of the repository
  shares. For an issue that asks only for tests, the code each test
  covers set aside the same way for one run. Then, before its commit,
  the new or changed test run as `docs/conventions.md`'s "Tests" says: a
  client unit test or a browser test five times, a server end-to-end
  test three times. The summary says each run and its result.
- **A change a person sees:** in `docs/manual-checks.md`, in the same
  commit, a regression check at the top of Regressions, newest first,
  an empty line between entries, numbered one past the highest `MC-R`
  on `main` and in the files of step 4's branches: `git grep -ohE
  'MC-R[0-9]+' origin/main origin/<branch> … -- docs/manual-checks.md |
  sort -V | tail -1`, each of those branches named. Two sessions started
  together can still take one number; `scripts/check-docs.mjs` then fails
  the second on its pull request, which renumbers. And a dated line at
  the end of "Changes to this list", the date
  `TZ=America/Vancouver date +%F`. Nothing a person sees: no check, and
  the pull request says why.
- **The verify** before the push: as [CLAUDE.md's "Before committing
  and pushing"][rules] says, when `docker info` answers, as on the Mac.
  Without Docker, as in a cloud session, `scripts/verify.sh --quick` in
  place of the full run, its ShellCheck and the API and migration checks
  against `main` skipped, which CI runs: the report says so. A proof
  runs only the changed tests.
- **No dependency commit,** against `docs/conventions.md`'s Dependencies
  on purpose: a fix this small stays one commit, and the next branch's
  dependency step takes what is 7 days old.

## 7. The commit, the push and the pull request

- **Staged by path:** `git status`, then `git add <path>` for each file
  the fix changed; never `git add -A` or `git add .`, which would commit
  an untracked file the folder holds, a log or a `.flake-hunt/`.
- **One commit,** authored `Zhenzhong Zhou <bob0823.zhou@gmail.com>`
  (`git commit --author=...`), the session as committer: a subject
  ending `(#<N>)`, a blank line, then why. Then
  `scripts/check-authors.sh origin/main..HEAD`.
- **A commit the pre-commit hook refuses** means the last verify did not
  pass: one honest retry of what failed, then the stop rule. Where the
  hook is set, a stop after a verify that did not pass commits nothing:
  the work stays in the folder, which the fix runner reports as
  `UNFINISHED` with its resume line, and the report says so. A cloud
  session's clone has no hook, so there the stop rule's commit stands as
  written, its subject beginning "Unfinished:" and its message saying
  the verify failed. Never `git commit --no-verify`.
- **The push,** then `git ls-remote origin <branch>`: the clone tracks
  only `main`, so its own "unpushed commits" warning can be false.
- **The pull request,** `gh pr create`, with no label:
  - its title, as the commit's subject;
  - its body: what changed and how it was proved, the regression check
    or why there is none, and any file it left alone;
  - `Closes #<N>`, or `Part of #<N>` when the issue keeps parts for
    later, each named.

## 8. The report

Short bullets: what changed, each proof with its command and result,
the pull request's link, and what it left alone; then, for the
maintainer, that it merges once green from the terminal, `gh pr merge <PR>
--squash --delete-branch`, the pull request's number and not the
issue's, never from the button ([engineering.md][merge]); in a second
working folder on the Mac, after `git -C <folder> switch --detach`,
since git deletes no branch another folder has checked out. The last
line, as every report's ([CLAUDE.md, "How to work"][how-to-work]):
`DONE: <why>` or `BLOCKED: <what is needed>`.

[how-to-work]: ../../../CLAUDE.md#how-to-work
[rules]: ../../../CLAUDE.md#rules-of-this-repository
[merge]: ../../../docs/engineering.md#how-code-is-delivered
[delivered]: ../../../docs/engineering.md#how-code-is-delivered
[adr-089]: ../../../docs/adr/0089-a-briefs-steps-in-a-row.md
