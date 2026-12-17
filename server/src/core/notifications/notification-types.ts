/**
 * What a notification can be about.
 *
 * A closed vocabulary like AUDIT_ACTIONS, for the same reason: a typo in a
 * string literal is a filter that silently matches nothing.
 */
export const NOTIFICATION_TYPES = {
  /** A run closed with a line well off plan (ADR-032). */
  PRODUCTION_VARIANCE: 'production.variance',
  /** An order line will not be fulfilled in full (ADR-034). */
  ORDER_LINE_CLOSED_SHORT: 'order.line_closed_short',
  /** A licence expires in 60, 30 or 7 days, or today (ADR-064). */
  LICENCE_EXPIRING: 'licence.expiring',
  /** One item or several fell below their reorder point (ADR-085). */
  STOCK_LOW: 'stock.low',
  /** A lent record, or several, turned late back (ADR-099, R14). */
  LENT_RECORD_LATE: 'lent_record.late',
  /** A borrowed record, or several, turned late to give back (ADR-099, R14). */
  BORROWED_RECORD_LATE: 'borrowed_record.late',
  /** A consignment record went past its next report's day (ADR-099, amended, R15). */
  CONSIGNMENT_RECORD_LATE: 'consignment_record.late',
  /** Somebody signed in. The strongest takeover signal there is. */
  SESSION_CREATED: 'account.session_created',
  PASSWORD_CHANGED: 'account.password_changed',
  /** Distinct from changed: a reset you did not request is an attack (ADR-022). */
  PASSWORD_RESET: 'account.password_reset',
  /** Someone you invited has joined (ADR-079): the inviter's alone. */
  INVITATION_ACCEPTED: 'invitation.accepted',
} as const;

export type NotificationType =
  (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];
