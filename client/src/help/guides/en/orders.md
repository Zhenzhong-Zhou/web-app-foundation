# Orders

An order is what you buy from a supplier or sell to a customer. A purchase brings stock in; a sale sends it out.

> An order shows no prices, totals or PDFs to someone whose roles don’t include **See prices on orders**: to see them, ask someone who may change roles.

## Raise an order {#raise}

1. Press **Raise an order**.
2. Choose **Selling** or **Buying**, then the **Customer** or the **Supplier**, as the field is named once a direction is chosen; before that it reads **Customer or supplier**. From Reorder, it is **Buying** already.
3. Add each item and its quantity. A price can wait: left blank, the partner’s price list supplies it when there is one.
4. Press **Raise as draft**. Nothing moves yet, and you can still change anything.
5. Once the partner agrees, press **Confirm**.

The list opens with the customers first when selling and the suppliers first when buying, under their heading, then one last row, **Other partners** with its count, which opens everyone else in place. Typing finds anyone from either: a mark only puts a partner first, and hides and refuses nobody ([Partners](/partners) says what counts as a customer or a supplier). When the partner chosen is not yet one of your customers on a sale, or one of your suppliers on a purchase, a quiet line under the field says so, such as “Not one of your customers yet. This would be a first sale to them.”, and the order raises all the same. Changing **Selling** to **Buying** keeps the partner chosen.

A confirmed sale holds the stock it needs, so nobody promises the same units twice.

> Only someone who may raise orders sees **Raise an order**, and only someone who may change them sees **Confirm**, **Close order** and **Cancel order**.

## Receive a purchase {#receive}

1. Open the confirmed purchase.
2. On the item’s line, choose **Receive**.
3. Choose where it goes and how much came. For an item tracked by lot, type the lot number as printed on the box, or press **Make a code for us** when it shows none, and for a new lot choose when it **Expires**, as Inventory’s **Receive stock** does, which also says under an item that does not track lots that no lot is asked, with **Start tracking lots…** for someone who may start it.

If the rest of a line is never coming, choose **Close short** on the line: the shortfall stays in sight.

Beside its status, a confirmed order says how much has come: **Not received**, **Partly received** or **All received**, and on a sale **Not shipped**, **Partly shipped** or **All shipped**; a sale reported from a consignment record reads **Sold at the store** in place of All shipped, and one from a loan **Sold by the holder**, since nothing was sent, and offers to close in those words. A line closed short counts as done, though an order whose every line was closed short with nothing in reads **Not received**, and more than was ordered still reads **All received**. The label is worked out from the lines, so nobody sets it, and the list’s **Receiving** filter (**Shipping** on a sales list, **Receiving or shipping** on both) narrows it to one of them, kept in the address.

On a purchase, **Receipts** lists each delivery with its lot and who received it, and ends with **All movements of** the order’s number, which opens [Movements](/movements) for it; a sale’s **Shipments** ends the same way. Whoever may see the order sees Receipts, where it went only if they may see locations; the link only if they may see stock.

## Send goods back to a supplier {#return}

Goods that arrive damaged, wrong, too many, expired or recalled go back on a supplier return, raised from the purchase they came on.

1. Open the confirmed or closed purchase, press **More**, then **Return to supplier…**.
2. Choose how much of each item goes back, and for each line its **Reason** and the **Answer wanted**. A line may return only what the purchase received, less what other returns already hold, and a tracked item only a lot the purchase received.
3. Press **Raise return**. Nothing leaves stock until the return is shipped back.

