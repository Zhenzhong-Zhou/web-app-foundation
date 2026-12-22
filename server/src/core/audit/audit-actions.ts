/**
 * What happened, in the past tense — deliberately not the permission strings.
 *
 * `users.create` is a capability someone holds; `user.created` is an event that
 * occurred. They overlap but are different vocabularies: login and password
 * reset are worth auditing and are gated by no permission, and one permission
 * can gate several distinct actions.
 *
 * Same rule as permissions.ts: never declare an action nothing records. An
 * action with no writer is a filter value in the UI that matches nothing.
 */
export const AUDIT_ACTIONS = {
  USER_CREATED: 'user.created',
  /**
   * A member's one role changed, before ADR-080. No longer written, and
   * kept so those entries read as they did and can still be found.
   */
  USER_ROLE_CHANGED: 'user.role_changed',
  /**
   * A member's roles changed, from which to which (ADR-080): a privilege
   * change, and "who granted this" is the question the log answers. Move
   * everyone writes one for each member it moves.
   */
  MEMBER_ROLES_CHANGED: 'member.roles_changed',
  /** Membership removed. The account still exists — see ADR-012 for deletion. */
  MEMBER_REMOVED: 'member.removed',
  /** A member left of their own accord; the account still exists (ADR-069). */
  MEMBER_LEFT: 'member.left',
  /**
   * A member's account was deleted when its 30 days ran out (ADR-069). The
   * actor is the person, now shown as Deleted User.
   */
  USER_ACCOUNT_DELETED: 'user.account_deleted',

  /**
   * An invitation's links (ADR-077), each with the address and the role:
   * sent, sent again, copied for the inviter to pass on, and revoked.
   */
  INVITATION_SENT: 'invitation.sent',
  INVITATION_RESENT: 'invitation.resent',
  INVITATION_LINK_COPIED: 'invitation.link_copied',
  INVITATION_REVOKED: 'invitation.revoked',
  /** Its actor is the new member, who exists once they accept. */
  INVITATION_ACCEPTED: 'invitation.accepted',

  /**
   * A role an organization made (ADR-080): its name and what it grants;
   * changed, its name and line from and to and the permissions added and
   * removed; deleted, with what it granted, which the log keeps.
   */
  ROLE_CREATED: 'role.created',
  ROLE_UPDATED: 'role.updated',
  ROLE_DELETED: 'role.deleted',

  PRODUCT_CREATED: 'product.created',
  PRODUCT_UPDATED: 'product.updated',

  PRODUCT_VARIANT_ADDED: 'product.variant_added',
  PRODUCT_VARIANT_UPDATED: 'product.variant_updated',
  /**
   * A code's lot tracking started, one way (ADR-094, R16): its stock on
   * hand put into a lot made for us, its cost history with it.
   */
  PRODUCT_LOT_TRACKING_STARTED: 'product.lot_tracking_started',

  /**
   * Items' categories (ADR-092), each by its name: added under its parent,
   * renamed or moved from and to, and deleted with the name it had.
   */
  PRODUCT_CATEGORY_CREATED: 'product_category.created',
  PRODUCT_CATEGORY_UPDATED: 'product_category.updated',
  PRODUCT_CATEGORY_DELETED: 'product_category.deleted',

  LOCATION_CREATED: 'location.created',
  LOCATION_UPDATED: 'location.updated',

  STOCK_MOVEMENT_RECORDED: 'stock.movement_recorded',

  PARTNER_CREATED: 'partner.created',
  PARTNER_UPDATED: 'partner.updated',

  ORDER_CREATED: 'order.created',
  ORDER_UPDATED: 'order.updated',
  ORDER_LINE_RECEIVED: 'order.line_received',
  ORDER_SHIPPED: 'order.shipped',
  ORDER_SHIPMENT_VOIDED: 'order.shipment_voided',
  /** A shipment's carrier or tracking number changed after Ship (S15a). */
  ORDER_SHIPMENT_UPDATED: 'order.shipment_updated',
  /** A sale's pick list printed: its number and place, never its lines. */
  ORDER_PICK_LIST_PRINTED: 'order.pick_list_printed',
  ORDER_RETURN_RECEIVED: 'order.return_received',
  ORDER_LINE_ADDED: 'order.line_added',
  ORDER_LINE_UPDATED: 'order.line_updated',
  ORDER_LINE_REMOVED: 'order.line_removed',
  /** Carries the reason — see ADR-034. */
  ORDER_LINE_CLOSED_SHORT: 'order.line_closed_short',
  ORDER_LINE_REOPENED: 'order.line_reopened',
  ORDER_LINE_LIST_PRICED: 'order.line_list_priced',

  PARTNER_ADDRESS_CREATED: 'partner.address.created',
  PARTNER_ADDRESS_UPDATED: 'partner.address.updated',
  PARTNER_ADDRESS_RETIRED: 'partner.address.retired',
  PARTNER_CONTACT_CREATED: 'partner.contact.created',
  PARTNER_CONTACT_UPDATED: 'partner.contact.updated',
  PARTNER_CONTACT_RETIRED: 'partner.contact.retired',

  STOCK_LOT_UPDATED: 'stock.lot_updated',
  /**
   * An older lot's code marked as made here, one way (ADR-094, R7): its
   * code may then be renamed, so a recall may no longer match the boxes.
   * Its own entry, beside Lot updated where the same save changed more.
   */
  STOCK_LOT_MARKED_MADE_HERE: 'stock.lot_marked_made_here',

  STOCK_VALUATION_COST_SET: 'stock_valuation.cost_set',
  EXCHANGE_RATE_SET: 'exchange_rate.set',

  PRODUCT_LICENCE_CREATED: 'product_licence.created',
  PRODUCT_LICENCE_UPDATED: 'product_licence.updated',

  BOM_CREATED: 'bom.created',
  BOM_UPDATED: 'bom.updated',
  BOM_LINE_ADDED: 'bom.line_added',
  BOM_LINE_UPDATED: 'bom.line_updated',
  BOM_LINE_REMOVED: 'bom.line_removed',
  /** The moment a recipe becomes the one runs are made against. */
  BOM_PROMOTED: 'bom.promoted',
  BOM_ARCHIVED: 'bom.archived',

  PRODUCTION_ORDER_CREATED: 'production_order.created',
  PRODUCTION_ORDER_UPDATED: 'production_order.updated',
  /** Components issued and the recipe frozen onto the run. */
  PRODUCTION_ORDER_RELEASED: 'production_order.released',
  PRODUCTION_ORDER_OUTPUT_RECORDED: 'production_order.output_recorded',
  /** Carries the variance figures — see ADR-032. */
  PRODUCTION_ORDER_CLOSED: 'production_order.closed',
  PRODUCTION_ORDER_CANCELLED: 'production_order.cancelled',

  ORGANIZATION_UPDATED: 'organization.updated',
  /** The registered address every invoice prints (ADR-046). */
  ORGANIZATION_ADDRESS_UPDATED: 'organization.address_updated',
  /** How each kind of document is numbered (ADR-073). */
  ORGANIZATION_NUMBERING_UPDATED: 'organization.numbering_updated',
  /**
   * Everything the organization holds, downloaded as one ZIP (ADR-070).
   * Deleting it needs one from the last 24 hours, or a decline.
   */
  ORGANIZATION_EXPORTED: 'organization.exported',
  /** Carries the day, and whether the export was taken or declined. */
  ORGANIZATION_DELETION_SCHEDULED: 'organization.deletion_scheduled',
  ORGANIZATION_DELETION_CANCELLED: 'organization.deletion_cancelled',

  TAX_CODE_CREATED: 'tax_code.created',
  TAX_CODE_UPDATED: 'tax_code.updated',

  INVOICE_CREATED: 'invoice.created',
  INVOICE_UPDATED: 'invoice.updated',
  INVOICE_LINE_UPDATED: 'invoice.line_updated',
  /** Drafts only; an issued invoice is voided, never deleted. */
  INVOICE_DELETED: 'invoice.deleted',
  /** Numbered, totalled and frozen — the event a customer sees. */
  INVOICE_ISSUED: 'invoice.issued',
  /** Reversed in full by a credit note; carries the credit note's number. */
  INVOICE_VOIDED: 'invoice.voided',
  /** Part of an invoice credited — goods back, a correction, a write-off. */
  CREDIT_NOTE_ISSUED: 'credit_note.issued',

  /** A pro forma drawn for a sale, with its total (ADR-071). */
  ORDER_PRO_FORMA_MADE: 'order.pro_forma_made',
  RETURN_AUTHORIZATION_CREATED: 'return_authorization.created',
  RETURN_AUTHORIZATION_CANCELLED: 'return_authorization.cancelled',
  RETURN_AUTHORIZATION_CLOSED: 'return_authorization.closed',
  /** Where its goods come back to, changed (ADR-071); the one edit. */
  RETURN_AUTHORIZATION_UPDATED: 'return_authorization.updated',
  /** A return received without an RMA, counted against one afterwards. */
  RETURN_AUTHORIZATION_RETURN_LINKED: 'return_authorization.return_linked',
  /** A draft sale at zero for an RMA's replace lines; carries the order. */
  RETURN_AUTHORIZATION_REPLACEMENT_RAISED:
    'return_authorization.replacement_raised',
  /** Raised from a purchase or with none (ADR-098); carries its lines. */
  SUPPLIER_RETURN_CREATED: 'supplier_return.created',
  /** Its supplier's number or its lines, changed while open (A3). */
  SUPPLIER_RETURN_UPDATED: 'supplier_return.updated',
  SUPPLIER_RETURN_CANCELLED: 'supplier_return.cancelled',
  /** Its goods out of stock (R3); carries what left, and closed if so. */
  SUPPLIER_RETURN_SHIPPED_BACK: 'supplier_return.shipped_back',
  /** A ship back recorded by mistake, undone (R4); the reason stays out. */
  SUPPLIER_RETURN_SHIP_BACK_UNDONE: 'supplier_return.ship_back_undone',
  /** Its carrier, tracking number or who collected, given or corrected. */
  SUPPLIER_RETURN_SHIPMENT_UPDATED: 'supplier_return.shipment_updated',
  /** The supplier's answer recorded (R5): each line's, how the credit came. */
  SUPPLIER_RETURN_ANSWERED: 'supplier_return.answered',
  /** An answer recorded wrongly, removed; the return waits again. */
  SUPPLIER_RETURN_ANSWER_REMOVED: 'supplier_return.answer_removed',
  /** Raised, nothing moved (ADR-099, R2); carries its holder and lines. */
  LENT_RECORD_CREATED: 'lent_record.created',
  /** Its holder, why, day, reference or lines, while to hand over (R2). */
  LENT_RECORD_UPDATED: 'lent_record.updated',
  LENT_RECORD_CANCELLED: 'lent_record.cancelled',
  /** Its goods to the holder's place (R3); carries what left and where from. */
  LENT_RECORD_HANDED_OVER: 'lent_record.handed_over',
  /**
   * Raise and hand over now, one save (Q4b): the raise's holder and lines
   * with what left and where from.
   */
  LENT_RECORD_RAISED_AND_HANDED_OVER: 'lent_record.raised_and_handed_over',
  /** A hand-over recorded by mistake, undone (E11); the reason stays out. */
  LENT_RECORD_HAND_OVER_UNDONE: 'lent_record.hand_over_undone',
  /** Received by, corrected (E4). */
  LENT_RECORD_HAND_OVER_UPDATED: 'lent_record.hand_over_updated',
  /** Goods back from the holder (R4); carries what came back, and damaged. */
  LENT_RECORD_TAKEN_BACK: 'lent_record.taken_back',
  /** The last take-back undone (E11); the reason stays out. */
  LENT_RECORD_TAKE_BACK_UNDONE: 'lent_record.take_back_undone',
  /**
   * Lot tracking started for an item lent with no lot (S2a): the goods
   * still with the holder are now in the start lot. Written by Start
   * tracking lots, one for each record it changes, in its transaction.
   */
  LENT_RECORD_LOTS_STARTED: 'lent_record.lots_started',
  /**
   * What will not come back closed (R5): carries what, and how it ended,
   * lost, damaged or handed out; what happened stays out.
   */
  LENT_RECORD_GOODS_CLOSED: 'lent_record.goods_closed',
  /** A close undone (R5); the reason stays out. */
  LENT_RECORD_CLOSE_UNDONE: 'lent_record.close_undone',
  /** The day expected back moved (R6, E8): from and to; the reason stays out. */
  LENT_RECORD_DAY_MOVED: 'lent_record.day_moved',
  /**
   * A store's sale reported on a consignment record (ADR-099, amended,
   * R4): its kind, the sale by reference, what was sold; never the
   * store's report number.
   */
  LENT_RECORD_SOLD_REPORTED: 'lent_record.sold_reported',
  /** A place's stock listed to count (ADR-101, R2); how many lines. */
  COUNT_SHEET_STARTED: 'count_sheet.started',
  /** Its counts closed (ADR-101, R5); how many lines, and how many counted. */
  COUNT_SHEET_COUNTING_FINISHED: 'count_sheet.counting_finished',
  /** Lines sent back to be counted again (ADR-101, R5); how many. */
  COUNT_SHEET_SENT_BACK: 'count_sheet.sent_back',
  /** Its differences written in one save (ADR-101, R6); how many. */
  COUNT_SHEET_SUBMITTED: 'count_sheet.submitted',
  /** Before Submit, nothing written, its number kept (ADR-101, R10). */
  COUNT_SHEET_CANCELLED: 'count_sheet.cancelled',
  /** Another party's goods recorded (ADR-099, R7); carries what, as items. */
  BORROWED_RECORD_CREATED: 'borrowed_record.created',
  /** A part given back to its owner (R7); carries what, and closed if so. */
  BORROWED_RECORD_GIVEN_BACK: 'borrowed_record.given_back',
  /**
   * A part lost or damaged here (R7, E6): carries what and the day the
   * owner was told; what happened stays out.
   */
  BORROWED_RECORD_LOST_OR_DAMAGED: 'borrowed_record.lost_or_damaged',
  /**
   * Its owner, why, reference or lines changed (S19a); carries the lines
   * as items; the condition, the contact and the note stay out.
   */
  BORROWED_RECORD_UPDATED: 'borrowed_record.updated',
  /** The day to give back moved (S19a): from and to; the reason stays out. */
  BORROWED_RECORD_DAY_MOVED: 'borrowed_record.day_moved',
  /** Recorded by mistake, cancelled (S19a); the reason stays out. */
  BORROWED_RECORD_CANCELLED: 'borrowed_record.cancelled',
  /** The last give-back undone (S19a); the reason stays out. */
  BORROWED_RECORD_GIVE_BACK_UNDONE: 'borrowed_record.give_back_undone',
  /** A part lost or damaged here undone (S19a); the reason stays out. */
  BORROWED_RECORD_LOST_OR_DAMAGED_UNDONE:
    'borrowed_record.lost_or_damaged_undone',
  PRICE_LIST_CREATED: 'price_list.created',
  PRICE_LIST_UPDATED: 'price_list.updated',
  PRICE_LIST_ITEM_SET: 'price_list.item_set',
  PRICE_LIST_ITEM_REMOVED: 'price_list.item_removed',

  /** Each carries its numbers, its rule, and bought or made (ADR-085). */
  REORDER_POINT_CREATED: 'reorder_point.created',
  REORDER_POINT_UPDATED: 'reorder_point.updated',
  REORDER_POINT_REMOVED: 'reorder_point.removed',

  /**
   * A list exported as CSV (ADR-057): which list, its filters, how many
   * rows. Data leaving in bulk, partners' addresses and the audit log among
   * it, so who took what is worth a line.
   */
  LIST_EXPORTED: 'list.exported',
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export const ALL_AUDIT_ACTIONS = Object.values(AUDIT_ACTIONS);
