import { OFFER_BACK } from '../lib/offer-back';

/**
 * The router state a link passes to a lot's page so that the page, once it
 * has read the lot, puts focus on Return to supplier… (ADR-098, R9; the
 * second board's ways in): an expired lot's "send it back to its
 * supplier". It offers Back, as every link inside the app to a page does.
 */
export const TO_RETURN_TO_SUPPLIER = {
  ...OFFER_BACK,
  returnToSupplier: true,
} as const;

/** Whether the link that opened the lot's page asked for Return to supplier…. */
export function wantsReturnToSupplier(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'returnToSupplier' in state &&
    state.returnToSupplier === true
  );
}
