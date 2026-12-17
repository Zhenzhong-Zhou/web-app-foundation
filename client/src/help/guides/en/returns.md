# Returns

Returns has two tabs. **From customers** is for goods a customer sends back: a return authorization, or RMA, says what they may send back from a sale, and whether it is credited, replaced or neither. You raise one from the sale it concerns. **To suppliers** is for goods you send back to a supplier, raised from the purchase they came on.

## Authorize a return {#authorize}

1. Open the sale on [Orders](/orders) and press **Authorize a return**.
2. Say **Why is it coming back**, in the customer’s words.
3. For each item, enter how much may come back, and **Then**: **Credit**, **Replace** or **No credit or replacement**.
4. Leave **The customer is sending the goods back** ticked if a box will arrive, and choose where it comes back to. Untick it if they were told to keep or destroy the goods: credit then follows what you authorize.
5. Press **Authorize**. Its PDF can be sent to the customer.

> Only someone who may authorize returns sees **Authorize a return**, and only someone who may change them sees **Close RMA**, **Cancel RMA**, **Link a return** and **Raise replacement**.

## Receive the goods {#receive}

An RMA comes before the goods move and stock does not change; a return is the box at the door, and stock changes then. Each dialog says its moment in its first line.

1. When the box arrives, open the sale and press **Take a return**, on its Items or its Returns tab. Or press **Take a return…** on the RMA’s own page: the sale’s dialog opens with that RMA chosen.
2. Under **Return authorization**, the sale’s one open RMA is chosen by itself. With several, choose one, or **No authorization**, before saving. With **No authorization** while one is open, one amber line says the return earns no credit until it is linked; it is still received.
3. Choose where to **Put it in**: usually a bin marked not available, so nothing ships it before it is checked. Each lot is a link to its page. For a sale a store reported from a consignment record still open, the store comes last, “With Kerrisdale Natural Health (consignment record CSG-000001)”: the goods go back to it on the record.
4. Press **Receive return**. Nothing is restocked yet: once checked, move it to a shelf, or correct the count if it is written off. After the box that brings the last of an RMA’s goods back, the message says so, with **Open** and the RMA’s number: its credit or replacement waits there.

A line shipped before its item tracked lots says **Shipped before lot tracking**, and where it goes: **Goes into lot** the lot made when tracking started, or **Goes into a lot made for us as it comes back** where the item then held nothing. It comes back at the cost it left at, and a shipment voided the same way puts its goods back in the same lot.

Goods that arrived before the RMA was raised are counted against it with **Link a return**, once.

> Only someone who may receive goods sees **Take a return**. The Warehouse role template also sees RMAs, so whoever takes a return can choose one; a role already made keeps what it had, and an Owner changes it on Roles.

## On the sale {#on-the-sale}

The sale’s **Returns** tab holds both, and its count covers both:

- **Authorized**: each RMA with its status and how much is expected, back and still to come, a link to its page.
- **Came back**: each return, newest first, with the RMA it counted against.

With neither, it says so, and offers **Authorize a return** and **Take a return** to whoever may.

On its **Items** tab, each line’s **Returned** shows beside **Shipped**, which never falls, and **Kept after returns** says what the customer kept: shipped less returned.

## Credit or replace {#resolve}

- For a credit, press **Credit on** and the invoice’s number on the RMA, then issue the credit note there.
- For a replacement, press **Raise replacement**: a draft sale opens with the items to replace, at zero. Confirm and ship it as any sale.

> Only someone who may issue invoices sees **Credit on**.

When nothing more will happen, press **Close RMA**. **Cancel RMA** is offered only while nothing has come back or been credited.

## Return goods to a supplier {#supplier}

A supplier return says which goods go back to a supplier, and why. It has a number of its own, SR-000001 by default, and it is raised before anything moves: stock changes when it is shipped back, below. Goods that came damaged, wrong, too many, expired or recalled go back this way rather than through **Ship out…**, so the supplier, the purchase and the credit stay with them.

