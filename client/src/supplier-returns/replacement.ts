import type { SupplierReturnLine } from '../api/types.gen';
import type { SupplierReturnAnswer } from '../lib/api-names';

/**
 * Whether a line answered this way leaves its purchase waiting (S19a): it
 * went back wanting Replace, the purchase line still expects some of it,
 * as the server says, and the answer is not Replace.
 */
export function leavesPurchaseWaiting(
  line: SupplierReturnLine,
  answer: SupplierReturnAnswer | null,
): boolean {
  return (
    answer !== null && answer !== 'replace' && line.replacementToCome !== null
  );
}

/**
 * Whether a line's replacement is one its purchase does not expect (S19a):
 * it asked for Credit or Nothing, so its ship back added nothing to the
 * purchase line, and the supplier answered Replace.
 */
export function replacementNotExpected(line: SupplierReturnLine): boolean {
  return (
    line.orderLineId !== null &&
    line.answer === 'replace' &&
    line.answerWanted !== 'replace'
  );
}
