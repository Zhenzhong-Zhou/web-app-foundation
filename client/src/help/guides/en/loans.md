# Lent and borrowed

Lent and borrowed has two tabs. **Lent** is for your goods that are with someone else for a while, to try, for a show or for repair, and the day each is expected back. **Borrowed** is for someone else’s goods kept here, which never enter your stock. Each lists what is late first, the longest late at the top.

## Lend goods {#lend}

A lent record says who holds the goods, why, and which items and how many. It is raised first and nothing moves: the shelves and lots are chosen at hand-over, below.

1. Press **Lend…** on Lent and borrowed. In [Inventory](/inventory), **Lend…** is in the Actions of a place’s or a lot’s row, and on a lot’s page, with the item filled in.
2. Under **Held by**, choose **A customer or supplier** and pick them under **Customer or supplier**, or **Our own people, at a show or on the road** and say **Who and where**, in your words, such as “Maria, sales car”.
3. Choose why: **To try or use**, **For a show**, **For repair** or **Other**, which needs a note.
4. Choose the day under **Expected back**, and add a **Contact**, **Their reference**, such as a repair shop’s ticket, and a note if you want them.
5. Add each item and how many. The list of items says beside each how many are on hand at your places, usable or not, never what is with others; items with none come after the rest in grey, and can still be chosen. **Free now** beside the item chosen says how much is free, and one grey line under it says how many more are on hand but not usable, expired or at a place not available; asking for more is one amber line and never a refusal, since what is on the shelf at hand-over decides. An item is on a record once.
6. Press **Raise**. The record reads **To hand over**, with a number of its own, LN-000001 by default. Stock and every count are as they were.

To lend and hand over at once, press **Raise and hand over now** in place of **Raise**: the dialog goes on to Hand over, below, and one save raises the record and hands it over. Cancel there goes back to the record’s fields as you left them. If the hand-over is refused, nothing is raised.

A retired partner is not offered, and a day already past is refused. While the record is **To hand over**, **Edit** changes it and **Cancel record**, which asks first, leaves it on record marked **Cancelled**. Once handed over, it changes by **Move the day…** and **Take back…**, below.

> Only someone who may move stock sees **Lend…**, **Hand over…**, **Take back…** and **Move the day…**; each says whom to ask when you may not. Someone who may only see stock sees the records and prints them.

## Hand over {#hand-over}

1. Open the record and press **Hand over…**. **Take from** lists only the places that hold some of the record, as Ship from does for a sale, and one grey line says how many others hold none. First the places the lots can be proposed from, each with how much of each item it can hand over: the one that hands over the most comes first and is chosen already, marked “hands over the most”; of two that hand over as much, the shelf before its site. A site is listed as “whole site” where two or more places inside it hold some: choose it, then **Choose the lots by hand**, to split a line across its shelves. Last, under **By hand only**, the places whose goods can leave only by hand: an expired lot, such as goods kept for display, a lot that does not last until the day expected back, or a place not available, read “(not available)”. These are never chosen for you; choosing one opens **Choose the lots by hand** at once. Where only such places hold the goods, none is chosen and one grey line says so. Where no place holds any, the dialog says so and Hand over is off. One hand-over takes from one site. For goods at two sites, move them to one site first, or lend what this site holds and raise a second record for the rest.
2. Each line proposes its lots and shelves, earliest expiry first, as Ship does. An expired lot is never proposed, nor one that expires before the day expected back, and each is named with why. Where too few lots last until then, the line is proposed short and says how many last; Hand over is refused until the rest is chosen by hand.
3. Press **Choose the lots by hand** to take any lot from any place, an expired one included, to send it for repair or to be checked. A lot chosen by hand that expires before the day expected back is one amber line, and the record’s line says **Expires before it is due back** afterwards. It still goes.
4. Type **Received by**, the name signed on the paper, and press **Hand over**. **Change** beside it corrects the name later.

Hand over is once and whole. It is refused where the shelf holds less, or where the goods are held for a confirmed sale or issued to a run, naming the item, how many can go and what is in the way.

