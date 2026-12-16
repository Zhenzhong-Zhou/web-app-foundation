import {
  Alert,
  Box,
  Button,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { useIntl } from 'react-intl';

import type { Location } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { EmptyState } from '../components/empty-state';
import { PageHeader } from '../components/page-header';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { placePaths } from '../inventory/stock-places';
import { openDialog } from '../lib/open-dialog';
import { treeOf } from '../lib/tree';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useResource } from '../lib/use-resource';
import { CreateLocationDialog } from './create-location-dialog';
import { EditLocationDialog } from './edit-location-dialog';
import { holderPlaceName, ofOurOwn } from './holders';
import { LocationNode } from './location-node';
import { SiteAddressDialog } from './site-address-dialog';

/**
 * Where the layout is set up. Unremarkable on its own, and the thing that
 * makes the inventory screen usable: stock has to go somewhere, and until this
 * existed the only way to create that somewhere was curl.
 *
 * Loading and dialog state only — the tree itself is LocationNode's, which is
 * recursive and has nothing to do with either.
 */
export function LocationsPage() {
  const intl = useIntl();
  const can = useCan();

  const {
    data: items,
    error,
    refused,
    loading,
    reload,
  } = useResource<Location[]>('/locations');
  const [creatingUnder, setCreatingUnder] = useState<Location | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Location | null>(null);
  const [addressing, setAddressing] = useState<Location | null>(null);

  const canEdit = can('locations.update');
  const canCreate = can('locations.create');
  const showSkeleton = useDelayedFlag(loading);

  // Our own places as their tree; the places that stand for whoever holds
  // goods lent apart, made by their records, never edited here (ADR-099).
  const ours = (items ?? []).filter(ofOurOwn);
  const withOthers = (items ?? []).filter((location) => !ofOurOwn(location));
  const childrenOf = treeOf(ours);
  const roots = childrenOf(null);
  // Movements is stock.view's: without it, no place is a link (#853).
  const movements = can('stock.view') ? placePaths(ours) : null;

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
          id: 'layout.nav.locations',
          defaultMessage: 'Locations',
        })}
        actions={
          <>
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
                  id: 'locations.add',
                  defaultMessage: 'Add location',
                })}
              </Button>
            )}
          </>
        }
      />

      {error && <Alert severity="error">{error}</Alert>}

      <Paper variant="outlined">
        {loading ? (
          <Stack sx={{ p: 2 }} spacing={1}>
            {showSkeleton ? (
              <>
                <Skeleton height={40} />
                <Skeleton height={40} />
              </>
            ) : null}
          </Stack>
        ) : roots.length ? (
          <Box>
            {roots.map((location) => (
              <LocationNode
                key={location.id}
                location={location}
                childrenOf={childrenOf}
                depth={0}
                movements={movements}
                canCreate={canCreate}
                canEdit={canEdit}
                onEdit={setEditing}
                onAddress={setAddressing}
                onAddChild={(parent) => {
                  setCreatingUnder(parent);
                  setCreating(true);
                }}
              />
            ))}
          </Box>
        ) : (
          <EmptyState learnMore={{ guide: 'locations', section: 'add' }}>
            {intl.formatMessage({
              id: 'locations.empty',
              defaultMessage:
                'No locations yet. Start with a site — a building or an address. You can add zones, aisles, and bins inside it later, or leave it as one room.',
            })}
          </EmptyState>
        )}
      </Paper>

      {/* No Edit, Retire, Address or Add inside: the server refuses each,
          since only a lent record moves goods there (ADR-099, R1). */}
      {withOthers.length > 0 && (
        <Stack component="section" aria-labelledby="with-others" spacing={1}>
          <Typography id="with-others" variant="h6" component="h2">
            {intl.formatMessage({
              id: 'locations.withOthers',
              defaultMessage: 'With others',
            })}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {intl.formatMessage({
              id: 'locations.withOthers.help',
              defaultMessage:
                'A lent record or a consignment record makes these places the first time goods go to whoever holds them. Their goods move only on such a record, in Lent and borrowed.',
            })}
          </Typography>
          <Paper variant="outlined">
            {withOthers.map((location, index) => (
              <Typography
                key={location.id}
                sx={{
                  py: 1.5,
                  px: 2,
                  borderTop: index === 0 ? undefined : '1px solid',
                  borderColor: 'divider',
                }}
              >
                {holderPlaceName(location, intl)}
              </Typography>
            ))}
          </Paper>
        </Stack>
      )}

      <CreateLocationDialog
        open={creating}
        parent={creatingUnder}
        onClose={() => setCreating(false)}
        onCreated={reload}
      />

      {/**
       * Keyed here rather than on the Dialog inside: a key remounts the
       * component it is written on, and the state lives in this one. On the
       * inner Dialog it rebuilt MUI's element while useState kept its first
       * value — seeded from a null location, so the form opened empty.
       */}
      <EditLocationDialog
        key={editing?.id}
        location={editing}
        locations={ours}
        onClose={() => setEditing(null)}
        onSaved={reload}
      />

      {/* Keyed for the same reason as the edit dialog above. */}
      <SiteAddressDialog
        key={addressing?.id}
        site={addressing}
        onClose={() => setAddressing(null)}
        onSaved={reload}
      />
    </Stack>
  );
}
