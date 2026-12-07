import {
  Alert,
  Button,
  Link,
  Paper,
  Skeleton,
  Stack,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import type { Partner } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { ActionsHeader } from '../components/actions-header';
import { EmptyState } from '../components/empty-state';
import { ExportButton } from '../components/export-button';
import { FilterChips } from '../components/filter-chips';
import { FilterRow, type QuickFilter } from '../components/filter-row';
import { ListTable } from '../components/list-table';
import { NAME_COLUMN } from '../components/name-column';
import { PageHeader } from '../components/page-header';
import { StatusChip } from '../components/status-chip';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { withQuery } from '../lib/api';
import type { PartnerKind } from '../lib/api-names';
import { NO_VALUE } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { oneOf, useListFilters } from '../lib/use-list-filters';
import { useListSearch, withSearch } from '../lib/use-list-search';
import { useResource } from '../lib/use-resource';
import { CreatePartnerDialog } from './create-partner-dialog';
import { EditPartnerDialog } from './edit-partner-dialog';
import { partnerLabels } from './partner-labels';

/**
 * Customers or Suppliers, kept in the address as `?kind=` (ADR-091), as
 * the search is; everyone when it is left out.
 */
const ADDRESS_FILTERS = {
  kind: oneOf<PartnerKind | ''>(['', 'customer', 'supplier'], ''),
};

/**
 * The directory of everyone the organization trades with (ADR-026).
 *
 * One list, no customer/supplier split: the same firm is often both. Each
 * row shows its labels, Customer and Supplier, by what it counts as, and
 * Customers or Suppliers narrows the list to them, both asked of the
 * server's one rule, a mark or its orders and runs, never worked out here
 * (ADR-026, amended for #818, R4, R12).
 *
 * Retired partners are listed here rather than hidden. This is a directory,
 * and a name that vanished is harder to explain than one shown as inactive.
 * The order form is where the filter belongs, because that is the one place an
 * inactive partner would be a mistake.
 */
export function PartnersPage() {
  const intl = useIntl();
  const can = useCan();
  const navigate = useNavigate();

  /**
   * Searched on the server (ADR-056, amended), as the lookup finds a
   * partner: by the name, accent-free and by pinyin, the code and the tax
   * ID, the things a person is likely to have in hand, best match first.
   * From the address too: the lookup's "Show all" opens it narrowed.
   */
  const { text, setText, search } = useListSearch();
  const [{ kind }, setFilters] = useListFilters(ADDRESS_FILTERS);
  // One query for the list and its export, so the file keeps what the list
  // shows (ADR-057).
  const filtered = { kind: kind || undefined };
  const {
    data: items,
    error,
    refused,
    loading,
    reload,
  } = useResource<Partner[]>(
    withSearch(withQuery('/partners', filtered), search),
  );
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Partner | null>(null);

  const canCreate = can('partners.create');
  const canEdit = can('partners.update');
  const showSkeleton = useDelayedFlag(loading);
  const [retiredOnly, setRetiredOnly] = useState(false);

  /**
   * Narrowed here, as on Products: the answer arrives whole. Retired
   * partners stay listed by default.
   */
  const retired = (items ?? []).filter((partner) => !partner.isActive).length;
  const shown = useMemo(
    () => (items ?? []).filter((partner) => !retiredOnly || !partner.isActive),
    [items, retiredOnly],
  );

  const exportPath = withQuery('/partners/export', {
    ...filtered,
    retired: retiredOnly ? 'true' : undefined,
  });

  const kindLabels: Record<PartnerKind, string> = {
    customer: intl.formatMessage({
      id: 'partners.filter.customers',
      defaultMessage: 'Customers',
    }),
    supplier: intl.formatMessage({
      id: 'partners.filter.suppliers',
      defaultMessage: 'Suppliers',
    }),
  };
  const retiredLabel = intl.formatMessage({
    id: 'common.retired',
    defaultMessage: 'Retired',
  });
  // What No results names (design language, States): each filter on, as
  // its button and chip show it, and what was typed, as Supplier returns
  // names them; Show all partners clears them in one press.
  const filtersOn = [
    kind && kindLabels[kind],
    retiredOnly && retiredLabel,
    search &&
      intl.formatMessage(
        { id: 'partners.empty.searched', defaultMessage: '“{text}”' },
        { text: search },
      ),
  ].filter((name): name is string => !!name);
  const narrowed = !!kind || retiredOnly;
  const showAll = () => {
    setText('');
    setFilters({ kind: '' });
    setRetiredOnly(false);
  };

  /** Customers and Suppliers, one at a time: pressed again, everyone. */
  const kindFilter = (of: PartnerKind, label: string): QuickFilter => ({
    id: of,
    label,
    pressed: kind === of,
    onToggle: () => setFilters({ kind: kind === of ? '' : of }),
  });

  if (refused) {
    return (
      <RevisionRefusalPage failure={refused} onRetry={() => void reload()} />
    );
  }

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage({
          id: 'layout.nav.partners',
          defaultMessage: 'Partners',
        })}
        actions={
          <>
            {/* What the list shows, its search, Customers or Suppliers
                and Retired, with billing addresses (ADR-057). */}
            <ExportButton path={withSearch(exportPath, search)} />
            <Button
              variant="text"
              disabled={loading}
              onClick={() => void reload()}
            >
              {intl.formatMessage({
                id: 'common.refresh',
                defaultMessage: 'Refresh',
              })}
            </Button>
            {canCreate && (
              <Button onClick={openDialog(() => setCreating(true))}>
                {intl.formatMessage({
                  id: 'partners.add',
                  defaultMessage: 'Add partner',
                })}
              </Button>
            )}
          </>
        }
      />

      <FilterRow
        search={{
          label: intl.formatMessage({
            id: 'inventory.search',
            defaultMessage: 'Search',
          }),
          value: text,
          onChange: setText,
        }}
        quick={[
          kindFilter('customer', kindLabels.customer),
          kindFilter('supplier', kindLabels.supplier),
          {
            id: 'retired',
            label: retiredLabel,
            count: retired,
            pressed: retiredOnly,
            onToggle: () => setRetiredOnly((on) => !on),
          },
        ]}
      />

      {/* The filter on, as a chip its × removes (design language, Filters). */}
      <FilterChips
        chips={[
          !!kind && {
            id: 'kind',
            label: kindLabels[kind],
            onRemove: () => setFilters({ kind: '' }),
          },
        ]}
      />

      {error && <Alert severity="error">{error}</Alert>}

      <Paper variant="outlined">
        {loading ? (
          <Stack sx={{ p: 2 }} spacing={1}>
            {showSkeleton ? (
              <>
                <Skeleton height={48} />
                <Skeleton height={48} />
              </>
            ) : null}
          </Stack>
        ) : shown.length ? (
          <ListTable
            label={intl.formatMessage({
              id: 'layout.nav.partners',
              defaultMessage: 'Partners',
            })}
            size="small"
          >
            <TableHead>
              <TableRow>
                <TableCell {...NAME_COLUMN}>
                  {intl.formatMessage({
                    id: 'common.name',
                    defaultMessage: 'Name',
                  })}
                </TableCell>
                <TableCell>
                  {intl.formatMessage({
                    id: 'partners.code',
                    defaultMessage: 'Code',
                  })}
                </TableCell>
                <TableCell>
                  {intl.formatMessage({
                    id: 'partners.taxId',
                    defaultMessage: 'Tax ID',
                  })}
                </TableCell>
                <TableCell>
                  {/* What it counts as, by a mark or an order: the words
                      of Edit's line, where "They are" names the ticks
                      alone (review 49). */}
                  {intl.formatMessage({
                    id: 'partners.labels',
                    defaultMessage: 'Counts as',
                  })}
                </TableCell>
                <TableCell>
                  {intl.formatMessage({
                    id: 'common.status',
                    defaultMessage: 'Status',
                  })}
                </TableCell>
                {/* The column exists only when it can hold anything. An empty
                  actions column is a promise the screen cannot keep. */}
                {canEdit && (
                  <ActionsHeader align="right">
                    {intl.formatMessage({
                      id: 'common.edit',
                      defaultMessage: 'Edit',
                    })}
                  </ActionsHeader>
                )}
              </TableRow>
            </TableHead>

            <TableBody>
              {shown.map((partner) => (
                <TableRow key={partner.id} hover>
                  <TableCell>
                    <Link component={RouterLink} to={`/partners/${partner.id}`}>
                      {partner.name}
                    </Link>
                  </TableCell>

                  {/* An em dash rather than an empty cell: blank reads as a
                    rendering fault, and every one of these is optional. */}
                  <TableCell>{partner.code ?? NO_VALUE}</TableCell>
                  <TableCell>{partner.taxId ?? NO_VALUE}</TableCell>
                  <TableCell>
                    <LabelsCell labels={partnerLabels(partner, intl)} />
                  </TableCell>

                  <TableCell>
                    {partner.isActive ? (
                      intl.formatMessage({
                        id: 'common.active',
                        defaultMessage: 'Active',
                      })
                    ) : (
                      // Retired rather than deleted: a partner referenced by
                      // an order cannot be removed without inventing gaps in
                      // the history the order exists to record.
                      <StatusChip
                        tone="neutral"
                        label={intl.formatMessage({
                          id: 'common.retired',
                          defaultMessage: 'Retired',
                        })}
                      />
                    )}
                  </TableCell>

                  {canEdit && (
                    <TableCell align="right">
                      <Button
                        variant="text"
                        size="small"
                        onClick={openDialog(() => setEditing(partner))}
                      >
                        {intl.formatMessage({
                          id: 'common.edit',
                          defaultMessage: 'Edit',
                        })}
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        ) : (
          <EmptyState
            learnMore={{ guide: 'partners', section: 'add' }}
            action={
              narrowed || search ? (
                <Button variant="text" onClick={showAll}>
                  {intl.formatMessage({
                    id: 'partners.empty.showAll',
                    defaultMessage: 'Show all partners',
                  })}
                </Button>
              ) : undefined
            }
          >
            {narrowed
              ? intl.formatMessage(
                  {
                    id: 'partners.empty.noneMatch',
                    defaultMessage: 'No partners match: {filters}.',
                  },
                  { filters: intl.formatList(filtersOn) },
                )
              : search || items?.length
                ? intl.formatMessage({
                    id: 'inventory.noMatch',
                    defaultMessage: 'Nothing matches that search.',
                  })
                : intl.formatMessage({
                    id: 'partners.empty',
                    defaultMessage:
                      'No partners yet. Add the firms you buy from and sell to — an order needs one before it can be raised. The same partner can be both.',
                  })}
          </EmptyState>
        )}
      </Paper>

      <CreatePartnerDialog
        open={creating}
        onClose={() => setCreating(false)}
        // The partner's page in the list's place: Back returns to Partners.
        onCreated={(id) => void navigate(`/partners/${id}`)}
      />

      {/**
       * Keyed here rather than on the Dialog inside: a key remounts the
       * component it is written on, and the state lives in this one. On the
       * inner Dialog it rebuilt MUI's element while useState kept its first
       * value — seeded from a null partner, so the form opened empty.
       */}
      <EditPartnerDialog
        key={editing?.id}
        partner={editing}
        onClose={() => setEditing(null)}
        onSaved={reload}
      />
    </Stack>
  );
}

/** A row's labels, Customer and Supplier, or a dash for neither. */
function LabelsCell({ labels }: { labels: string[] }) {
  if (!labels.length) return NO_VALUE;
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.5 }}>
      {labels.map((label) => (
        <StatusChip key={label} tone="neutral" label={label} />
      ))}
    </Stack>
  );
}