Each lot moves from its shelf to a place made for whoever holds the goods, read “With” the partner’s name, or “With our own people”, and listed on [Locations](/locations) under **With others**. The goods are still yours: On hand and Stock value do not change, and Stock says them as lent, a part of what is not usable; Usable and Free fall by what left. Movements names the record on each lot’s move.

From a place’s row or a lot’s row in [Inventory](/inventory), **Lend…** keeps that place on the record as asked for, shown in the Lend dialog with **Remove**, and Edit can remove it while the record is To hand over. Hand over chooses it, marked “asked for”, where it can hand over the whole record; otherwise it chooses the place that hands over the most, and one grey line says why. You can still choose another.

From a lot’s page, **Lend…** asks for that lot: the record’s line says it was asked for, and Hand over proposes it first, as if chosen by hand, then the rest of the line from other lots.

Press **Print** for Goods on loan, the paper that travels with the goods and is signed by whoever takes them, in the holder’s document languages and with no prices. Printed again later it says what is back and what is still with them.

## Take goods back {#take-back}

1. Press **Take back…**. Each lot still with them has a row.
2. On each row, type **How many are back**; leave it empty for none. Choose the **Condition**, **Good** or **Damaged**. **Damaged** needs **What is wrong** and puts the goods in a place marked not available, so they cannot be shipped by mistake; choose the shelf under **Put it**.
3. Press **Take back**. The record reads **Partly back** while goods remain with them, and **Closed** at none.

Taking back more than is still with them is refused at its row. Each take-back moves the goods from the holder’s place to the shelf and is named on Movements; Back and **Still with them** are worked out on the record, never typed.

## Close what will not come back {#close}

Goods that will not come back are closed, never left open. Press **More**, then **Close what will not come back…**.

1. On each row, type **How many will not come back**.
2. Choose **What happened to it**: **Lost, written off**, **Damaged, written off** or **Handed out, as a sample**. The first two need **What happened**.
3. Press **Close**.

What is closed leaves stock at its cost: On hand and Stock value fall, and Movements names the record. A handed-out sample goes to the holder. Closing is only for those who may correct counts.

## Move the day, and late {#move-day}

Press **More**, then **Move the day…**. Choose the **New day expected back** and say why; the reason stays in History beside the day it moved from, and under **Expected back** the list says how often it has moved. An amber line names each lot that expires before the new day, and the day still saves.

A record is late the day after its day expected back, not on it, counted in your organization’s days. **Late** on the list and Home’s panel of what is late count the same records, the longest late first.

The day a record turns late, the next hourly check tells whoever may take back, give back or move the day in the bell, once until its day is moved or it is back: one record opens its page, several their tab with **Late** chosen. A borrowed record late to give back is told the same way.

## Undo {#undo}

The **More** menu offers **Undo hand-over**, **Undo the last take-back** and **Undo the last close**. Each asks why first, names the movements it reverses and leaves stock as it was. A close’s undo puts back the value that left, with every correction a late cost has made since.

Once goods are back or closed, **Undo hand-over** is refused, and so it is once Start tracking lots has changed what left: take the goods back instead.

Nothing undone leaves the record’s History: the step stays where it was, in grey with the word “undone” after it, and the undo is a line of its own above it with what it moved, why and who. The figures, **Back**, **Closed** and **Still with them** among them, count only what stands.

## Borrowed goods {#borrowed}

Borrowed goods are another party’s, kept here. They are never in Stock, On hand or Stock value: only their record holds them, so a count never takes them for yours.

1. On the **Borrowed** tab, press **Record borrowed goods…**.
2. Choose whose goods they are, why they are here (**To use**, **To repair or test**, **To show** or **Other**), and the day under **Give back by**.
3. For each line, choose **An item of yours** or **In a few words**, then add **How many**, **Lot or serial** as printed on it, **Kept at** a place of your own, and the **Condition on arrival**.
4. Press **Record**.

