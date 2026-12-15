---
status: accepted
date: 2026-11-30
areas: [auth, invitations, users]
amends: [ADR-011]
---

# ADR-096 — A new password: fifteen characters, and never a leaked or obvious one (amends ADR-011)

## Context

On 29 November 2026 a new account took `123456789101112` as its
password (#725). A new password is checked for its length alone, 12 to
128 characters (`server/src/common/dto/account-rules.ts`). That is half
of what NIST SP 800-63B advises: no rule on symbols, digits or
capitals. The other half was never built, a new password compared with
a list of commonly used, expected or compromised ones, and Open
decisions holds it as "Breached-password rejection".

No ADR held the rule. It lived in that file's comment, in Open
decisions and in one Deferred line of ADR-011, so this ADR is its home.

The standard moved meanwhile. NIST SP 800-63B-4, final since August
2025, says of a password used with no second factor: at least 15
characters; the whole password compared with a blocklist when it is set
or changed, never the words inside it; the reason given when one is
refused, with help choosing a strong one; and no rule on what
characters it holds. This application has no second factor yet (Open
decisions, "A security review before real customers").

A password is set on five routes: registration, a reset, a change on
Your account, a member's invitation accepted (ADR-077) and an
organization's invitation accepted (ADR-078). #725 lists "a user
created" as the fifth and counts the invitations as one. No route
creates a user with a password: `create` in
`server/src/core/users/users.service.ts` is the demo seed's alone, since
ADR-077.

### Requirements, as confirmed

The maintainer confirmed these on 30 November 2026, before drafting,
with the assumptions and what is not included, and answered the
questions 1a to 6a, then 5c in place of 5a. The answers were checked
against NIST's text and against what Django's, Laravel's and Symfony's
validators do, which added C1 to C8, written into the rows they change.
A step is the brief's.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | A new password that appears in known leaks is refused, on the five routes | A server test for each route gets a 400 and finds nothing written, the leak lookup a stand-in | 5, 6 |
| R2 | An obvious one is refused there too, with no network (6a): one character or a short group repeated, a plain run (`123456789101112`), the person's email name, their own name, the organization's name, the product's name, or one of a short list of well-known long passwords | A unit test for each kind, and each passes with the lookup off; a password that only contains one of those words is accepted | 4, 6 |
| R3 | Only five characters of the password's SHA-1 leave the server, padding asked for, the application named in the User-Agent (C4); neither the password nor the five characters is logged | A test reads what the stand-in received; a padded row, whose count is 0, refuses nothing | 5 |
| R4 | When the lookup does not answer within 2 seconds, the password passes with the obvious list still applied (1a); the failure is logged, and reported to the error tracker at most once an hour (C1) | A test with a stand-in that hangs, and one that fails ten times and finds one report | 5 |
| R5 | A setting turns the lookup off (4a), `PASSWORD_LEAK_CHECK`, `hibp` or `off`, `hibp` unless set; the server's start line says which (C5); the tests, the seeds and the commands in `server/src/cli/` never call out | The settings test; `npm run seed:demo` and `npm run seed:volume` pass with no network; the pull request says the seeds add nothing, and why | 5 |
| R6 | The refusal says why, leaked or too easy to guess, and what to do next, in English, French and Chinese, and carries one code; Register, the two invitation pages, Reset password and Change password mark the password field and point it at those words | A browser test for each row of the interaction table; the catalogues' check | 6, 7 |
| R7 | The least length is 15 (2a), one constant on each side, counted in characters as NIST counts them (C6); the hint under the field says so and suggests several unrelated words (C2) | A server test at 14 and at 15, one of them with characters outside the basic plane; a unit test of each form's hint | 4, 7 |
| R8 | A password already set stays, and sign-in asks nothing new (3a) | The sign-in tests pass unchanged, one with a 12-character password set before | 6 |
| R9 | A refused password uses nothing up (C3): the reset link and the invitation's link still work; the lookup is made only once the link, or the session and the current password, is known good (C4) | A test refuses once, then succeeds with the same link; a test with a bad link finds the stand-in never called | 6 |
| R10 | The docs: this ADR, ADR-011's amendment and Open decisions; the handoff; the lessons of 28 to 30 November; a row in the services runbook, the setting in the Render runbook; the manual checks | The docs' verify passes; the index lists ADR-096 | 1, 2, 8, 12 |

Assumptions:

- **A1.** One check, which the five routes call before they hash. No
  new package: Node's own `fetch` and `crypto`. No migration.
- **A2.** The API's shape stays: the refusal is a 400 with a message, as
  the length rule's is. The error codes gain one value, which an older
  tab ignores, so the revision stays 7.
- **A3.** One appearance in the leak list refuses, the default in the
  frameworks read.
- **A4.** The client checks the length alone. Anything a browser
  enforces is passed by a direct request, so the server decides.
- **A5.** The refusal is the form's error with its field marked, the
  pattern #120 built for a wrong current password. No screen gains a
  state the design language has not drawn, so no board is added to the
  canvas.

Not included:

- **N1.** Two-factor sign-in, which stays in Open decisions.
- **N2.** A strength meter.
- **N3.** A copy of the leak list kept by an install that cannot call
  out (Deferred).
- **N4.** #727, #729 and a sale shipped from an expired lot (#333):
  none is this branch's.

### Checked before drafting

Read: `tmp/fix-725-leaked-passwords/check.txt` (the areas auth,
invitations and users; 19 open issues, 12 with their text and
comments), the Deferred lines of those areas' fifteen ADRs, ADR-051's
Watch and Open decisions. The file was searched for this branch, #725
and this ADR as a trigger: #725 alone names them.

- **Fired, and taken here:**
  - **Open decisions' "Breached-password rejection":** decided here.
  - **ADR-011's Deferred line on a limit per email,** which says
    passwords are 12 characters at least and names refusing leaked ones
    as open: amended. Its own trigger has not fired.
- **Not fired, and left:**
  - **#255, #258, #324 and #326:** the handoff builds the four
    together, since each changes the security emails' lines and their
    text parts. #258's two settings are in the file this branch adds
    one to, and its lines are not touched.
  - **#484, #488 and #489:** the invitation's email, the Invite dialog
    and Getting started, none of them the page's password field.
  - **#594, #641, #486 and #543:** no box of theirs names a file this
    branch changes. The language's save on Your account is another
    form.
  - **#598,** Your account's buttons moving while Your access loads:
    the card beside Change password, not the form. It fits the fix
    runner, two files and no choice left open.
  - **#622, #575, #280 and #233:** each waits for its own trigger.
  - **Open decisions' "Registration reveals whether an address is
    registered":** the new refusal comes before the address is read,
    so it tells nothing about one.
  - **ADR-051's Watch:** no line on sign-in, registration or
    invitations.
- **Found while checking:**
  - **A reset uses its link up before it hashes**
    (`resetPassword` in `server/src/core/auth/auth.service.ts`). A
    refusal placed after that would cost the person a new email, which
    R9 forbids.
  - **#725 says "both languages":** every message exists in three
    (ADR-054).
  - **Sign-in has no least length, on purpose**
    (`server/src/core/auth/dto/login.dto.ts`): raising it at the DTO
    would lock out an account whose password is shorter. So 15 touches
    no one already here.
  - **Already met:** no composition rule, 128 as the most, a button
    that shows the password, and `autoComplete` on every password
    field, so a password manager fills them.

## Decision — fifteen characters at least (2a)

`PASSWORD_MIN_LENGTH` is 15 on both sides, the server's in
`server/src/common/dto/account-rules.ts` and the client's mirror in
`client/src/lib/validation.ts`. 128 stays the most, and there is still
no rule on what a password holds. A character is counted as NIST counts
it, one for each Unicode code point.

The password is the only way in, and for that case the standard says 15
and says SHALL. It costs each new person three more characters. The
hint under the field says the number and suggests several unrelated
words, which is the guidance the standard asks for and the easiest way
to reach 15.

## Decision — a leaked password is refused (R1, R3, A3)

The server asks Have I Been Pwned's Pwned Passwords range service
whether the password has appeared in a leak. It sends the first five
characters of the password's SHA-1, asks for a padded answer
(`Add-Padding: true`), names the application in its User-Agent, and
compares the rest of the hash itself. The password never leaves the
server, and five characters of a hash are shared by hundreds of
passwords.
A row of the answer whose count is 0 is padding and refuses nothing;
any other match refuses.

SHA-1 is the service's own format here, never how a password is kept:
that stays argon2id (`server/src/core/auth/password.service.ts`). The
service needs no key, costs nothing and is given no personal detail, so
it is a service in the runbook and not a processor of anyone's data.

## Decision — an obvious one is refused, with no network (R2, 6a)

Before the lookup, and whether it is on or off, the whole password is
compared with what anyone would try first. Case is ignored, and so are
spaces and the digits and marks at its two ends, so `Panivo2026!!` is
read as `panivo`. It is refused when what is left is:

- one character, or a group of up to four, repeated to the end;
- a plain run: digits or letters in order, up or down, the numbers
  counted up and written together (`123456789101112`), or a row of the
  keyboard;
- the part of the person's email before the @, their own name, the
  organization's name, or the product's name in either script;
- one of a short list of well-known passwords of 15 characters or
  more, kept in the repository, its source and licence named in its
  file.

The comparison is with the whole password, never a word inside it
(6a): the standard says so, and "contains" would refuse a long
passphrase that happens to hold the company's name.

## Decision — a lookup that does not answer lets the password through (1a, C1)

The lookup waits 2 seconds. When it fails or runs out of time, the
password passes, the obvious list having been applied already. A
sign-up does not break because another company's service is down.
Django's validator does the same and Laravel's lets the password pass
and reports the failure; Symfony's stops the request unless told not
to.

What that risks is a check that has failed for days with nobody
knowing. So each failure is logged as a warning, and the error tracker
gets a report, through `reportFault`, at most once an hour for each
running server.

## Decision — a setting turns the lookup off (4a, C5)

`PASSWORD_LEAK_CHECK` is `hibp` or `off`, and `hibp` when it is not set,
so production is protected without a step. An install that cannot call
out sets one line and keeps the obvious list. The server's start line
says which it is.

The tests, the seeds and the commands in `server/src/cli/` never call
out: a test replaces the lookup with a stand-in, and the rest run with
it off. The browser tests refuse with an obvious password, which needs
no network.

## Decision — one check, after the cheap refusals and before anything is used up (C3, C4)

The five routes call one function, in this order: the DTO's length;
the link, or the session and the current password, known good; the
obvious list; the lookup; then the hash and the write. A password
refused at either list has changed nothing: the reset link still
works, and so does the invitation's. A request with a bad link never
causes a call to the service.

Registration has no link to check. Where it is by invitation
(ADR-078) the route refuses before any of this; where it is open, the
lookup stands behind the sign-up's own rate limit.

## Decision — the refusal says why, and what to do (R6, C2)

A 400, in the reader's language, one sentence for each reason: the
password has appeared in a known leak, or it is too easy to guess. Each
says to choose a different one, not to change this one a little. Both
carry one code, `password_refused`, so each form marks its password
field and points it at the words, as Change password does for a wrong
current password (#120). The words are settled in the build, in
English, French and Chinese, by the glossary.

## Decision — a password already set is left alone (3a)

The check runs when a password is set or changed, which is when the
standard asks for it. Sign-in checks nothing new, and no one is asked
for a new password. The account that showed the gap changes its
password by hand.

## Decision — how it behaves

| Where | You do | What happens | You land | Back |
| --- | --- | --- | --- | --- |
| Register | Type an obvious or leaked password and press the button | The form's error says why and what to do; the password field is marked and points at it; no account is made | Register, the other fields as typed | Type another password |
| A member's invitation | The same | The same; the invitation is not accepted | The invitation's page, its link still good | Type another password |
| An organization's invitation | The same | The same; no organization is started | The invitation's page, its link still good | Type another password |
| Reset password | The same | The same; the password is not changed | Reset password, its link still good | Type another password, then Sign in |
| Your account, Change password | The same, the current password right | The same; the password is not changed and no device is signed out | Change password, the current password kept | Type another password |
| Any of the five | Type 14 characters and press the button | Nothing is sent; the browser points at the field, and the hint under it gives the least length | The same form | Type more |

Each row is a browser test. No wireflow board is drawn: every row ends
on the form it began on, and each screen's five states are as the
design language's States section has them, the field's Invalid state
among them.

## Considered and not done

- **Refusing while the lookup is down (1b).** Nobody could sign up,
  accept an invitation or reset a password for as long as another
  company's service was unreachable.
- **Staying at 12 until there is a second factor (2b).** The standard
  asks for 15 exactly while there is none.
- **Checking a password at sign-in, now (3b, 3c).** It needs a column
  and a screen, and the standard does not ask for it.
- **The lookup off unless set on (4b).** A production that forgets one
  line would run unprotected and look the same.
- **An amendment to ADR-011 (5a).** #316 changed a rule ADR-011 held.
  This rule it never held, and an amendment would leave it with no
  title in the index.
- **"Contains" (6b).** Against the standard, and against long
  passphrases.
- **A count above one before a leaked password is refused.** A
  password that leaked once is in the lists an attacker tries.
- **A strength meter, or a package that scores a password.** A score is
  a guess; the two lists are facts, and the standard asks for the
  lists.
- **The browser asking the service itself.** It would show the service
  the person's address, and a direct request would pass it by.

## Deferred — each with what brings it in

- **A password already set, checked at sign-in.** Trigger: the ADR for
  two-factor sign-in, or the security review before real customers.
- **A password normalised before it is hashed,** which the standard
  recommends where Unicode is accepted; today it is hashed as typed.
  Passwords already set would need both forms tried. Trigger: a
  password that works on one device and not on another, or the ADR for
  two-factor sign-in.
- **A copy of the leak list, or the service's address as a setting,**
  for an install that cannot call out and needs the check. Trigger: the
  first such install.
- **More help than the hint,** such as a suggested passphrase. Trigger:
  people refused again and again, seen in support.

## Consequences

- **Every route that sets a password calls the one check,** and a test
  lists the routes that take a new password so the next one cannot
  miss it.
- **The server depends on one more outside service,** which may fail
  without breaking anything. The services runbook gains its row, and
  the Render runbook the setting, with a line under "Before real
  customers' data".
- **Code scanning may flag SHA-1 over a password.** It is the lookup's
  format, so the alert is dismissed by hand with that reason, as
  "code scanning alert N" in the pull request.
- **No migration.** `npm run api` adds one value to the error codes;
  the revision stays 7.
- **The seeds add nothing:** their passwords are 15 characters or more
  and are on neither list, and they never call out. The pull request
  says so.
- **Open decisions marks its entry decided,** and ADR-011 is amended.
- **The reviews walk `join` and `set-up`,** the two journeys whose
  forms change.
- **The build order,** each a commit or a few, the brief's steps: (1)
  this ADR, ADR-011's amendment, Open decisions and the handoff; (2)
  the lessons; (3) the dependencies; (4) the length and the obvious
  list; (5) the lookup, the setting, its failure and the start line;
  (6) the five routes, their order and their tests, with `npm run api`;
  (7) the client: the length, the hint, the refusal on each form, the
  three languages and the browser tests; (8) the runbooks and the
  manual checks; (9) the dependencies again; (10) the reviews; (11)
  every browser and the pull request; (12) the as-built.

## Amendment (December 2026) — as built (#767)

The branch, `fix-725-leaked-passwords`, built on 1 December 2026 by
its brief, versions 1 to 3, in the ignored
`tmp/fix-725-leaked-passwords/`, from `main` at 4cb1eaae: 25 commits
at its push (28c95d13), `main` brought in five times, the last at
c244acca, then this as-built, pull request #767. Where building
settled or changed the decisions above:

### The requirements, each marked

| R | Now |
| --- | --- |
| R1 | Met (29d9e003, 4210cd7f): on each of the five routes a leaked password gets a 400 and nothing is written, the lookup a stand-in in every server test |
| R2 | Changed (71ee0080, 4210cd7f, 28c95d13): each kind has a unit test that fails with its kind taken out. The product's name is the one the server knows, `MAIL_FROM`'s, in Latin letters alone (S2a). A name that holds Chinese is compared in pinyin too (S7b). The short list has 72 entries of 15 characters or more, written by hand for this repository |
| R3 | Met (29d9e003): the first five characters of the SHA-1, in capitals, `Add-Padding: true` and `User-Agent: web-app-foundation/<version>`; the log and the report hold neither the address asked nor the error's own message |
| R4 | Met, and wider than written (29d9e003, c5d300dc): the password passes when the service does not answer in 2 seconds, answers anything but 200, or the request fails. Ten failures make one report, and a second an hour later |
| R5 | Met (29d9e003, 3adddcd4): the setting, and the start line. Every server test gets a stand-in; both seeds import `server/src/config/leak-check-off.ts` as their first statement, which a test counts by reading their syntax; the browser tests' server, CI's two jobs and the screenshot run's server start with it off (review 21). No command in `server/src/cli/` starts the application today, and the same test holds the next one to it |
| R6 | Met, and more (4210cd7f, fd269180, 1e690fb9, b15e542e, 92ffeedb): two sentences, one code, `password_refused`. The field is marked, takes focus (review 1) and reads the refusal, then the hint, which keeps its own colour (review 2); the four forms share one `NewPasswordField` (review 9). Six browser tests, one for each row of the table |
| R7 | Changed (71ee0080, fd269180): 15, counted by code points by a validator of the repository's own, `IsLongEnoughPassword`, since class-validator's `MinLength` counts a variation selector as nothing. The API document's least length goes from 12 to 15 on four request bodies, which A2 had not seen (S1a) |
| R8 | Met (4210cd7f): a 12-character password set before signs in, and the lookup is not asked |
| R9 | Met (4210cd7f, 1e9b9f15): the reset link is read without being spent, the password checked, then the link spent; a refusal and then another password with the same link, on the reset and on both invitations. A bad link or a wrong current password never asks the lookup. One condition says a link is live, for every read and every spend (review 10) |
| R10 | Met (d1404e22, 0245ddcd, ba8e66d5, c5d300dc, b97e084d, this as-built): MC-4301 to MC-4303 and MC-R115 rode with the commits that changed what a person sees, steps 4, 6 and 7, not with the runbooks' step. Account's Help says why a new password is refused (review 25) |

### Decided while it was built

- **The API document says 15 (S1a).** `npm run api` writes the least
  length into four request bodies, and the breaking-change check
  calls 12 to 15 breaking. The four lines are accepted in
  `server/openapi-breaking-accepted.txt`, each with its reason: a tab
  open at the deploy still checks 12, sends 12 to 14 characters and is
  refused by the server in words, so it misreads nothing. The revision
  stays 7. A2's "the API's shape stays" is corrected by this.
- **The product's name is `MAIL_FROM`'s (S2a),** the only one the
  server holds. Its name in 中文 is a setting of the static site, which
  the API never reads: "in either script" is corrected, and the name
  in 中文 is deferred below.
- **A name written in Chinese is compared in pinyin too (S7b, review
  5).** The panel's senior, whose name is stored in 汉字, was let
  through with her name in pinyin and her birth date, the password
  such a person would type first on a Latin keyboard. The person's
  and the organization's names are now also compared as the full
  syllables `server/src/common/pinyin.ts` gives: `wangxiulan19580312`
  is refused for 王秀兰. The whole password is still compared, never a
  word inside it, and never the initials or the name reversed.
- **Registration checks the password before it reads the address,**
  so an address already taken, sent with an obvious password, gets the
  400 and not the 409. The decision above left the order open there.
- **How the obvious list reads the decision where it left room:** a
  repeat needs at least two copies of its group; a run is three
  characters or more, its digits going from 9 on to 0, and the
  keyboard's run is its three rows of letters typed in order; a
  password of digits and marks alone is read as its digits, so
  `123456789101112` is refused and 15 digits at random are left to the
  lookup; a name is compared whole, so a family name alone passes.
- **The demo seed's `create` asks the obvious list alone,** with the
  address and the name, through `checkObvious`: it is no route, and
  never calls out. A reset and a change read the account's first
  organization as sign-in does (review 11).
- **A refused password stays in its field,** with everything else
  typed, as #120 keeps a wrong current password; the mark goes at the
  next press.
- **A dev server keeps the lookup on (S6a),** as production has it.
  The walkthrough panel's server asked the service 20 times, and all
  20 answered. `npm run smoke:auth`, which registers through a dev
  server, takes a new password at random on each run (S8a), so it
  never depends on what the service holds that day.
- **The screenshot run is a scripted run (review 21),** so its server
  starts with the lookup off, as the browser tests' does.
- **An empty `PASSWORD_LEAK_CHECK=` stops the server at its start,**
  as an empty `REGISTRATION` does: it is not read as unset.

### Where the build differs in small things

- The password field is listed first in the four request schemas of
  the API document and of the generated types: an order alone, as an
  enum's values in another order are.
- The off file must be a seed's first import: the application reads
  its settings when its module is imported, and setting the
  environment afterwards leaves the lookup on.
- `AbortSignal.timeout` does not follow the tests' faked clock, so the
  test of a lookup that hangs puts the same wait on that clock; the
  code keeps `AbortSignal.timeout(2000)`.
- The User-Agent names the software and its version, not the
  deployment's own name.
- A browser counts a field's least length in UTF-16 units, so it is
  never stricter than the server: 14 characters with an emoji pass
  the browser and get the server's sentence.
- The volume seed hashes its rows through the password service
  directly, outside the routes' test, which no route shares.
- The French and the Chinese of the hint and of the two refusals were
  written with no reviewer, and wait for the fluent review (MC-1405).
- The dependency steps took `@aws-sdk/client-s3` 3.1176.0,
  `@formatjs/cli` 6.23.0, Sentry 11.17.0 and typescript-eslint 8.74.0
  (f38ca592), then `@axe-core/playwright` 4.14.1 (9d2cea6f).
  `@formatjs/cli` 6.23.0 depends on two packages at a beta, kept
  (S4a): it is a development tool, the lock pins each by its checksum,
  neither has an install script, and the two releases after it carry
  the same pair. eslint-plugin-testing-library's hold did not stand:
  it was an exact pin from the day it was added, never a defect.
- About 200 indirect packages of age are behind in the two lock files,
  since a dependency step takes what `npm outdated` names. Left for a
  refresh of its own on `main` (S5a).
- Code scanning alerts 16 and 17, SHA-1 over a password in the
  lookup's file and its test, are dismissed by hand, as the
  Consequences foresaw. The secret scanner finds five "Generic
  Password" matches, the setting's own name and value three times and
  two throwaway test passwords, each marked a false positive by hand.
- The brief's version 3 named `/production-readiness`'s sections by
  their own headings: version 2 had asked for one it does not have.

### The reviews

Five reviews, 32 findings, one a must (21): 15 mended and 5 in part,
in 16 commits (1e690fb9 to 28c95d13); 3, 4 and 7 filed as #764 and 8
as #765, with a comment on #622 for the panel's one major, a first
contact in English for a reader of Chinese alone; 29 done by hand,
the uptime monitor now asking `/api/health/ready`. Left, each with
its reason in the pull request: 6, 15 to 20, 26, 27, 28 and 30. The
panel walked `join`, as the outsider on the first day and the senior
who reads only Chinese, and `set-up`, as the owner who learns fast:
every task was finished at every size, with no blocker. The hint's
"several unrelated words" got all three to a password that was taken.
One reviewer asked the service at least twice from the laptop,
outside the two journeys, which the brief's version 3 had not
allowed.

### Deferred, added — each with what brings it in

- **The product's name in 中文 on the obvious list** (S2a). Trigger:
  the server learns that name for another reason.
- **More of what the panel got through** (review 5): a word with a run
  after it (`barista1234567890`), a group longer than four characters
  repeated (`Priya1985Priya1985`), a common phrase in pinyin with
  digits (`woaini13145201314`), a name's initials, a name reversed.
  The lookup found none of them leaked. Trigger: an account taken
  over by such a password, or the security review before real
  customers.
- **The lookup turned on in one place,** the server's own start,
  rather than off at each entry point (review 18). Trigger: a third
  script that sets a password.
- **One function that checks and then hashes,** so the order is in
  the code and not held by a test alone (review 20). Trigger: the
  next route that sets a password.
- **A second word when the service stays down** (review 30): a
  lasting outage makes one report an hour, which the error tracker
  groups into one issue and one email. Trigger: an outage learnt of
  late.
- **A password under 15 characters refused by the form itself,** not
  by the browser's own bubble (review 3, #764). Trigger: the design
  language's next amendment.

### Found on the way, each filed

- **#764:** the browser's own bubble for a short password, a refusal
  that stays after an edit, and seven patterns the panel met on every
  screen, for the design language.
- **#765:** what the panel found on the journeys' own screens.

### By hand, after the deploy

1. No migration: `npm run migrate:all` is not needed for this merge.
2. Render's log says, at the start:
   `Password leak check on: asks api.pwnedpasswords.com`.
3. On the live site, Account's Change password refuses
   `ilovecoffee12345` as leaked, and nothing changes (MC-4302).
4. An hour later the error tracker holds no report of the password
   leak lookup.

## Amendment (December 2026) — the current password refused (#904)

Decided on 14 December 2026: a reset or a change refuses the account's
current password as the new one, since a reset after a break-in that keeps
it leaves the account where it was. The current password only, no
history; no standard asks for it here, NIST SP 800-63B-4 setting no such
rule. `NewPasswordService.checkFor`, which both call, verifies the new
password against the stored hash after the obvious list and before the
lookup, so a password refused for it is never sent there; its refusal
has a sentence of its own, with the same code. Registration and the two
invitations do not run it, having no password yet. With it, Change
password on Your account shows its way on for a forgotten password under
Current password from the start, rather than only once refused.
