import { api, ApiError, isRevisionRefusal, messageFor } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/** Why the sheet did not take an action, as the page says it. */
export interface SheetRefusal {
  message: string;
  /** The lines it is about, to name and mark; often none. */
  lineIds: string[];
}

type Outcome<T> = { done: T } | { refused: SheetRefusal };

/**
 * A sheet's action, Submit, Count again, Cancel, a line's why or a line
 * added (ADR-101). Refused because the sheet or its stock has changed since
 * (409), it is the page's to say, over the sheet read again; any other
 * failure stays in the dialog, to be tried again there.
 */
export function useSheetAction<T>(
  onDone: (result: T) => void | Promise<void>,
  onRefused: (refusal: SheetRefusal) => void | Promise<void>,
) {
  const { submitting, error, reset, submit } = useSubmit<Outcome<T>>(
    (outcome) =>
      'refused' in outcome ? onRefused(outcome.refused) : onDone(outcome.done),
  );

  const send = (method: 'POST' | 'PUT') => (path: string, body?: unknown) =>
    submit(async () => {
      try {
        return {
          done: await api<T>(path, {
            method,
            ...(body !== undefined && { body: JSON.stringify(body) }),
          }),
        };
      } catch (caught) {
        if (isRevisionRefusal(caught)) throw caught;
        if (caught instanceof ApiError && caught.status === 409) {
          return {
            refused: {
              message: messageFor(caught),
              lineIds: caught.details?.lineIds ?? [],
            },
          };
        }
        throw caught;
      }
    });

  return { submitting, error, reset, post: send('POST'), put: send('PUT') };
}
