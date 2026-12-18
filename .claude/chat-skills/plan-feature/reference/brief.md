# A build brief's shape

`tmp/<branch>/brief.md`, which git ignores, is run by `/build-from-brief`
(`.claude/skills/build-from-brief/SKILL.md`), its Claude Code steps in a
row, each in a fresh subagent (ADR-089). The subagent's file,
`.claude/agents/brief-step.md`, holds the rules every brief would
repeat; a brief holds only its decisions and its steps.

1. **The header:** the branch, on a `**Branch:**` line with its name in
   backticks, which `/build-from-brief` checks the checked-out branch
   against; its base commit, the ADR that holds the decisions, and how
   the steps run: `/build-from-brief tmp/<branch>/brief.md from N` for
   Claude Code's, the chat's here, and Bob's by hand.
2. **Read first:** the ADR, the issues it takes (`gh issue view <N>
   --comments`), and the docs sections the steps touch.
3. **This brief's own rules:** what the change is not (no API change,
   no migration; an enum's values in another order in the API document
   are no API change), the verify mode for each kind of commit, the seeds
   (what to add, or why nothing), the manual checks (which, in the same
   commit as what they check), the journeys for the walkthrough panel,
   `/usability-walkthrough panel <journey>`, or why none, the stop rule
   when not 30 minutes, and anything every
   summary must say. The reviews have none: they wait for their
   helpers and for Bob.
4. **The steps:** a table (#, Who, Model, What), then a section per
   step: what it builds, its files, the test that proves it, one commit
   unless it says otherwise. Who is `Claude Code`; `Claude Code, main
   session` for the reviews, which `/build-from-brief` refuses and
   `/review-step` runs; `Chat`, a canvas row among its steps; or `Bob`. Model is `opus`, `sonnet` or
   `haiku` for each Claude Code step, `opus` for the main session's
   reviews too, from `docs/engineering.md`'s "Which model runs a step",
   and a dash for the chat's and Bob's; the loop refuses a run whose
   Claude Code step has none, the reviews' included. A run stops at every
   step not Claude Code's, so a restart or a pull by hand is a step of
   Bob's.
   - Each step names the requirements it meets, from the ADR's
     "Requirements, as confirmed", and each requirement has a step. So
     has every way in the ADR names: a way in that no step names is
     not built.
   - Each row of a feature's interaction table is a browser test, in a
     step on Opus.
   - Dependencies first, and again before the reviews. A day a package
     comes of age is given in UTC, the registry's clock, which is a
     day ahead of Vancouver's in the evening.
   - An inventory first for a change across many screens; it searches
     `check.txt` again for each file it lists.
   - A server step that adds routes runs the coverage specs,
     `server/test/permission-coverage.e2e-spec.ts` and
     `server/test/audit-coverage.e2e-spec.ts`.
   - A list of words made for a person to read marks with …… where a
     page's sentences are skipped, never two sentences side by side as
     if they met: a reviewer reads them as one, and judges words that
     never stood together.
   - The seeds where a feature adds a table or a screen. A feature
     that adds tables has a step of Bob's for the large seed, about
     three hours, before its timed step.
   - A timed step says what must be quiet and names two controls, reads
     the branch does not touch; `main` comes in before the first of
     them, and a fix runner's run is not started beside one. A guard on
     "the widest" or "the largest" says how it is found, or the step
     times whatever it meets first.
   - A rule for what a step may leave is written for the cost's shape,
     not for one cause: a rule that names one cause misses a cost
     that grows another way, as with the square of a code's lots.
   - Before the reviews, a step runs the whole server suite and the
     whole browser suite on one browser, not the feature's specs
     alone, since tests outside them can stand red since an earlier
     step. It commits nothing: the loop runs a step again on Opus only
     when it committed nothing, so a step that commits and then meets
     a red test cannot be run again. What the suites find is mended in
     a step of its own.
   - A step that changes a screen names the browser spec that covers
     it, and runs it: a step runs only the specs it names, and a spec
     nobody named goes stale until the whole suite runs.
   - The reviews, run by `/review-step tmp/<branch>/brief.md <N>`, in two
     prompts: the findings, numbered, to `tmp/<branch>/review.md` with
     nothing fixed; then the same command with the fixes Bob chose after
     the step's number, which end with the whole browser suite on
     Chromium and stop before the full verify; then the
     second review, by a reviewer that did not write the fixes, of the
     files the fixes touched and the riskiest files, which the step
     names; then the last prompt, the chat's: the full verify, the push
     and the pull request.
     The first prompt needs Bob in the session, for `/doctor
     prompt-audit` after `/model opus`: the brief says so, and the step
     asks for it at its start.
   - The as-built last, by the chat; then what is done by hand after
     the merge.
5. **Time and cost:** a table with the columns `#`, `Model`, `Minutes`,
   `At API prices` and `On the plan`, each step's rough time in its
   `Minutes` cell, which the loop's plan reads; the run's total, with what
   the figures rest on; a stop of Bob's where the run is long enough to be
   worth splitting, or where it switches between the two.
6. **Where `/clear` is safe:** after a run stops, once its summary is
   pasted into the chat; never inside a step, nor while a run goes on.
   Every summary is also in `summaries.md` beside the brief, for the
   as-built.

A chat step that patches files the branch has changed starts with Bob
pushing the branch and naming its commit.
