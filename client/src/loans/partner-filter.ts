import type { PartnerDetail } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { useResource } from '../lib/use-resource';

/**
 * The partner a tab is filtered to (S22a), named for its chip: from a row
 * that names it, else by the partner's own read for whoever may see
 * partners, as Movements names a document; null until known. A partner's
 * page's See all sets it in the address, and the chip's × removes it.
 */
export function usePartnerName(
  partnerId: string,
  rows:
    | readonly { partnerId: string | null; partnerName: string | null }[]
    | null
    | undefined,
): string | null {
  const seesPartners = useCan()('partners.view');
  const listed =
    rows?.find((row) => partnerId && row.partnerId === partnerId)
      ?.partnerName ?? null;
  const read =
    useResource<PartnerDetail>(
      partnerId && seesPartners && rows?.length === 0
        ? `/partners/${partnerId}`
        : null,
    ).data?.name ?? null;
  return listed ?? read;
}
