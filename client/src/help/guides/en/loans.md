# Lent and borrowed

Lent and borrowed has three tabs. **Lent** is for your goods that are with someone else for a while, to try, for a show or for repair, and the day each is expected back. **On consignment** is for your goods at a store, which stay yours until the store reports them sold, and the day its next report is due. **Borrowed** is for someone else’s goods kept here, which never enter your stock. Each lists what is late first, the longest late at the top.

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

## Goods on consignment {#consignment}

Goods on consignment are yours, at a store, until the store reports them sold. A consignment record works as a lent record does, with three differences: a store holds it, never your own people; it asks no why; and its day is **Next report due**, when the store’s next report of what it sold is due, never a day the goods come back. It takes a number of its own, CSG-000001 by default.

1. On the **On consignment** tab, press **Consign…**. Under **Held by**, choose the store, a customer or supplier, and under **Next report due**, the day its next report is due. Add a **Contact**, **Their reference**, the store’s own reference if it gave one, and a note if you want them, then each item and how many.
2. Press **Raise**. The record reads **To hand over**, nothing moves and every count is as it was. Handing over comes next, from the record’s page: there is no raising and handing over at once.

Handing over works as above, with one difference: its lots are held to the days left the store asks, never to a day back, as Ship holds a sale to a customer’s ([Orders](/orders#days-left)). A lot with fewer days left than the store needs, or an expired one, is never proposed, and each one left out for the store is named above the proposal with the days it has: it goes only if you choose it by hand, where it is marked as soon as it is listed, and one chosen with too few days says in one amber line to check with the store, or with whoever deals with it, first; History and the paper say so after. The goods stay yours: On hand and Stock value do not change, and Stock says them as on consignment, a part of what is not usable beside what is lent.

Taking back and closing, by **Take back…** and **Close what will not come back…**, are the lent record’s, held to what is still with the store: what it reported sold is no longer there. Goods a store pays for are goods sold to it, so use **Report sold**, below, in place of Close. The record closes itself when nothing is still with the store.

A record is late the day after its **Next report due**, as a loan is the day after its day expected back, and Home’s panel of what is late counts it. **More** › **Move the report day…** moves it with a reason, kept in History as “Next report due moved from … to …”, and warns of no lot, since the day is a report’s, not the goods’ return. The day it turns late, the next hourly check tells whoever may move stock in the bell, one notice for each record, such as “CSG-000001 is past its report day”, opening its page.

Press **Print** for Goods on consignment, the paper that travels with the goods, with no prices and no why: it says the goods remain yours until sold. Printed again once anything is sold or back, it is the store’s statement as of that day, with **Sold** and **Back** beside each lot, and a third block where the store confirms the figures.

> Only someone who may move stock sees **Consign…**, **Hand over…**, **Take back…** and **Move the report day…**; **Report sold…** also needs the right to raise and ship orders. Each says whom to ask when you may not.

## Report what the store sold {#report-sold}

When the store reports what it sold, record it on the record’s page while the record is **On consignment**.

1. Press **Report sold…**. Type the **Store’s report no.**, the store’s own number for its report, and choose **Sales up to**, the last day the report covers: today or an earlier day.
2. On each line, type how many the store sold; a line that sold none stays empty. The price is proposed from the price list that applies to the store, its own or the **Default sale price list**, and can be changed, an item not on it left blank; where no price list applies, each price is typed, and the dialog says so. The lots are taken earliest expiry first, or chosen by hand. More than is with the store is refused at its line.
3. If the day of the next report has changed, choose the new **Next report due**; the change is kept in History.
4. Press **Report sold**.

One save makes a confirmed sale to the store at those prices, ships it whole from the store’s place, and makes a draft invoice, which is yours to issue ([Invoices](/invoices)). A role that may not create invoices still makes the sale and its shipment: the sale says an invoice is still to make, and the dialog names whom to ask. The record lists each report under **Sales reported**, the newest first, with its sale, the store’s report number, the day it sold through, how many and its invoice; the sale’s own page names the record, a link back. At none still with the store the record closes itself.

Two amber lines never refuse a report: a report number already recorded for this store, and a lot that has expired, which is recorded as sold all the same. A store with several records is reported record by record, with the same report number on each, and the amber line then names the record each sale was recorded on. A number already recorded on this same record says to check that it is not the same report typed twice.

A wrong report is undone on the sale, never on the record. Delete its draft invoice, or void it if it was issued, then press **Void** on the sale’s shipment and say why, such as the store counted wrong or the report was typed twice: the report is undone on the record, **Sold** falls, the goods count as still with the store, no goods moving, and the sale is cancelled. The report stays under **Sales reported**, shown as undone, and **Undo hand-over** is refused while anything stands reported sold. If the store sent goods back after reporting them sold, take a return on the sale instead ([Returns](/return-authorizations)). While the record is open, its **Put it in** offers the store last, With the store (consignment record CSG-…): the goods go back to the store’s place, **Sold** falls and **Still with them** rises, and the credit note is made as usual. Once the record is closed, they come back to a place of ours.

A partner that holds a loan may buy some of it, a demo unit it keeps, say. Report it from the lent record while it is **Lent**: press **More**, then **Report sold…**. The dialog is the same, without **Next report due**, since a report never moves the day a loan is expected back, and its first field is the **Holder’s report no.** The same sale, shipment and draft invoice are made; the loan’s lines then show **Sold**, its paper prints it, and the sale’s page names the lent record. Goods the partner sends back after that come back to a place of ours. A loan held by our own people has no **Report sold…**.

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

Choose **Lent**, **On consignment** or **Borrowed**. The number on each tab counts its open records: a closed or cancelled one is under **All**, not in the number. The quick filters say what they count: **All**, **Late**, **Due back within 7 days** (**Due within 7 days** on On consignment, **Due to give back within 7 days** on Borrowed), **Out now** (**With a store now** on On consignment), the records whose goods are out, which can be fewer than the tab’s number, since a record to hand over is open too, and each other status, such as **To hand over**, **Closed** and **Cancelled**. Search finds a number, the holder, their reference, an item’s code or a lot. Choose a range of days, then **Export** for what the filters keep. Below 600 px each record is a card.

Whoever may see costs also reads **Value lent, at cost** on a lent record’s page, and under the Lent list for every record it keeps: what is still with the holders, each lot at today’s cost, equipment too, which Stock value leaves out. It says **Provisional** while some of it still waits for a cost, as Stock value does. A record to hand over, closed or cancelled has nothing with a holder, so shows none. On consignment reads **Value on consignment, at cost** the same way, for what is still with the stores.

Home’s tiles, **Lent and borrowed · Lent**, **Lent and borrowed · On consignment** and **Lent and borrowed · Borrowed**, wait hidden until shown in Customise Home, each opening its tab with its status chosen. While one is hidden, what is late still shows in the panel of what is late.

## What other screens say {#elsewhere}

- **Inventory** reads goods lent as with their holder, each record a link, and a row there has no actions, only a line naming the record to take it back on, a link to it. See [Read the stock](/inventory#stock).
- **Inventory** and **Where it stands** say goods on consignment as their own part of what is not usable, beside what is lent, and a pile at a store reads “on consignment on CSG-000003”. **Movements** says a hand-over to a store “Moved: on consignment”.
- **Reorder** leaves lent stock and goods on consignment out of what is usable and says so, and a lot that expires while lent still counts as expired.
- **Start tracking lots…** puts the lent goods into the lot too, naming each record, which then names the lot.
- **Trace a lot** finds who holds a lent lot, with the contact on its record. See [Trace a lot](/lots#trace).
- **Partners** refuses to retire a partner who still holds goods lent or on consignment or whose goods are still here, naming the records.
- A partner’s page lists, under **Lent and borrowed**, the records **Lent to them**, those still **To hand over** after them, **Consigned to them** and **Borrowed from them**, the longest late first, five of each; **See all in Lent and borrowed** opens the list for that partner alone, and the chip under its filters removes it.

## Words you’ll meet {#words}

- **Lent**: your goods with someone else, still yours. **Borrowed**: someone else’s goods here, never yours.
- **Held by**: who has the goods now, a partner or your own people.
- **Expected back**: the day lent goods are due; **Give back by** is the day borrowed goods are.
- **Still with them**: lent less what is back and what is closed. **Still here** is the same for borrowed goods.
- **Free now**: what is free on the shelf when the record is raised, never kept.
- **Late**: past its day by at least a day.
- **On consignment**: your goods at a store, still yours until it reports them sold. **Sold** is what the store has reported sold of a line.
- **Next report due**: the day a store’s next report of what it sold is due, as **Expected back** is for a loan.

## If something is refused {#refused}

- A partner who is retired cannot be lent to, nor be an owner. Bring them back into use on [Partners](/partners) first, or choose another.
- A lent record is for one holder, a partner or your own people, not both.
- A hand-over needs the lots chosen to add up to what the record lends. Choose lots for exactly that, or edit the record first.
- Goods held for a confirmed sale cannot be handed over: ship that order first, or edit the record to what can go. Another lot does not help, since a sale holds the item, not a lot. Goods issued to a run cannot go from their place: choose another place, or close the run first.
- A hand-over, a take-back or a close of more than is there is refused at its line, saying how many are.
- A record handed over cannot be changed or cancelled: use **Move the day…** and **Take back…**, or undo the hand-over first.
- Goods lent move only on their record. A move that names the place made for their holder is refused: take the goods back first.
- **Undo hand-over** after goods are back or closed is refused. Undo each take-back or close first, the last first.
- A consignment record is held by a store, a partner, never by your own people, and a store that is retired cannot be consigned to. Choose a store in use.
- **Report sold…** is for a record that is **On consignment**, or a loan a partner holds: a loan held by your own people, one still to hand over, a closed one and a cancelled one are refused, saying why.
- A report of more than is still with the store is refused at its line, naming how many are, and lots chosen by hand must add up to the line.
- **Undo hand-over** is refused while anything stands reported sold. Delete the draft invoice and void the sale’s shipment first.