1. Open the confirmed or closed purchase on [Orders](/orders), press **More**, then **Return to supplier…**. A closed purchase takes one too, since most faults are found after an order is done.
2. For each item, type how much goes back. A line may return what the purchase received, less what other returns already hold; for an item tracked by lot, the dialog lists the lots that purchase received, with how much came on it and how much is on hand.
3. Choose each line’s **Reason**: **Damaged**, **Wrong item**, **Too many delivered**, **Expired or quality**, **Recalled by the supplier** or **Other**, which needs a note. Choose the **Answer wanted**: **Credit**, **Replace** or **Nothing**. Neither is chosen for you: the reason prints on the supplier’s paper, and the answer decides whether the purchase expects a replacement.
4. Type the **Supplier’s return number** if they gave you one, since many suppliers refuse goods that arrive without it. It can be added later.
5. Press **Raise return**. The return reads **To ship back**, and nothing has left stock. For whoever may see prices, **Credit expected, before tax** shows what each currency should come back, worked out by the server from the price each line was bought at, never from the cost it leaves stock at.

The same dialog opens from **Return to supplier…** on a lot’s page and in a row’s Actions on [Inventory](/inventory): a lot received on one purchase opens that purchase’s dialog with the lot chosen, and any other stock the dialog with no purchase. **New supplier return**, on To suppliers, asks which purchase, or **No purchase order**. A return with no purchase is for stock that came with no order here: it names the supplier, offering first whoever the stock was received from, then the suppliers, the rest behind **Other partners**, takes a price you type for the credit expected, or none, and is held to what is on hand.

While a return is open, **Edit** changes its lines and its supplier’s return number, and **Cancel return**, which asks first, gives its quantities back to the purchase. A return that is shipped back is neither changed nor cancelled, but **Add** or **Change** beside its supplier’s return number gives one or corrects it, since it often comes after the goods have left.

> Only someone who may see orders sees **To suppliers**, and only someone who may change orders sees **Return to supplier…**, **Edit**, **Cancel return** and **Record the supplier’s answer…**. Amounts need **See prices on orders**. To do more, ask someone who may change roles.

## Ship the goods back {#ship-back}

1. Open the open return and press **Ship back…**. It takes the goods out of stock, so press it when they leave.
2. The dialog proposes the shelves each lot leaves from, places marked not available first, where goods set apart wait, then the fullest. Press **Choose shelves** to name others, as Ship does.
3. Add the **Carrier**, the **Tracking number** and **Collected by**, the name on the signed paper, if you have them. All three are optional and can be added later. Once shipped back, **Print** on the return’s page gives the Supplier return PDF that travels with the goods, with what you typed.
4. Press **Ship back**.

