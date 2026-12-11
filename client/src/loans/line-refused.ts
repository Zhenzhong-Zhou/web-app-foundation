import { ApiError, hasCode } from '../lib/api';

/**
 * The line, and the lot, a loans refusal is about, by the ids its code
 * carries (`loan_line_refused`, review 11): Hand over, Take back, Close,
 * Give back and Lost or damaged say it at that row, never by finding a
 * code in the words, where VITC-100 would match VITC-1000. Null where the
 * refusal names no line.
 */
export function lineRefused(
  caught: unknown,
): { lineId: string; lotId: string | null } | null {
  if (
    !(caught instanceof ApiError) ||
    !hasCode(caught.code ?? null, 'loan_line_refused') ||
    !caught.details?.lineId
  ) {
    return null;
  }
  return { lineId: caught.details.lineId, lotId: caught.details.lotId ?? null };
}
