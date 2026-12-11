import { HttpException } from '@nestjs/common';

import {
  codeOf,
  detailsOf,
  ERROR_CODES,
  withCode,
} from '../../common/error-codes';
import type { t } from '../../i18n/translate';

/**
 * A refusal said at one line of a record (review 11): the message, with
 * the line and, where one is refused, the lot, by their ids, so the dialog
 * places it by them, never by the words.
 */
export function atLine(
  message: ReturnType<typeof t>,
  lineId: string,
  lotId?: string | null,
) {
  return withCode(message, ERROR_CODES.loanLineRefused, {
    lineId,
    ...(lotId ? { lotId } : {}),
  });
}

/**
 * A refusal at a line, its line named as the dialog names it: Raise and
 * hand over now's lines are its items until the record exists (planNow),
 * so a line's id becomes its item's. Anything else is returned as it is.
 */
export function atLineNamed(
  caught: unknown,
  rename: ReadonlyMap<string, string>,
): unknown {
  if (!(caught instanceof HttpException)) return caught;
  const response = caught.getResponse();
  if (codeOf(response) !== ERROR_CODES.loanLineRefused) return caught;
  const details = detailsOf(response);
  const lineId = details?.lineId && rename.get(details.lineId);
  if (!lineId) return caught;
  return new HttpException(
    { ...(response as object), details: { ...details, lineId } },
    caught.getStatus(),
  );
}
