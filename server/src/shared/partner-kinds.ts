/**
 * What a partner counts as, a customer or a supplier (ADR-026's amendment
 * for #818, R5): the two a list narrows to, `?kind=customer` and
 * `?kind=supplier`. Here rather than in modules/partners, since core's
 * audit words name them too, and core may not import a module (#730).
 */
export const PARTNER_KINDS = ['customer', 'supplier'] as const;

export type PartnerKind = (typeof PARTNER_KINDS)[number];