On the purchase, each line’s **Returned** shows beside **Received**, which never falls, and **Kept after returns** says what stayed: received less shipped back. Both show once something has gone back. Its **Returns** tab lists each return to the supplier with its status and how long it has waited. A return does not change how much has come: a purchase that read **All received** still does, unless a line goes back to be replaced. Shipped back with **Replace** as the answer wanted, its goods come again on the same line: the purchase reads **Partly received**, the line’s **Replacement to come** says how many, and **Receive** takes up to that many more than were ordered. A closed purchase reopens at that ship back, with a line in its History. Shipping the goods back, the paper that travels with them and the supplier’s answer are in [Returns](/return-authorizations#supplier).

> Only someone who may change orders sees **Return to supplier…**. To do it, ask someone who may change roles.

## Ship a sale {#ship}

1. Open the confirmed sale and press **Ship**.
2. Choose where it ships from. **Ship from** offers only the places that hold what the order still has to ship, each by its path and with how much of the order can ship there, and the one that ships the most comes first, already chosen. It may be a shelf, or a whole site or zone: from a site each lot leaves from its own shelf, and the shipment keeps the place you chose.
3. Each item’s quantity is filled with what can ship from that place, and you can lower it. Lots are taken earliest expiry first, and never an expired one, or **Choose lots** to pick them yourself. A lot whose expiry has not been entered still ships, with an amber line naming it: its expiry reads **Expiry to add**, and the packing slip shows none until it is added.
4. Add the carrier and tracking number if you have them, and press **Ship**.

Everything listed ships together, or nothing does: set a line to 0 to leave it for later. The packing slip and the invoice start from the shipment, on **Shipments**. There, a lot whose code was corrected after the shipment left reads “shipped as ASH-06O1” under its code today: the code on the boxes the customer holds.

No carrier or tracking number yet? Ship without them. Once you have them, press **Edit shipment details** on the shipment, on **Shipments**: an emptied field clears it, and its packing slip prints what you saved. A voided shipment keeps them as they were.

A sale made from a store’s report on a consignment record is confirmed and shipped in one save, from the store’s place: its page names the record, and it has no pick list. Voiding its shipment cancels the sale and puts the goods back at the store, as [Lent and borrowed](/lent-records#report-sold) says.

> Only someone who may receive goods sees **Receive**, and only someone who may ship sees **Ship**. To do either, ask someone who may change roles.

## Why a quantity is less than ordered {#less}

Ship fills each line with what can ship from the place chosen, which may be less than the order still needs. Before you press **Ship**, an amber line under the item says why:

- Other orders hold it: confirmed sales ahead of this one hold their stock, and this order does not take it.
- It is not in stock there: it sits at another place, or has not come in yet.
- It has expired there: see below.
- The customer needs more days left on a lot than it has: see below.

Where a place above this one ships more, the line says which to choose, to take the rest from the shelves inside it. Choosing another place fills every line again and says what changed. The rest stays on the order for a later shipment, and nothing is refused after **Ship** for it. With nothing able to ship from the place, **Ship** is off, and **See where it stands** opens the item.

## An expired lot {#expired}

A lot expires after its last day: on the day itself it still ships. Ship and Release never take an expired lot, whether they pick the lots themselves or you choose them, and a lot with no expiry, or with its expiry still to add, is never expired. In **Choose lots** an expired lot is listed so you see it, reads **Expired 35 days ago**, and takes no quantity. The line under the table says what to do with it: write it off on Inventory with **Correct the count**, or send it back to its supplier with **Return to supplier…** on the lot’s page, which the line links to. Where too little good stock is left, the line before **Ship** and the refusal both say how many have expired. Inventory’s own **Move…**, **Ship out…**, **Send sample…** and **Correct the count…** still take any lot: that is how expired stock leaves.

## A customer who needs days left {#days-left}

Some customers refuse stock near its expiry. On their partner’s page, **Edit** and **Days left needed on a lot** set how many days a lot must have left on the day it ships. Ship and the pick list then leave out a lot with fewer, and the line before **Ship** says how many have fewer. In **Choose lots** such a lot reads “Fewer than 180 days left” and takes nothing unless you type a quantity: if the customer agrees to it, choose it, and it ships with an amber line saying so. A lot with no expiry is always taken, and a pick list says the customer’s days at its top.

## Print a pick list {#pick-list}

A pick list is a paper to carry to the shelf. On a confirmed sale with something still to ship, press **Pick list**, beside **Ship**; or press **Print pick list** in Ship, to print from the place chosen there. The PDF opens in a new tab, in your language, and lists what can ship now from that place: each lot on each shelf in shelf order, with its expiry and quantity, a blank for what you picked, a box to tick, a blank for another lot taken, and “Picked by” and “Checked by” at the foot. What cannot be picked is said at its top.

Every print is kept and numbered, and a new one names the print it replaces. The sale’s page says when the latest was printed, which print and from where, with **Open it again**. A pick list is not a hold: another order may take its lots before you ship. It is never among the customer’s documents.

The **Picking note** on the order’s form is for your own people, on a sale only. It is printed at the top of the pick list and shown in Ship, and it is on no customer’s document: not the packing slip, the invoice or the pro forma.

> Only someone who may ship sees **Pick list** and **Print pick list**. To print one, ask someone who may change roles.

## When the paper and the shelf differ {#paper}

Once a list is printed, **Ship from** starts at the place it was printed from, and Ship follows it: each line the list covers is filled with the printed quantity, from the printed lots, under a line that reads “Lots as on Print 1”. **Use the lots as printed** goes back to them in **Choose lots**. Where the shelf is no longer as the paper says, you are told before **Ship**, never after:

- More can ship than the list says, because stock came in since: a plain line says how many more, and that printing the list again comes first, since nobody has picked them, or you can choose lots.
- You type another quantity, fewer or more: the line no longer shows the printed lots, and asks you to choose lots for that quantity. **Choose lots** opens with the lots it would take, earliest expiry first: check them against the shelf, and press **Use these lots**.
- A printed lot has left its shelf or expired since: an amber line names the lot, what its shelf holds now and how short it is. **Ship** is refused until you choose lots or print the list again, and focus goes to that line’s **Choose lots**.

Ship never swaps one lot for another without telling you, and the shipment records the lots that left, which a recall depends on.

## When Ship needs a pick list {#needs-list}

Your organization may choose, under **Stock** on its settings, that every sale ships from a printed pick list. Then:

- With no list printed from the place chosen, Ship says so, **Print pick list** is its main button, and **Ship** stays off until the list is printed. Once it is, Ship follows it, as above.
- A line not on the latest list, such as one added after the print or partly shipped since, is named in amber under it: print the list again, or clear its quantity to ship the other lines now.
- Fewer picked than the list still ships: **Choose lots** and lower one.

## When a shipment differs from its list {#differs}

A shipment that follows a pick list keeps it. On the sale’s **Shipments** tab it says who shipped it and when, and either **As Print 1** or **Differs from Print 1**, a link that opens the list as it was printed.

- Where it differs, an amber block names each difference: fewer or more of a lot than printed, a lot not on the list, or a printed lot that did not leave. Stock with no lot is compared by its shelf. A line left for a later shipment is no difference.
- When you choose lots by hand, type another quantity than the print’s, or ship a line the list does not cover, Ship asks **Why it differs from Print 1**. The app works out whether it really differs, and keeps the reason only then.
- Where your organization ships from a printed pick list, the reason is needed: Ship is refused at that field until you give one. Otherwise you may leave it empty.
- Where an amber line says a printed lot is short on its shelf, **See what moved** opens, in a new tab, that lot’s movements there since the print, with who moved it and why. What you typed in Ship stays.

The differences are worked out from the lot and the shelf themselves, so a lot’s code corrected or a shelf renamed later changes nothing. The reason is never changed after Ship.

## The names signed on the list {#signed}

Whoever picks and whoever checks sign the pick list by hand. Where Ship follows a list, it asks for the two names, under **From the signed pick list**: type each as it is signed on the paper. Nothing is filled in for you; the button with your own name beside each field fills it in.

- **Picked by** may be empty, unless your organization ships from a printed pick list: then it is needed.
- **Checked by** may be empty, unless your organization also chose that a second person checks each shipment: then it is needed, and must be another name than Picked by, whatever the capitals.
- The sale’s **Shipments** tab shows the names, with who shipped it and when. A name typed wrong is corrected in **Edit shipment details**, and the Activity log keeps the name before and after.

> Keep the signed paper: it is the original. The names in the app are a copy typed from it, and cannot prove who signed.

## Finish an order {#finish}

When nothing more is coming, press **Close order**, whether everything arrived or not. Once everything is in, the order asks “Everything has arrived. Close the order?” (on a sale, “Everything has shipped. Close the order?”; where a line was closed short, “Nothing more is expected. Close the order?”), and **Close order** closes it. **Cancel order** is offered only until something has moved.

## What a link chose {#chips}

Home’s tiles and its late buttons open Orders with the list already narrowed or ordered. Each choice shows as a chip above the list: press its × to remove it, and the list widens again.

- **Sales only** or **Purchases only**: one direction.
- **Draft** or **Confirmed**: one status.
- **Still to ship**, **Still to receive**, or **Still to ship or receive**: confirmed orders with something left to move, the soonest expected first, until you sort by a column.
- **Late**: of those, the ones expected before today.
- **Oldest first**: the orders made first at the top, as Home’s **Orders · Draft** opens them, so a draft forgotten longest is seen first. Remove it, and the newest are first again.

## Words you’ll meet {#words}

- **Draft**: written, not yet agreed.
- **Confirmed**: agreed with the partner. Its label says how much has come, as above.
- **Received** or **Shipped**: closed. The list’s filter calls both **Fulfilled**, with a confirmed order **All received** or **All shipped** beside them. **Open** is what is still to do: a draft, and a confirmed order with something still to come or go.
- **Cancelled**: called off before anything moved.
- **Closed short**: a line that expects no more, its shortfall kept.
- **Late**: confirmed, with something still to ship or receive, and expected before today.
- **Pick list**: a paper for the shelf, made from a confirmed sale and numbered with each print.
- **Picking note**: a note on a sale for your own people, printed on its pick list and shown in Ship.
- **Customer**, **Supplier**: what a partner counts as, by its mark or its orders, as [Partners](/partners#words) says. A new order’s field takes the word of its direction, and reads **Customer or supplier** until one is chosen.
- **Other partners**: the last row of a partner’s list, which opens everyone not put first in place; nobody is left out.

## If something is refused {#refused}

- **Raise as draft** with something missing sends nothing: under each field it says what, such as “Choose Selling or Buying.”, “Choose a customer.” or “Add an item and its quantity.”, and you are put on the first.
- A sale is confirmed only once every item has a price. Zero is a price.
- An order that goods have moved against cannot be cancelled. Close it instead.
- An item cannot be added to a confirmed order. Raise a new order for it.
- A supplier return is raised on a confirmed or closed purchase that received something: a sale, a draft and a cancelled purchase take none, and the refusal says which it is. See [Returns](/return-authorizations#refused).
- A line cannot change once goods are received against it. Close it short, and raise a new order for anything more.
- An expired lot cannot ship, even chosen by hand. Write it off with **Correct the count** on Inventory, or send it back to its supplier with **Return to supplier…** on the lot’s page.
- A sale whose pick list is out of date cannot ship until the lots are settled: a printed lot has left its shelf or expired, or the quantity is not the one printed. Choose lots, or print the list again.
- A draft, a cancelled or a fully shipped sale, and a purchase, have no pick list.
- Where your organization ships from a printed pick list, a line not on the latest list printed from the place chosen cannot ship. Print the list again, or leave the line out.
- Where your organization ships from a printed pick list, a shipment that differs from its list needs a reason. Say why in **Why it differs from Print 1**.
- Where your organization ships from a printed pick list, a shipment that follows one needs **Picked by**; where a second person checks each shipment, **Checked by** too, another name than Picked by. Type the names as signed on the list.

See also [Invoices](/invoices) and [Partners](/partners).
