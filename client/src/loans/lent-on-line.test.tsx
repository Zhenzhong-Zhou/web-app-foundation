import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { PileLentOn } from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
import { TakeItBackFirst } from './lent-on-line';

const on = (index: number): PileLentOn => ({
  lentRecordId: `record-${index}`,
  number: `LN-00001${index}`,
  partnerId: 'partner-acme',
  holderName: 'Acme Retail',
  expectedBack: '2026-12-14',
  quantity: '4.0000',
});

describe('TakeItBackFirst (review 37)', () => {
  it('names the one record to take it back on, a link to it', () => {
    renderWithAuth(
      <MemoryRouter>
        <TakeItBackFirst records={[on(2)]} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/^Take it back on/)).toHaveTextContent(
      'Take it back on LN-000012 first',
    );
    expect(screen.getByRole('link', { name: 'LN-000012' })).toHaveAttribute(
      'href',
      '/lent-records/record-2',
    );
  });

  it('says its record, with several, each linked on the line beside it', () => {
    renderWithAuth(
      <MemoryRouter>
        <TakeItBackFirst records={[on(2), on(4)]} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Take it back on its record first')).toBeVisible();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
