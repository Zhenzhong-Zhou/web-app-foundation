# Inventory

Inventory shows what you have and where: a row for each code, opening to the places it is in and the lots at each. From here you receive stock that came without an order, move it, and correct a count. Its second tab, **Reorder**, says which items run short, and buys or makes them. Its third, [**Count sheets**](/inventory#count), counts a whole place at once.

## Read the stock {#stock}

On **Stock**, each row is a code, the code on a variant’s label, so an item that comes in three sizes has three rows. It lists every code with stock on hand, wanted by a confirmed sale, coming, or watched by a reorder point; **Show emptied** adds the rest. It reads fifty rows at a time, and **Show 50 more** adds the next fifty. A line says how many it shows: “31 codes”, or “Showing 50 of 312 codes” while there are more. Back from an item, a place or a lot returns the list as you left it, with every row you had shown, its opened places and lots, and the row you left from in focus.

- The name first, its code under it in grey, and its type. Press the name, or the row, to open the item’s page.
- **Where**: how many places hold it, such as “2 places”. Press it to open the places, and a place’s lots to open them: the lots that expire first on top, the expired above them, a lot with no expiry last. A lot’s code opens its trace.
- **On hand**: every unit at every place, usable or not. What is not usable is said under it, such as “12 not usable”: expired, issued to a run, at a place not available, lent, or on consignment. Goods lent or on consignment sit at a place that reads “With” whoever holds them, each record a link beneath it, and their row has no actions, only a line naming the record to take them back on, a link to it. See [Lent and borrowed](/lent-records#lend).
- **Free**: what you can still promise, usable stock less what is held, never below 0. What confirmed orders want beyond it is said under it, such as “20 short”; press it to see the orders waiting.
- **Held**: kept for confirmed sales, the earliest confirmed first.
- **Coming**: what confirmed purchases and released runs still have to bring, with the soonest day.
- **Status**: **Low**, **Out** or **Enough**, with “10 left · reorder at 36” under it for a code with a reorder point. Press the line to see where the code stands.
- **Expires first**: the soonest expiry of the usable stock, or “all expired” where every unit on hand has expired; “—” where nothing expires.
- **Actions**: the row’s actions, below.

Below 600 px each code is a card with **On hand** and **Free**, saying under them why Free is less, such as “12 not usable: expired” and “30 held”, and **Filters** holds what the screen has no room for. From 600 to 899 px **Held** and **Coming** leave the table.

> Someone who may not see locations reads “3 lots” in place of the places, opens the lots alone, and has no **Location** list.

## Find stock {#find}

- The quick filters, on a row of their own above the search (on a phone, in **Filters**), show only what they name, each with its count and what it counts, such as **Low stock · 4 codes**: **Low stock** (the out ones too), **Out**, **Expiring soon** (the expired ones too), **Expired** and **Waiting for a cost**. A count is the rows the filter shows, with the other filters on, so press one and the list is that long.
- **Type**, **Category** and **Location** narrow the list, and **Search items, codes or lots** finds a code, an item’s name, or a lot’s code or its supplier’s lot. A message says when nothing matches, with **Show all stock**.
- Press **On hand** or **Expires first** at the head of a column to sort by it, and again to reverse; the name is the default. A code with nothing to expire comes last either way. Free is not a sort.
- Choose a place under **Location** and the list shows what is there: **On hand here**, **Lots here** and **Expires first here** are that place’s, while **Free, every place** and **Held, every place** count every place, since a sale holds an item, not a shelf. A lot’s code searched with a place chosen finds that lot at that place only.
- Every filter, the group and the sort are in the address, so a reload and Back keep them. **Export** writes the rows the list shows, with its filters, in the screen’s words and your language.

## Group by lot {#lots}

Choosing **Lot** under **Group by** turns the list into one row for each lot at each place: the lot that expires first on top, the expired above it, a lot’s places together, and each saying “1 of 2 places” so its rows read as one lot. Press **Item**, **Location** or **Quantity** at the head of a column to sort by it instead, again to reverse it; **Expires** puts it back. Its filters are **Low stock**, **Expiring soon**, **Expired**, **Waiting for a cost** and **Details to add**, the lots whose expiry or supplier’s lot is still to add; there is no **Out**, since an item that is out has no lots, and choosing it says “Items that are out have no lots.” with **Group by Item** to go back. A lot whose expiry is not known yet reads **Expiry to add** wherever its expiry shows, and stays usable: it is never counted expired or expiring. A lot made here reads **Supplier’s lot to add** under its code until the supplier’s lot is given.

Home’s **Expiring soon** opens this view, soonest first, the expired on top, and counts these rows.

## Receive stock {#receive}

1. Press **Receive stock**.
2. Choose the item. When it is still to come on a purchase, Inventory first asks **Which delivery is this?**, listing each order with what is still to come and when: choose its order, and press **Continue**; that order’s own **Receive** opens with what is still to come filled in. Choose **Not on an order** for stock that came without one, and carry on here.
3. Say **Why is there no order?**: **Opening stock**, **Returned**, **A sample** or **Other**, with a note if you like; whom it came from goes under **From**, which puts the customers first for **Returned**, the suppliers first for any other reason, and the rest behind **Other partners**. Stock found in a count is no receipt: **Found in a count** opens **Correct the count** with the item and the place.
4. Choose the location it goes **Into**. Only locations that hold stock directly are listed.
5. Type the quantity, in the item’s unit.
6. For an item tracked by lot, type the lot number as printed on the box; under it the field says whether it is one of the item’s lots, which this adds to, or a new lot. With no lot on the box, press **Make a code for us**: the code is made when you save, and the message names it, to write on the delivery, with **Copy code**. For a new lot, choose when it **Expires**: **On a date**, **Not known yet** or **Doesn’t expire**, starting as the item’s last lot had it, or on **Not known yet** for a code made for us. The supplier’s lot of a code made here can be given then or later, in **Edit lot details…**. For an item that does not track lots, a line under it says no lot is asked; for someone who may start tracking, the line ends with **Start tracking lots…**, which asks its question over the dialog, and once it starts the lot fields show, what you typed kept. The item’s **Actions** on **Stock**, the line under **By place and lot** on its page, and its **Variants** table offer it too: see [Start tracking lots](/items#tracking).
7. Press **Receive**.

Goods a supplier sends against a purchase are received on its order, so the order closes and the stock is counted once: here by choosing it, or on [Orders](/orders). Stock received here has no cost until one is set on [Stock value](/costs); **Waiting for a cost** lists it.

## Move, ship or correct {#move}

Each row has **Actions**, by what the row is:

- An item’s row: **Move…**, **Ship out…**, **Send sample…** and **Correct the count…**; **Receive stock…**, with the item filled in; **Movements** and **Change reorder point…**; and, for an item that doesn’t track lots yet, **Start tracking lots…** (see [Start tracking lots](/items#tracking)). When the item is one lot at one place, the first four act on it straight. With more, the menu says a lot comes next, and the row opens to its lots under “Choose the lot to move”, each lot with its own Actions. With nothing on hand, Move, Ship out and Send sample are greyed, with why beneath; Correct the count opens its emptied places and lots; an item never stocked there says to receive it first.
- A place’s row: its name, a link to everything that moved there, every item’s; its **Movements** there, **Lend…**, and **Count this place…**, which opens [New count sheet](/inventory#count) with the place filled in.
- A lot’s row: **Move…**, **Ship out…**, **Send sample…** and **Correct the count…**; **Move to another lot…**, **Edit lot details…** and **Trace lot**; **Movements**; and **Lend…**. An emptied lot says when it was emptied.

What each does:

- **Move…**: to another location, such as from the dock to a shelf.
- **Lend…**: goods that go to a customer, a show or a repair shop for a while and are owed back. They stay yours, in On hand and Stock value. See [Lent and borrowed](/lent-records#lend).
- **Ship out…**: stock that leaves with no order. A customer’s goods ship from their sale on Orders.
- **Send sample…**: a hand-out, with whom it was given to (the customers are listed first), so a recall can find it.
- **Correct the count…**: how many more or fewer the shelf has than recorded, why, and what happened.
- **Count it in…**, ending an item’s opened places and lots under “Found some where it has never been?”: stock found at a place, or in a lot, the item has never had. Choose the location and, for an item tracked by lot, **One of its lots** or **A new lot**, its number as printed on the box and one the item does not have yet. What you count in waits for a cost on [Stock value](/costs) in a new lot, for an item with no cost yet, and while any of the stock it joins still waits for one.
- **Move to another lot…**: part of a lot at one place into another lot of the same item, one it has or a new one, typed or made for us, with a note saying why. A new lot starts with the first lot’s expiry and supplier’s lot, to change where it really is another run. The movement counts in neither In nor Out, and the cost goes with the stock: a cost given later to a delivery follows any of it moved to another lot, and stock that still waits for a cost waits in the new lot too. The lot’s trace follows it, so a recall of the first lot reaches whoever received the second.
- **Edit lot details…**: the supplier’s lot, added when it is known, and **Expires**, moved between **On a date**, **Not known yet** and **Doesn’t expire**. A code printed on the boxes is greyed; someone who may mark it ticks **We made this code up; nothing printed it** when nothing printed it, so the code can be corrected and the supplier’s lot added. Once saved it stays marked, in the Activity log. It is also a button on the lot’s own page.
- **Trace lot** and **Movements**: where the lot went, and its movements.
- **Return to supplier…**: goods going back to the supplier they came from, on an item’s row or a lot’s, for whoever may change orders. It raises a supplier return and moves nothing; the goods leave when it is shipped back, and the supplier, the purchase and the credit follow them, which **Ship out…** does not know. An open return does not hold its goods: they can still be picked for a sale until it is shipped back, so move them to a place marked not available to set them apart. See [Returns](/return-authorizations#supplier).
- **Change reorder point…**: the item’s reorder point, below.

> Everyone who may see stock sees **Movements** and **Trace lot**. Only someone who may move stock sees **Receive stock** and what changes stock, only someone who may correct counts sees **Correct the count…**, **Count it in…** and **Count this place…**, and only someone who may change orders sees **Return to supplier…**.

## Count a place {#count}

Inventory's third tab, **Count sheets**, lists them. A count sheet lists what one place holds, so you count it line by line and every difference is corrected in one go, with a record of who counted it and what it held. Count when nothing is being received or shipped there: a line whose stock moves during the count has to be counted again.

1. Press **New count sheet…**, choose the **Place to count** and press **Start counting**. It may be one shelf, or a place with places inside, which takes every shelf under it. The sheet lists each item and lot on hand there, under a number such as CNT-000001. From Stock, open an item to its places: **Count this place…** in a place’s **Actions** opens the same dialog with that place chosen.
2. Type each count and leave the field: it is saved, with **Saved** and its time. The book quantity, what the records say, is not shown while you count.
3. Press **Finish counting**. The counts are then closed, and the sheet goes to review.
4. At review, read **Book**, **Counted** and **Difference**. To send lines back, tick them and press **Count again…**; to write the corrections, press **Submit count**.

- An empty line is Not counted, never zero. It writes nothing and keeps its recorded quantity. Where there is none, type 0. Finish counting and Submit name the lines not counted before they go on.
- Found something the sheet does not list? Press **Add a line: something else is here…** under the last line, then choose the item, one of its lots where it tracks lots, and the shelf where there are several. Its book is zero, so what you count is corrected as Found. A lot the item does not have yet goes in by **Count it in…** on Stock, and an item listed at that shelf already is counted on its own line.
- What review can do: send lines back to be counted again, submit the sheet, or cancel it. A line sent back is counted blind again, and the other lines cannot be typed.
- What review cannot do: change a count. A line whose stock moved since it was listed is marked **Moved since listed**, and **Submit count** is greyed until it is counted again.
- Where your organization set [a tolerance](/settings/organization#count-sheets), a line whose count is further off its book than that reads **Past the tolerance**, and **Submit count** is greyed until it has been counted again once. A line sent back keeps its first count: review, the submitted sheet and its CSV show both.
- **Why**, at review, says what each difference is corrected as: Miscount for less than the book and Found for more. **Change why…** makes it Damaged, Expired or Lost, for example, with a note. The correction in [Movements](/movements), the submitted sheet and its CSV keep both. A line sent back loses them, since it is counted again.
- **Submit count** writes a correction for each line whose count differs, all of them or none. The sheet never changes afterwards and cannot be undone: correct a wrong count with a new sheet, or with **Correct the count…**.
- **Accuracy**, on a submitted sheet, is the lines that match out of the lines counted. Lines not counted are left out, and it is rounded down, so it reads 100% only when every line counted matches.
- **Print** opens the sheet as a PDF, and **Download PDF** saves it. Before it is submitted it is a paper to count on: a line to write each count on, and no book quantity, whoever prints it. Write the counts by hand, then type them on the sheet. Once submitted it is the record to file: book, counted, difference and result, who counted and who submitted. A cancelled sheet has nothing to print.
- A submitted sheet downloads with **Download CSV**, and its **Its 2 movements** opens [Movements](/movements) with its corrections alone.
- Where your organization chose that [someone who did not count it submits a sheet](/settings/organization#count-sheets), **Submit count** is greyed for whoever counted a line on it: ask a colleague who may correct counts.
- Before it is submitted, **More**, **Cancel count sheet** gives it up: nothing is written, and its number is not used again.

A place is refused, with what to do next, while an open sheet covers it, itself or a place above or under it; with nothing on hand; with more than 500 lines; with a retired place under it that still holds stock; and where the place itself is retired. Goods lent or on consignment are not counted on a sheet.

> Everyone who may see stock sees count sheets. Typing counts and finishing the count is for someone who may move stock. Only someone who may correct counts starts a sheet, sees the book quantity at review, sends lines back, submits or cancels.

## What each count counts {#counts}

A number on a filter or a tile counts one kind of thing, says which beside it, such as **Low stock · 4 codes** or **Expiring soon · 2 lots**, and the kind is the same wherever you meet it.

- **Stock**, by item, counts codes: a **Low stock** count of 4 is four codes, wherever they sit.
- **Stock**, by lot, counts lots at each place: a lot in two places is two rows and counts twice.
- **Reorder**, and Home’s **Low stock**, count codes, so an item with three codes under their points counts three.
- Home’s **Expiring soon** counts lots at each place, the rows of the Lot view.
- **Items** counts items: its **Low stock** counts an item once, however many of its codes are low, and its badge says “Low · 1 of 3 codes”. See [Items](/items#rows).

## Reorder points {#reorder-points}

A reorder point is the level below which an item is running short: below it, the item shows as low here, on Home and in the bell, with what to order. An item with no point is never low.

1. On **Reorder**, press **Add reorder point**, or choose **Change reorder point…** in an item’s **Actions** on **Stock**.
2. Choose the item, and whether it is **Bought** or **Made**. Made is chosen for you when the item has an active recipe.
3. Type the **Reorder point**, in the item’s unit, and choose how much to order.
4. **Today** shows where the item stands now and after the suggested order. Press **Add reorder point**, or **Save** when editing.

Goods lent or on consignment are on hand but not usable, so an item may turn low while they are out: its row says how many it left out as lent, and when the first is due back, and how many as on consignment.

Each row’s actions offer **Edit reorder point**, **Stock of the item** and **Remove reorder point**, which changes neither its stock nor its orders. A discontinued item keeps its point and is never low.

> Everyone who may see stock sees the list. Only someone who may set reorder points sees **Add reorder point**, **Change reorder point…** and each row’s actions: at first the Owner alone, until a role gives it.

## Where an item stands {#position}

What an item has **Left** = usable + coming − still needed: stock at locations marked available, less expired lots and what was issued to runs; plus confirmed purchase orders and released runs still to come; less confirmed sales still to ship. So a purchase order already raised does not raise another. Said in a line it is “10 left · reorder at 36”, and a press on it opens the item’s page at [Where it stands](/items#stands), which lists what makes each figure up.

An item is **Low** below its point, **Out** at zero or less, and **Enough** otherwise. A line under the list says how many codes it shows, such as “4 codes”. The list opens with the most to order first; press **Status** to put the furthest below their point first instead, or on a phone choose **Low first** under **Sort**. **Low stock** shows the out ones too. Open a row with “Who waits · 2 orders”, which says how many orders wait for it, to see what makes up what is left, late orders marked; on a phone, where each item is a card, press the line saying how many are left, which opens the item’s stock.

## How much to order {#how-much}

- **Just enough**: the shortfall, back to the point.
- **A fixed quantity**: in whole multiples, as a supplier sells in cases. Short by 1,500, with 1,000 at a time, it suggests 2 × 1,000.
- **Up to a maximum**: fills it to a level above the point.

Draft purchase orders and runs show as **In draft**. They are not counted as coming, since a draft may never be sent, but they are taken off the **Suggested order**. A low item its drafts cover reads **In a draft already** beside its box, so nobody orders it twice.

## Order or make what is low {#order}

- **Bought**: press **Buy** and its quantity on the row, or tick several rows and press **Buy 2 items on one purchase order** in the bar that appears. A new purchase opens with a line for each at its suggested order. Choose the **Supplier**, check the quantities and prices, and press **Raise as draft**.
- **Made**: **Make** and its quantity on its row opens a run with its active recipe, the suggested order and what it uses.

Nothing is saved until you create it, and what you create shows on the row at once. When an item falls below its point, the next hourly check tells whoever can act on it in the bell, once until it recovers: those who may raise orders for a bought item, those who may plan runs for a made one.

> Only someone who may raise orders can choose rows, and only someone who may plan runs sees **Make**.

## Words you’ll meet {#words}

- **Held**: kept for a confirmed sale.
- **Free**: stock that can be promised, sampled or used in production.
- **Not available**: a location whose stock is not for sending, such as a bin of returns waiting to be checked, or of goods waiting to go back to a supplier.
- **Expiring soon**: a lot that expires within the days your organization has set.
- **Expiry to add**: a lot whose expiry is not known yet. It stays usable, and is never counted expired or expiring.
- **Expired**: a lot past its expiry day. As a filter, the list shows only these, the soonest first, until you remove it.

## If something is refused {#refused}

- Stock goes only into a location with nothing inside it. Choose one of the places inside it.
- Nothing is sent from a location marked not available. Move the stock to an available location first.
- Stock held for a confirmed sale cannot be taken for anything else. Ship it on that sale, or take only what is free.
- Expired stock, or stock issued to a run, is on the shelf but holds nothing for anyone. Taking it when another order needs the usable stock is refused, saying how many are expired or issued, with a link to the item’s page, where its places show which.
- A lot code printed on the boxes cannot be renamed. Move the stock to the correct lot instead.
- Goods lent or on consignment sit at a place made for their holder, and move only on their record: Move, Ship out and the rest refuse that place, and a move to another lot there says to take them back first.
- A move to another lot needs a note, and a lot of the same item other than the one it leaves. The refusal says which.
- An item has one reorder point at most. Edit the one it has: the refusal links to it.
- A reorder point and its quantities are above zero, and a maximum is above the point.

See also [Movements](/movements), [Trace a lot](/lots#trace), [Orders](/orders#raise) and [Production](/production#plan).
