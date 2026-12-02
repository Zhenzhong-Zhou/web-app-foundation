import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LotTaken } from './lot-taken';

/**
 * A lot Ship or Release will take, as their lines list it (ADR-094, D2),
 * and never "expires" of a day already past (ADR-097, R3).
 */
describe('LotTaken', () => {
  const LOT = {
    code: 'CALM-2609',
    expiry: 'date',
    expiresAt: '2028-09-30',
    take: '50.0000',
    expired: false,
  } as const;

  it('says when a lot expires, its quantity as the page writes it', () => {
    const { container } = render(<LotTaken lot={LOT} />);

    expect(container).toHaveTextContent('CALM-2609 (expires Sep 30, 2028): 50');
  });

  it('says a lot the server reads as expired expired, never that it expires', () => {
    const { container } = render(
      <LotTaken
        lot={{
          ...LOT,
          code: 'CALM-2410',
          expiresAt: '2026-10-26',
          take: '6.0000',
          expired: true,
        }}
      />,
    );

    expect(container).toHaveTextContent('CALM-2410 (expired Oct 26, 2026): 6');
    expect(container).not.toHaveTextContent('expires');
  });
});
