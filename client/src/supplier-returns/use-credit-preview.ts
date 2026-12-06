import type { SupplierReturnCreditPreview } from '../api/types.gen';
import { messageFor } from '../lib/api';
import { useDebouncedRead } from '../lib/use-debounced-read';
import type { RaiseBody } from './raise-body';

/**
 * The credit expected as the server works it out (S3b; ADR-055): asked a
 * moment after the lines stop changing, only the answer to what is entered
 * now drawn, the last one greyed while the next is worked out. Null asks
 * nothing: a reader without orders.view_prices, or nothing to ask yet.
 */
export function useCreditPreview(body: RaiseBody | null): {
  preview: SupplierReturnCreditPreview | null;
  /** The figure drawn is an earlier question's, the newest still out. */
  working: boolean;
  /** Why the newest could not be worked out, said beside the figure. */
  failure: string | null;
} {
  const request = body && JSON.stringify(body);
  const answer = useDebouncedRead<{ credit: SupplierReturnCreditPreview }>(
    request ? { path: '/supplier-returns/preview', body: request } : null,
  );
  if (!request) return { preview: null, working: false, failure: null };
  const current = answer?.question.body === request;
  return {
    preview: answer?.value?.credit ?? null,
    working: !current,
    failure:
      current && answer && !answer.value ? messageFor(answer.failure) : null,
  };
}
