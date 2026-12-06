import type { SupplierReturnLine } from '../api/types.gen';
import type { SupplierReturnAnswer } from '../lib/api-names';

/**
 * Whether an answer chosen in the dialog, not yet recorded, would leave its
 * purchase waiting (S19a): it went back wanting Replace, the purchase line
 * still expects some of it, as the server says, and the answer is not
 * Replace. Once recorded, the read's `replacement` says it.
 */
export function leavesPurchaseWaiting(
  line: SupplierReturnLine,
  answer: SupplierReturnAnswer | null,
): boolean {
  return (
    answer !== null && answer !== 'replace' && line.replacementToCome !== null
  );
}