Press **Give back…** and type **How many go back** on each line; you can give back in parts, and the record closes at none. If something is lost or damaged here, press **More**, then **Lost or damaged here…**, say what happened and the day under **Owner told on**.

The **More** menu also has **Edit…**, **Move the day…** and **Cancel record…**, and the undos **Undo the last give-back** and **Undo lost or damaged**. Cancelling is refused once anything is given back or lost, and Edit then changes only the contact, their reference and the note. None of them touches stock.

Press **Print** for Borrowed goods, the paper that goes back with the goods and is signed by whoever receives them, in the owner’s document languages and with no prices. It says the goods are the owner’s, and their condition on arrival; once anything is given back or lost, it also says what is given back and what is still with you.

> Only someone who may move stock records, gives back and changes borrowed goods; **Lost or damaged here…** and its undo need the right to correct counts.

## Read the list {#list}

Choose **Lent** or **Borrowed**. The quick filters say what they count: **All**, **Late**, **Due back within 7 days** (**Due to give back within 7 days** on Borrowed), and each status, such as **To hand over**, **Lent**, **Closed** and **Cancelled**. Search finds a number, the holder, their reference, an item’s code or a lot. Choose a range of days, then **Export** for what the filters keep. Below 600 px each record is a card.

Whoever may see costs also reads **Value lent, at cost** on a lent record’s page, and under the Lent list for every record it keeps: what is still with the holders, each lot at today’s cost, equipment too, which Stock value leaves out. It says **Provisional** while some of it still waits for a cost, as Stock value does. A record to hand over, closed or cancelled has nothing with a holder, so shows none.

Home’s tiles, **Lent and borrowed · Lent** and **Lent and borrowed · Borrowed**, wait hidden until shown in Customise Home, each opening its tab with its status chosen. While one is hidden, what is late still shows in the panel of what is late.

## What other screens say {#elsewhere}

- **Inventory** reads goods lent as with their holder, each record a link, and a row there has no actions, only a line naming the record to take it back on, a link to it. See [Read the stock](/inventory#stock).
- **Reorder** leaves lent stock out of what is usable and says so, and a lot that expires while lent still counts as expired.
- **Start tracking lots…** puts the lent goods into the lot too, naming each record, which then names the lot.
- **Trace a lot** finds who holds a lent lot, with the contact on its record. See [Trace a lot](/lots#trace).
- **Partners** refuses to retire a partner who still holds goods lent or whose goods are still here, naming the records.
- A partner’s page lists, under **Lent and borrowed**, the records **Lent to them**, those still **To hand over** after them, and **Borrowed from them**, the longest late first, five of each; **See all in Lent and borrowed** opens the list for that partner alone, and the chip under its filters removes it.

## Words you’ll meet {#words}

- **Lent**: your goods with someone else, still yours. **Borrowed**: someone else’s goods here, never yours.
- **Held by**: who has the goods now, a partner or your own people.
- **Expected back**: the day lent goods are due; **Give back by** is the day borrowed goods are.
- **Still with them**: lent less what is back and what is closed. **Still here** is the same for borrowed goods.
- **Free now**: what is free on the shelf when the record is raised, never kept.
- **Late**: past its day by at least a day.

## If something is refused {#refused}

- A partner who is retired cannot be lent to, nor be an owner. Bring them back into use on [Partners](/partners) first, or choose another.
- A lent record is for one holder, a partner or your own people, not both.
- A hand-over needs the lots chosen to add up to what the record lends. Choose lots for exactly that, or edit the record first.
- Goods held for a confirmed sale cannot be handed over: ship that order first, or edit the record to what can go. Another lot does not help, since a sale holds the item, not a lot. Goods issued to a run cannot go from their place: choose another place, or close the run first.
- A hand-over, a take-back or a close of more than is there is refused at its line, saying how many are.
- A record handed over cannot be changed or cancelled: use **Move the day…** and **Take back…**, or undo the hand-over first.
- Goods lent move only on their record. A move that names the place made for their holder is refused: take the goods back first.
- **Undo hand-over** after goods are back or closed is refused. Undo each take-back or close first, the last first.
