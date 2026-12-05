import { Dialog, DialogContent, Skeleton } from '@mui/material';

import type { LotTrace } from '../api/types.gen';
import { useResource } from '../lib/use-resource';
import {
  NoPurchaseReturnDialog,
  type ReturnedItem,
} from './no-purchase-return-dialog';
import { ReturnToSupplierDialog } from './return-to-supplier-dialog';

/**
 * Return to supplier… from a lot's page or a Stock row (ADR-098; the
 * second board's ways in): a lot received on one purchase opens that
 * purchase's dialog, the lot chosen; any other stock the dialog with no
 * purchase, offering first whoever its receipt names (ADR-094). A lot's
 * sources are read here unless its page already has them.
 */
export function ReturnToSupplierLauncher({
  item,
  sources,
  canSeePrices,
  onClose,
}: {
  item: ReturnedItem;
  /** The lot's trace's sources, where the page has read them. */
  sources?: LotTrace['sources'];
  canSeePrices: boolean;
  onClose: () => void;
}) {
  const lotId = item.lot?.id ?? null;
  const { data } = useResource<LotTrace>(
    lotId && !sources ? `/stock/lots/${lotId}/trace` : null,
  );
  const known = lotId ? (sources ?? data?.sources ?? null) : [];

  if (known === null) {
    // The lot's sources still coming: the dialog's room, not a jump.
    return (
      <Dialog open onClose={onClose} fullWidth maxWidth="sm">
        <DialogContent>
          <Skeleton height={160} />
        </DialogContent>
      </Dialog>
    );
  }

  const receipts = known.filter((source) => source.kind === 'receipt');
  const purchases = new Set(receipts.map((source) => source.orderId));
  const onePurchase =
    receipts.length > 0 && purchases.size === 1 && !purchases.has(null)
      ? receipts[0]!.orderId
      : null;

  if (onePurchase) {
    return (
      <ReturnToSupplierDialog
        open
        orderId={onePurchase}
        focusLotId={lotId ?? undefined}
        canSeePrices={canSeePrices}
        onClose={onClose}
      />
    );
  }

  // Whom the receipts name, when they name one supplier (ADR-094).
  const named = new Set(
    receipts.flatMap((source) => (source.partnerId ? [source.partnerId] : [])),
  );
  return (
    <NoPurchaseReturnDialog
      open
      item={item}
      suggestedPartnerId={named.size === 1 ? [...named][0] : null}
      canSeePrices={canSeePrices}
      onClose={onClose}
    />
  );
}
