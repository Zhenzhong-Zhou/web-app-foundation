import { useState } from 'react';
import { useIntl } from 'react-intl';

import type { PickList, PickListEnvelope } from '../api/types.gen';
import { usePdfLinks } from '../components/pdf-links';
import { api, ApiError, messageFor } from '../lib/api';
import { useFailureWords } from '../lib/use-failure-words';

/**
 * Printing a sale's pick list (ADR-097, R6), from its page or from Ship:
 * the print is made and stored, then its PDF opens in a new tab, in the
 * app's language (5a), as every document's Print does (usePdfLinks).
 *
 * The tab is opened as the button is pressed, before anything is asked,
 * and sent to the PDF once the print exists: a browser blocks a tab a
 * page opens after waiting on the network. Without a tab, a blocker's
 * doing, the print is still made, and the page's line opens it.
 * Refused or failed, the tab closes and nothing was stored.
 *
 * `printing` holds the button quiet while the list is made, so a double
 * press cannot make two different lists.
 */
export function usePrintPickList(
  orderId: string,
  onPrinted: (pickList: PickList) => Promise<void> | void,
) {
  const intl = useIntl();
  const links = usePdfLinks();
  const [printing, setPrinting] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const error = useFailureWords(failure, (caught) =>
    caught instanceof ApiError
      ? messageFor(caught)
      : intl.formatMessage({
          id: 'orders.pickList.failed',
          defaultMessage:
            'The pick list could not be made. Nothing was stored.',
        }),
  );

  /**
   * Prints from the place `where` gives, or says that nothing on the
   * order can be picked where it gives none. Settles once the list is
   * made, or refused.
   */
  async function print(
    where: () => Promise<string | null> | string | null,
  ): Promise<void> {
    if (printing) return;
    // Opened while the press still counts as one (see above); its opener
    // let go, as a link's rel="noopener" does.
    const tab = window.open('', '_blank');
    if (tab) {
      tab.opener = null;
      tab.document.title = intl.formatMessage({
        id: 'orders.pickList.making',
        defaultMessage: 'Making the list…',
      });
    }
    setPrinting(true);
    setFailure(null);

    try {
      const fromLocationId = await where();
      if (!fromLocationId) {
        tab?.close();
        setFailure(
          intl.formatMessage({
            id: 'orders.ship.nothingAnywhere',
            defaultMessage:
              'Nothing on this order can ship: no place marked available holds any of it.',
          }),
        );
        return;
      }
      const { pickList } = await api<PickListEnvelope>(
        `/orders/${orderId}/pick-lists`,
        { method: 'POST', body: JSON.stringify({ fromLocationId }) },
      );
      if (tab) {
        tab.location.href = links(
          `/orders/${orderId}/pick-lists/${pickList.id}/pdf`,
        ).print;
      }
      await onPrinted(pickList);
    } catch (caught) {
      tab?.close();
      setFailure(caught);
    } finally {
      setPrinting(false);
    }
  }

  return { printing, error, print };
}
