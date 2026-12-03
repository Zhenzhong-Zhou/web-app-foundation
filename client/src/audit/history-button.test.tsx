import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { AuditRecord } from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { HistoryButton } from './history-button';

const ENTRY: AuditRecord = {
  id: 'audit-1',
  action: 'product.variant_updated',
  actionName: 'Item variant updated',
  resourceType: 'product',
  resourceTypeName: 'Item',
  resourceId: 'product-1',
  resourceLabel: 'Widget',
  actorId: 'user-1',
  actorEmail: 'owner@alpha.example.com',
  actorName: 'Owner',
  actorPhotoFileId: null,
  payload: { sku: { from: 'WIDGET-1', to: 'RENAMED-1' } },
  details: [
    {
      field: 'Code',
      changed: true,
      from: { text: 'WIDGET-1' },
      value: { text: 'RENAMED-1' },
    },
  ],
  ip: null,
  userAgent: null,
  createdAt: new Date().toISOString(),
};

function renderButton(permissions: string[]) {
  return renderWithAuth(
    <MemoryRouter>
      <HistoryButton resourceId="product-1" />
    </MemoryRouter>,
    { permissions },
  );
}

describe('HistoryButton', () => {
  it('shows this record history in a drawer', async () => {
    const requested: URL[] = [];

    server.use(
      http.get('/api/v1/audit', ({ request }) => {
        requested.push(new URL(request.url));
        return HttpResponse.json({ entries: [ENTRY], nextCursor: null });
      }),
    );

    renderButton(['audit.view']);
    await userEvent.click(screen.getByRole('button', { name: 'History' }));

    expect(await screen.findByText('Item variant updated')).toBeInTheDocument();
    // Each code in an element of its own, kept whole (ADR-081).
    expect(screen.getByText(/^Code:/)).toHaveTextContent(
      'Code: WIDGET-1 → RENAMED-1',
    );

    // Scoped to this record, or the drawer is the whole organization's log.
    expect(requested[0].searchParams.get('resourceId')).toBe('product-1');
  });

  // A screen reader names the panel by its heading, not just "dialog" (#549).
  it('names its panel by its heading', async () => {
    server.use(
      http.get('/api/v1/audit', () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );

    renderButton(['audit.view']);
    await userEvent.click(screen.getByRole('button', { name: 'History' }));

    expect(
      await screen.findByRole('dialog', { name: 'History' }),
    ).toBeInTheDocument();
  });

  // The drawer is the short answer; the audit page keeps the filters.
  it('links out to the full audit log for this record', async () => {
    server.use(
      http.get('/api/v1/audit', () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );

    renderButton(['audit.view']);
    await userEvent.click(screen.getByRole('button', { name: 'History' }));

    expect(
      await screen.findByRole('link', { name: 'Open in audit log' }),
    ).toHaveAttribute('href', '/audit?resourceId=product-1');
    expect(screen.getByText('No recorded changes.')).toBeInTheDocument();
  });

  it('is absent without audit.view', () => {
    renderButton([]);

    expect(
      screen.queryByRole('button', { name: 'History' }),
    ).not.toBeInTheDocument();
  });
});
