/**
 * Codes beside a refusal's message, for a client to act on (conventions.md,
 * "Error codes").
 *
 * The message is for a person: it changes with the reader's language
 * (ADR-054) and with every copy edit. A screen that can offer the way out —
 * a link to the setting that is missing — needs something that does
 * neither, so the refusal carries a code as well, and the screen keys on
 * that, never on the words.
 *
 * Added one at a time, where a screen has something to offer; most refusals
 * carry none. Never renamed or removed once released: a browser still
 * running the previous client may be keying on it. The client's type is
 * generated from the OpenAPI document, where this list is the ErrorCode
 * enum (ADR-068).
 */
export const ERROR_CODES = {
  /** No registered address, which every invoice prints (ADR-046, ADR-061). */
  organizationAddressMissing: 'organization_address_missing',
  /** The customer has no billing address to invoice to (ADR-046). */
  customerBillingAddressMissing: 'customer_billing_address_missing',
  /** An invoice charges tax, and the seller has no tax number (ADR-046). */
  organizationTaxNumberMissing: 'organization_tax_number_missing',
  /**
   * The only Owner of an organization with other members cannot leave it
   * or delete their account until another member is Owner (ADR-069).
   */
  lastOwnerWithMembers: 'last_owner_with_members',
  /**
   * The only member of an organization cannot leave it or delete their
   * account while it exists (ADR-069).
   */
  onlyMember: 'only_member',
  /**
   * Deleting an organization needs an export taken in the last 24 hours,
   * or one declined (ADR-070).
   */
  organizationExportRequired: 'organization_export_required',
  /**
   * The deletion day has ended everywhere, so the deletion can no longer
   * be cancelled (ADR-070).
   */
  organizationDeletionUnderWay: 'organization_deletion_under_way',
  /**
   * The password typed to confirm a change is not the account's (ADR-069,
   * ADR-070): the screen marks the field that holds it (#120).
   */
  passwordIncorrect: 'password_incorrect',
  /**
   * Two series could print the same numbers (ADR-073): `details.series`
   * names both, as the API does (`creditNote`), for the screen to mark.
   */
  numberingPrefixShared: 'numbering_prefix_shared',
  /**
   * A series would give a number a document already carries, or a code a
   * lot made here does (ADR-094), or go below the numbers given (ADR-073):
   * `details.series` names it, and
   * `details.lowest` is the least next number accepted, when there is one.
   */
  numberingNumberTaken: 'numbering_number_taken',
  /**
   * Invoices and credit notes are kept in date order, and this one is
   * dated before the latest in its series (ADR-073).
   */
  numberingDateOrder: 'numbering_date_order',
  /** The address is already a member of this organization (ADR-077). */
  alreadyAMember: 'already_a_member',
  /**
   * The address already has a pending invitation here, which can be resent
   * (ADR-077): `details.invitationId` names it.
   */
  alreadyInvited: 'already_invited',
  /**
   * Inviting needs the inviter's own address verified (ADR-077): the screen
   * offers to resend their verification.
   */
  emailUnverified: 'email_unverified',
  /**
   * The organization has issued its 50 invitation links in the last 24
   * hours (ADR-077): `details.at` is when the next one can be.
   */
  invitationsDailyLimit: 'invitations_daily_limit',
  /**
   * The account accepting an invitation is to be deleted (ADR-069,
   * ADR-077): `details.day` is its day, and the page offers Keep my
   * account, then Join.
   */
  accountDeletionScheduled: 'account_deletion_scheduled',
  /**
   * An invitation's link is used, past its days or revoked, all alike
   * (ADR-077): the page shows that it ended, never the field it was
   * accepting with.
   */
  invitationEnded: 'invitation_ended',
  /**
   * New organizations come by invitation on this deployment (ADR-078):
   * the sign-up form and Start an organization are refused, before either
   * reads anything, and the screen explains how to get an invitation.
   */
  registrationClosed: 'registration_closed',
  /**
   * A role is saved after someone else saved it since the editor read it
   * (ADR-080): the message names who, and the screen offers Reload.
   */
  roleChanged: 'role_changed',
  /**
   * A role cannot be deleted while members hold it (ADR-080): the message
   * says how many, and the screen offers Move everyone.
   */
  roleHeld: 'role_held',
  /**
   * A role grants a permission without what it needs held with it
   * (ADR-080), named in the message: the editor ticks needs with each box,
   * so this reaches a screen only out of step with the catalogue.
   */
  permissionRequires: 'permission_requires',
  /**
   * A made role's name is another role's, ignoring case, or reads as a
   * built-in role in one of the app's languages (ADR-080): the editor
   * marks the Name field, and the message says which.
   */
  roleNameUnavailable: 'role_name_unavailable',
  /**
   * The client sent an API revision below the server's (ADR-081): a tab
   * open across a deploy that changed the API. Refused before anything is
   * read or saved, and the screen offers Reload.
   */
  clientOutdated: 'client_outdated',
  /**
   * The client sent an API revision above the server's (ADR-081): the API
   * not deployed yet, or rolled back. Sent with Retry-After.
   */
  apiUpdating: 'api_updating',
  /**
   * The item already has a reorder point (ADR-085), one at most: the
   * dialog offers to change it.
   */
  reorderPointExists: 'reorder_point_exists',
  /**
   * A maximum rule's maximum is not above the reorder point (ADR-085): the
   * dialog marks the Maximum field, since the client compares no
   * quantities (ADR-025).
   */
  reorderMaximumNotAbovePoint: 'reorder_maximum_not_above_point',
  /**
   * A code another item's variant already has (ADR-092, #306's 35): the
   * message names that item, and `details.productId` is it, which the
   * form's Code field links to.
   */
  codeInUse: 'code_in_use',
  /**
   * A document needs a name in a language the organization requires, and an
   * item on it, or one of its variants, has none (ADR-054): the message
   * says which, and `details.productId` is the item either way, whose page
   * holds its names, for a page to link to (ADR-071's amendment, #526).
   */
  itemNameMissing: 'item_name_missing',
  /**
   * The names to choose between, when choosing the language the items are
   * named in, changed since the list was shown (ADR-054, amended for #531):
   * nothing was saved, and the confirmation reads the list again, keeping
   * each choice whose row still stands.
   */
  productNamesChanged: 'product_names_changed',
  /**
   * Taking stock would leave confirmed orders short, and part of the item
   * on the shelf is expired or issued to a run, which no hold draws on
   * (ADR-045, amended by ADR-093): the message says how many, and
   * `details.productId` is the item, whose Where it stands shows which.
   */
  stockNotUsable: 'stock_not_usable',
  /**
   * A new lot whose code the item already has, where the write says the
   * lot must be new, as Count it in's does (ADR-093, 84a; ADR-094): the
   * message names the lot, and Correct the count marks the new lot's
   * code, where one of its lots can be chosen instead.
   */
  lotCodeInUse: 'lot_code_in_use',
  /**
   * A code another lot of the item had before Edit lot details corrected
   * it (ADR-094 amended, R11), typed for a new lot or for another lot: the
   * message names that lot and until when, and `details.lotId` and
   * `details.lotCode` are it, which the receive dialogs offer as Use
   * {code}.
   */
  lotCodeFormer: 'lot_code_former',
  /**
   * A new password has appeared in a known leak, or is too easy to guess
   * (ADR-096): the message says which, and the form marks its new
   * password field, as for password_incorrect (#120).
   */
  passwordRefused: 'password_refused',
  /**
   * Ship follows the latest pick list, and a line's printed lot has left
   * its shelf, expired since, or the quantity sent is not the print's
   * (ADR-097, R8): nothing moved, the message names the lot and the gap,
   * and `details.lineId` is the line, whose Choose lots the dialog opens.
   */
  pickListChanged: 'pick_list_changed',
  /**
   * The organization ships from a printed pick list, and a line sent is
   * not covered by the latest list printed from the place chosen, or no
   * list was (ADR-097, R14): nothing moved, the message says to print or
   * to leave the line out, and `details.lineId` is the first such line.
   */
  pickListNeeded: 'pick_list_needed',
  /**
   * The organization ships from a printed pick list, and a shipment that
   * differs from the list it follows gives no reason (ADR-097, R15):
   * nothing moved, and the dialog shows Why it differs with the message
   * under it and the focus there.
   */
  pickListReasonNeeded: 'pick_list_reason_needed',
  /**
   * A shipment that follows a pick list gives no Picked by while the
   * organization ships from a printed list (ADR-097, R16): at Ship or at
   * a correction, nothing changed; the dialog says it under Picked by,
   * with the focus there.
   */
  pickedByNeeded: 'picked_by_needed',
  /**
   * As picked_by_needed, for Checked by while a second person checks each
   * shipment (R16, S33a): said under Checked by.
   */
  checkedByNeeded: 'checked_by_needed',
  /**
   * Checked by is the same name as Picked by, whatever the capitals,
   * while a second person checks each shipment (R16, S33a): said under
   * Checked by.
   */
  checkedBySamePerson: 'checked_by_same_person',
  /**
   * The organization ships nothing back to a supplier without the
   * supplier's return number, and the return has none (ADR-098, 10a):
   * nothing moved; the dialog shows its red line, focus on the way to the
   * field.
   */
  supplierReturnNumberNeeded: 'supplier_return_number_needed',
  /**
   * A new batch's Expires breaks Record output's rules (ADR-032 amended,
   * #331): later than a lot the run is made from, none where those lots
   * have a day, or today or before; the message says which and the day to
   * give, and the dialog marks Expires.
   */
  outputExpiryRefused: 'output_expiry_refused',
  /**
   * A refusal about one line of a lent or borrowed record (ADR-099, review
   * 11), at Hand over, Take back, Close, Give back or Lost or damaged:
   * nothing moved, `details.lineId` is the line, and `details.lotId` the
   * lot where one is refused, so the dialog says it at that row, never by
   * finding a code in the message's words.
   */
  loanLineRefused: 'loan_line_refused',
  /**
   * Edit location's Inside names a place that holds stock, so nothing can
   * go inside it (#855): the dialog says the message at Inside, the field
   * it refuses, with focus on it (ADR-099, review 12, K10).
   */
  parentHoldsStock: 'parent_holds_stock',
  /**
   * Why no count sheet can start at a place (ADR-101, R2), said at New
   * count sheet's Place to count, as the place is chosen and at Start: it
   * stands for whoever holds goods, which are checked on their record.
   */
  countSheetPlaceHolder: 'count_sheet_place_holder',
  /** As above: the place is retired. */
  countSheetPlaceRetired: 'count_sheet_place_retired',
  /**
   * As above: an open sheet covers the place, itself or one above or under
   * it (I3); the message says the sheet's number.
   */
  countSheetPlaceCovered: 'count_sheet_place_covered',
  /**
   * As above: a retired place under it still holds stock (S4b); the
   * message names the first by its path.
   */
  countSheetRetiredPlaceInside: 'count_sheet_retired_place_inside',
  /** As above: nothing is on hand there. */
  countSheetNothingOnHand: 'count_sheet_nothing_on_hand',
  /** As above: more lines than a sheet holds (A4); the message says how many. */
  countSheetTooManyLines: 'count_sheet_too_many_lines',
  /**
   * Submit count refused for some of its lines (ADR-101, R7, S3a, S7a),
   * nothing written: their stock moved since it was listed, what was
   * counted needs a lot the sheet has none of, or their shelf was retired;
   * the message says which. Or a line refused as the sheet lists it
   * already (R17).
   * `details.lineIds` are the lines, so the review marks them.
   */
  countSheetLinesRefused: 'count_sheet_lines_refused',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

const KNOWN: ReadonlySet<string> = new Set(Object.values(ERROR_CODES));

/**
 * What a few codes carry for the screen to act on, beside the code itself:
 * which series a numbering refusal is about, and the least next number it
 * would accept (ADR-073); the invitation to resend, when the next link can
 * be made, and the day an account is to be deleted (ADR-077). Never
 * words: those are the message's.
 */
export interface ErrorDetails {
  series?: string[];
  lowest?: number;
  invitationId?: string;
  /** A moment, ISO 8601, for the screen to show in its reader's time. */
  at?: string;
  /** A calendar day, YYYY-MM-DD (ADR-052). */
  day?: string;
  /**
   * The item a refusal is about: the one that holds a code already
   * (ADR-092), the one whose name is missing (ADR-071, amended), or the
   * one whose stock is not usable (ADR-093).
   */
  productId?: string;
  /**
   * The lot a refusal is about, with its code as it is now: the one that
   * had a code typed again for another lot (ADR-094 amended, R11).
   */
  lotId?: string;
  lotCode?: string;
  /**
   * The line a refusal is about: an order's (ADR-097, R8, R14), or a lent
   * or borrowed record's (ADR-099, review 11).
   */
  lineId?: string;
  /** The lines a refusal is about: a count sheet's, at Submit (ADR-101). */
  lineIds?: string[];
}

/**
 * A refusal's response body with its code beside the message:
 *
 *     throw new ConflictException(
 *       withCode(t({ id, defaultMessage }), ERROR_CODES.organizationAddressMissing),
 *     );
 */
export function withCode<T extends object>(
  response: T,
  code: ErrorCode,
  details?: ErrorDetails,
): T & { code: ErrorCode; details?: ErrorDetails } {
  return { ...response, code, ...(details ? { details } : {}) };
}

/**
 * The code an exception's response carries, when it is one of ours. Anything
 * else under that key, such as a driver's error code passed on by mistake,
 * stays out of what the client is told.
 */
export function codeOf(response: unknown): ErrorCode | undefined {
  if (typeof response !== 'object' || response === null) return undefined;
  const { code } = response as { code?: unknown };
  return typeof code === 'string' && KNOWN.has(code)
    ? (code as ErrorCode)
    : undefined;
}

/**
 * The details beside a code of ours, and only beside one: a body with no
 * known code says nothing more. Only withCode puts them there, typed.
 */
export function detailsOf(response: unknown): ErrorDetails | undefined {
  return codeOf(response)
    ? (response as { details?: ErrorDetails }).details
    : undefined;
}
