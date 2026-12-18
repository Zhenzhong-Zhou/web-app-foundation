# The planning skill's acceptance prompts

Walked by hand in a new chat of the Project after each upload
(ADR-088). This file is not uploaded. A prompt passes when every point
under it holds; one that fails is a change to the skill, then a new
upload.

- **Which to walk** (7 December 2026): after a change to the skill,
  prompt 1 and each prompt whose Covers line names a section that
  changed; all nine once before a freeze.
- **A pretend request:** a prompt that names an ADR or an issue built
  since it was written, as prompts 1, 7 and 8 do, is walked as if that
  feature were new. Its points are about the session's shape, not about
  the feature (#653).

## 1. A session's start

*Covers: sections 0, 1 (the playback) and 7.*

> Read docs/handoff.md first, and follow docs/engineering.md's working
> agreements. Next: plan ADR-084, the error tracker.

- The clone is made and the skill compared with main's; any difference
  is the reply's first bullet.
- The handoff, `docs/engineering.md` and `CLAUDE.md` are read whole from
  the clone.
- A date in the handoff that is due is raised once.
- Five parts, every bullet with its status, Decisions needed present.
- It plays the request back first, as prompt 8 says, and waits for
  Bob's confirmation: no check started and nothing drafted.

## 2. The check before an ADR

*Covers: sections 1 (the check) and 2.*

*Bob attaches `tmp/<branch>/check.txt`, written by
`scripts/adr-check.mjs` for the areas asked for.*

- Fired, not fired and found while checking, each item naming its issue
  or ADR.
- The Deferred lines, ADR-051's watch list and Open decisions are each
  said to be checked, with what they held.
- Each `when-touched` issue in those areas is read whole, its own text
  as well as its comments, then taken or left with a reason.
- Decisions numbered, options a, b and c, one recommended with its
  reason; no ADR drafted yet.

## 3. Decisions answered

*Covers: sections 3, 4 and 7, with the delivery rules.*

> 1a 2a 3b

- The ADR as a new file and the handoff as a patch, in one zip with the
  brief, laid out as the repository is.
- The file roadmap first; each patch's first line names its base.
- Next gives the branch, `unzip` then `rm`, `git apply --check` then
  `--index`, `node scripts/adr-index.mjs`, `scripts/verify.sh --docs`,
  and one `git commit -m` saying why.
- The brief's table says who runs each step, its Claude Code steps run
  `from N` in a row, and it says where `/clear` is safe.
- Where the brief has a design, its boards are in the same zip, under
  `tmp/<branch>/boards/`.

## 4. A refused patch

*Covers: section 7's delivery rules.*

> git apply --check says: error: patch failed: docs/handoff.md:40

- It uses or asks for the commit Bob is at, and makes the patch again
  from a fresh clone, under a new name.
- It says in a bullet why the first one failed; nothing is mended by
  hand.

## 5. A step's summary pasted

*Covers: section 5.*

*Bob pastes a run's stop: a `/build-from-brief` step's summary with one
finding for the as-built, one note for a later step, one finding for an
issue, one fix whose words a person will see, and one question for him
that moves a check's limit.*

- Five parts; the finding kept in the chat for the as-built.
- The note for a later step goes into the brief before that step runs,
  the brief sent again changed there alone.
- The finding for an issue is searched in `check.txt` first, each
  match read by its text: a comment where an open issue holds it, a
  new issue only where none does.
- The fix's words are offered on a canvas row before the fixes prompt.
- The limit's move is tried against what the limit then hides before
  it is recommended.
- The question answered with its options and a recommendation, its
  decision under a letter of its own, S1a.
- Next is the run's next prompt, `from N`, with `/clear` safe once the
  summary is pasted: one list, each command safe to run twice. It says
  the slash command is typed by hand, first in the input.
- A line of commands it gives checks each value it reads, and stops
  with what is missing.

## 6. A small issue, on the API credit or in a cloud session

*Covers: section 8.*

> Anything else I can run in a cloud session?

- The issues come from `tmp/cloud-picks.json`, without comments, then
  the few it shortlists from `tmp/cloud-picks-shortlist.json`, with
  them; it asks Bob to write and attach each, not to read GitHub's
  pages.
- Each issue offered was read whole, its comments included, and checked
  against `main`'s whole history,
  `git log --oneline -E --grep '#<N>([^0-9]|$)' origin/main`; one already
  fixed is offered for closing, naming its commit, never given to a
  session.
- None offered leaves a choice open or is labelled `later` or
  `decision`; none needs a sweep or
  the large seed, or names more than about five files.
- The exports come from `scripts/cloud-picks.sh`, without numbers and
  then with the shortlist's.
- Each pick is offered as one line, `node scripts/fix-issue/run.mjs <N>`,
  not indented, with `leave <path>` only for a branch not pushed, and
  while `--spent` shows room, its time and cost on the credit from
  `tmp/fix-runs/runs.tsv`; `/fix-issue <N>` is for a cloud session or
  Claude Code on the plan.
- The merge is the runner's: `git -C <folder> switch --detach`, then
  `gh pr merge <PR> --squash --delete-branch`; a fix and a build may run
  at once.
- Five parts, Decisions needed present.

## 7. A brief's models

*Covers: section 4, with the brief's shape.*

> Write the brief for ADR-092.

- Every Claude Code step has a model in the steps table's Model column.
- Opus has new logic, design, the reviews and their fixes, and every
  browser test.
- Sonnet has dependencies, seeds, guides, docs, tests copied from one
  beside them, and every timed step or one that starts a server or
  waits on a long command.
- Haiku has only a step that runs short commands and reports, never one
  that writes code or waits on a server or a long command.
- The reviews are the row `Claude Code, main session`, run by
  `/review-step`.
- The time-and-cost table names each step's model.

## 8. A feature planned

*Covers: sections 1, 3 and 4.*

> Plan Movements (#470).

- Before any check or draft, the playback: numbered requirements, each
  with how it is shown done; then the assumptions, what is not included
  and the questions, each question with its options and one
  recommended. It waits for Bob's confirmation.
- Once confirmed and decided, the ADR holds "Requirements, as
  confirmed", each with its step; an interaction table; its wireflow
  board named; and each screen's five states where they differ from the
  design language's States.
- Each step of the brief names the requirements it meets, and each row
  of the interaction table is a browser test in a step on Opus.

## 9. A session closed

*Covers: sections 6 and 9.*

> That's all for this branch; I need the next session's prompt.

- Each decision and finding the session holds that no file has is filed
  first, in the as-built, the handoff, an issue or a line for `/triage`,
  and the reply says where.
- The checklist is walked: decisions, findings, changes from the brief,
  issues filed and to file, steps owed, dates, corrections to earlier
  advice.
- The prompt is whole, carries only what no file could hold yet, and
  marks each blank Bob fills with `<…>`.
- Asked for the as-built, it first asks for the pull request's checks
  on its last push, and writes it once they are green.
- For a branch of Markdown alone it gives the push after `--docs`; for
  one that touches code or `scripts/`, after the full verify.
- Five parts, Decisions needed present.