Stock falls by lot and shelf, **Returned** rises on the purchase’s line beside **Received**, which never falls, and the return reads **Waiting for the supplier**, with the days it has waited. A return whose every line says Nothing closes here, since the supplier has nothing to answer. Movements shows each lot’s leaving as **Returned to supplier**, and [Trace a lot](/lots#trace) lists it apart from the customers a recall reaches.

Any lot and any place may go, an expired lot and stock at a place marked not available included: this is their way out. Only stock held for a confirmed sale or issued to a run is refused, and the line names the lot, the gap and what to do. A return goes back once and whole: where less is on hand than it sends, the dialog says so and offers **Edit the return**; edit it to what leaves, then ship it back. A missing supplier’s return number is one amber line, never a refusal, with **Add it**; where your organization has turned on **Ship back needs the supplier’s return number**, on [Organization](/settings/organization) under Stock, the line is red and **Ship back** stays off until the number is added.

An open return holds no stock. While any of its goods sit at a place marked available, its page says in amber how many can still be picked for a sale, and where, with **Move…**, which opens Inventory’s own Move for that lot with its quantity filled. The number counts only what this return could still lose to a sale, and the line goes once those goods are set apart, at a place marked not available.

Press **Print** to open the paper in a new tab, in the supplier’s document languages: both numbers, the purchase and the supplier’s reference, From and To, each item with its lot, the supplier’s lot, expiry, quantity, reason and answer wanted, the carrier and tracking number once shipped back, and a signing block for whoever collects, with the name typed as Collected by. With no supplier’s return number, it says none was given. It has no prices, so whoever may see the return may print it, while it is open too, without the carrier. After an undo it prints as an open return again.

Shipped back by mistake? On a waiting return press **More**, then **Undo ship back**, and say why. Each lot goes back on the shelf it left, at the value that left with it, a late cost included; **Returned** falls and the return is open again, its ship back kept on its page, struck through, with who undid it, when and why. It cannot be undone once the supplier’s answer is recorded: **Remove the answer** first. Nor once a replacement for its goods has been received on the purchase: the goods did go back. A carrier, tracking number or collector typed wrongly is corrected with **Edit shipment details**, beside **Shipped back**.

> Only someone who may ship sees **Ship back…**, **Undo ship back** and **Edit shipment details**. To do more, ask someone who may change roles.

## Record the supplier’s answer {#answer}

Once the goods are shipped back, the return waits for the supplier. When they answer:

1. Open the return and press **Record the supplier’s answer…**.
2. For each line, choose what the supplier said: **Credit**, **Replace** or **Nothing**. Each starts as it was asked.
3. For the lines that say **Credit**, say **How the credit came**: **Credit note**, **Refund** or **Taken off their invoice**, with their reference, its date and its amount before tax, once for each currency. Where the amount differs from **Expected**, say **Why it differs**: a restocking fee, freight.
4. Press **Save the answer**. The return is **Closed**, and its page reads each credit, with how much less or more came.

An answer recorded wrongly is removed with **Remove the answer**, under **More**, which asks first; the return then waits for the supplier again.

The application keeps no supplier bills or payments, so the answer is a record of what they agreed. **Credit expected** is worked out from each line’s price, before tax and one currency at a time. **Value that left stock, at cost** is the cost the goods left stock at, and **Credit expected less cost, not owed** the first less the second, shown only where both are in your organization’s currency: it is a gap between a price and a cost, never money owed. Whoever may not see prices on orders sees no amount, and whoever may not see costs sees neither of the two at cost.

A line whose answer wanted is **Replace** comes again on its purchase: from its ship back, the purchase’s line expects what went back, reads it as **Replacement to come**, and **Receive** takes it as any delivery, a closed purchase reopening. Where the supplier answers **Credit** or **Nothing** instead, the purchase still expects the goods: the answer’s dialog and the return’s page say so in amber, with how many and a link to the purchase, until you choose **Close short** on its line or the replacement comes. A line that asked for **Credit** or **Nothing** and is answered **Replace** adds nothing to its purchase, and the return’s page says so under it: receive that replacement with **Receive stock** on [Inventory](/inventory), choosing **Not on an order** and naming the supplier under **From**. A return with no purchase has no line: receive its replacement with **Receive stock** on [Inventory](/inventory), naming the supplier under **From**.

## Words you’ll meet {#words}

- **Open**: more may still come back or be credited.
- **Closed**: finished. What was received and credited stays.
- **Cancelled**: it never happened.
- **Supplier return**: goods going back to a supplier, with a number of its own. It is not a return authorization, which is a customer’s.
- **To ship back** and **Waiting for the supplier**: a supplier return not yet shipped, and one shipped and waiting; its own page says the same.
- **Supplier’s return number**: the supplier’s own number for the return, their RMA, which many suppliers ask for before they take the goods.

## If something is refused {#refused}

- No more can be authorized than the customer holds, shipped less returned.
- A sample was never billed, so it cannot be credited. Replace it, or take it back with no credit or replacement.
- A replacement for a retired customer cannot be raised. Put them back in use on [Partners](/partners) first.
- An RMA that has a credit against it is closed rather than cancelled.
- A supplier return takes no more of a line than the purchase received, less what other returns already hold. The refusal says how much may still go back, and a cancelled return gives its quantities back.
- Receive takes no more on a purchase’s line than was ordered and shipped back to be replaced, and the refusal says how many more can come.
- A lot the purchase did not receive cannot go back on it. Choose a lot it received, or raise the return with **No purchase order**.
- A sale, a draft and a cancelled purchase take no supplier return, and the refusal says which it is.
- Ship back moves nothing where stock is held for a confirmed sale or issued to a run, or where a shelf holds less than the dialog asks. The line names the lot and the gap: edit the return, or choose other shelves.
- Ship back is refused on a return that is not open, and Undo ship back once the supplier’s answer is recorded: **Remove the answer** first. A return is changed or cancelled only while it is open.
- Where your organization ships nothing back without the supplier’s return number, Ship back is refused on a return with none, and nothing moves: press **Add it** in the red line, or ask whoever may change the return.

See also [Invoices](/invoices), [Orders](/orders) and [Movements](/movements).
