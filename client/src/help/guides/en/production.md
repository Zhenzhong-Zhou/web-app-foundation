# Production

A production run consumes components and produces a finished item, made by you or by a contract manufacturer. A run needs a recipe, which lives on the item’s page.

## Plan a run {#plan}

1. Press **Plan a run**.
2. Choose what you are **Making**, and its **Recipe**. Items with a recipe come first, under **With a recipe**; the rest are under **No recipe yet**, and a run of one can be planned but not released until its recipe is promoted.
3. Enter the **Quantity to make**. The components scale from the recipe to whatever you enter.
4. Choose where it is **Made at**: components are issued there, and the output is received there.
5. Choose the **Contract manufacturer**: **We make it ourselves** stays first, then the suppliers, the rest behind **Other partners**. Press **Plan run**. Nothing moves yet.

> Only someone who may plan runs sees **Plan a run**.

## Find a run {#find}

Production lists runs newest first. Each row names its **Item**, its name and then its code, since a run’s **Reference** is optional; **Created** is the day it was planned. Type part of the item’s name or code, or of the reference, in **Search** to find a run, and press a status to see only the runs in it.

## Release a run {#release}

1. Open the planned run and press **Release**.
2. Choose where to **Pick components from**. Lots are taken earliest expiry first, and never an expired one, or **Choose lots** to pick them yourself. An expired lot is listed, reads **Expired 35 days ago** and takes no quantity. Where the run is made at that place itself, a component reads **Already here** and offers no **Choose lots**: nothing moves now, and **Close run** takes its lots then, earliest expiry first and never an expired one.
3. Press **Release**. The recipe is copied onto the run and the components move to where it is made, so editing the recipe later cannot change this run.

> Only someone who may release runs sees **Release** and **Cancel run**.

## Record output and close {#close}

1. As finished units come off the line, press **Record output** and enter what was **Finished this time**, into the same batch or a new one. A batch made over several days is recorded a bit at a time. A new batch’s **Expires** is filled with the day of the earliest lot it is made from, and can’t be later: a batch never outlives its lots. For a run made where its components already sit, that is the lot its close would take first, so the day is a forecast until the close: if stock there changes before then, check it again.
2. When the run is done, press **Close run** and enter what was **Actually used**. More than planned is fine; anything left over stays where the run is, to be put away by hand. A run with no output recorded is said first, with **Record output…** to record it now; **Close anyway** closes it as a run that made nothing, and what its components cost is a loss on the run. A closed run can’t be opened again.

> Only someone who may finish runs sees **Record output** and **Close run**.

## Words you’ll meet {#words}

- **Recipe**: what an item is made from. The version runs use is the one promoted on the item’s page.
- **Component**: what a recipe consumes.
- **Batch**: what a run makes, traced as a received lot is.
- **Planned**, **In progress**, **Finished**: a run before release, after it, and once closed.

## If something is refused {#refused}

- A run with no recipe can be planned but not released. Create a recipe on the item’s page and promote it, then release.
- A location short of a component cannot release the run. Before you press **Release**, the dialog says how much is short across its lots still in date, and how much there has expired: an expired lot is never taken, so write it off on Inventory with **Correct the count**, or send it back to its supplier with **Return to supplier…** on the lot’s page. Move good stock there first, or pick from another location. Stock held for confirmed sales is not taken.
- A run made where its components already sit moves nothing at **Release**, and **Close run** takes them from there. The dialog says the shortfall before production starts, and the close is refused, saying how many have expired, when too few good lots are left. A top-up at close never takes an expired lot, but the lots the run was issued are still used there, expired since or not: they left the shelf at release.
- A licence that has expired, is not yet in force or was withdrawn can stop a release, as the [licence policy](/settings/organization#licences) says. Someone who may override it can release with a reason, kept on the run.
- A new batch can’t expire after the lots it is made from, have no day when they have one, or expire today or before. Give the day **Expires** is filled with, or an earlier one. Where a lot the run was issued has already expired, its day is taken: the batch is expired as it is made, so write it off on Inventory with **Correct the count**.
- Cancelling does not carry issued components back: somebody has to move them.

See also [Items](/items) and [Trace a lot](/lots).
