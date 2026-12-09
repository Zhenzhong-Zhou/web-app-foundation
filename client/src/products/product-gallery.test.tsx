import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { server } from '../test/setup';
import { deploy, OUTDATED, outdatedRefusal } from '../test/version';
import { ProductGallery } from './product-gallery';

/**
 * A photo the API refuses for this tab's revision (ADR-081): its row says
 * why as it renders, so the words follow the new version as it comes out,
 * as every refusal's do.
 */
describe('ProductGallery, a photo refused as outdated', () => {
  it('says the new version is being installed, then, once it is out, to reload', async () => {
    server.use(
      http.post('/api/v1/files/product-image', () => outdatedRefusal()),
    );
    const { container } = render(
      <ProductGallery
        productId="product-1"
        productName="Calm Blend"
        images={[]}
        canEdit
      />,
    );

    const chooser =
      container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(chooser, {
      target: {
        files: [new File(['jpeg'], 'bottle.jpg', { type: 'image/jpeg' })],
      },
    });

    expect(
      await screen.findByText(
        'A new version is being installed. Try again in a minute; nothing was saved.',
      ),
    ).toBeVisible();

    await deploy({ urgent: true });
    expect(screen.getByText(OUTDATED)).toBeVisible();
  });
});

/**
 * A removal waits out its Undo before it is sent (ADR-062); its message's
 * Close lets it go at once, as the time running out would (S5a).
 */
describe('ProductGallery, a removal', () => {
  const IMAGE = { fileId: 'file-1', position: 0, sizes: {} };

  it('is sent at once when its message is closed', async () => {
    const removed = vi.fn();
    server.use(
      http.delete('/api/v1/products/product-1/images/file-1', () => {
        removed();
        return new Response(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    render(
      <ProductGallery
        productId="product-1"
        productName="Calm Blend"
        images={[IMAGE]}
        canEdit
      />,
    );

    await user.click(
      screen.getAllByRole('button', { name: /^Options for / })[0],
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    expect(await screen.findByText('Image removed')).toBeVisible();
    expect(removed).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    await vi.waitFor(() => expect(removed).toHaveBeenCalledTimes(1));
  });
});
