import { render } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { usePinnedFoot } from './foot-room';

const pinned = () =>
  document.documentElement.style.getPropertyValue('--pinned-foot');

/** Something pinned at the foot, taking `room` px of it. */
function Pinned({ room }: { room: number }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  usePinnedFoot(element, () => room);
  return <div ref={setElement} />;
}

/**
 * What a message at the foot leaves room for (ADR-090, amended December
 * 2026): set by the pinned thing, as `--bar-height` is by the top bar; the
 * largest while two are, a dialog over a list with its bar; given back as
 * each goes.
 */
describe('usePinnedFoot', () => {
  it('sets the largest room on the root, and takes each away as it goes', () => {
    const { unmount: barGoes } = render(<Pinned room={72} />);
    expect(pinned()).toBe('72px');

    const { unmount: dialogCloses } = render(<Pinned room={120} />);
    expect(pinned()).toBe('120px');

    dialogCloses();
    expect(pinned()).toBe('72px');
    barGoes();
    expect(pinned()).toBe('');
  });
});
