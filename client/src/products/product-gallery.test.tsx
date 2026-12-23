import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiError } from '../test/handlers';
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

/**
 * Several images are sent one after another, and tried again while the API
 * is away (ADR-062, amended for #917), with the clock and the random part
 * of each wait held.
 */
describe('ProductGallery, the line', () => {
  const UPLOAD = '/api/v1/files/product-image';
  const ADD = '/api/v1/products/product-1/images';
  const photo = (name: string) =>
    new File(['jpeg'], name, { type: 'image/jpeg' });
  let added: { fileId: string; position: number; sizes: object }[];

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    added = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** The name of the file an upload carries, from its multipart body. */
  const nameOf = async (request: Request) =>
    /filename="([^"]+)"/.exec(await request.text())?.[1] ?? '';

  /** The add as the API answers it: the gallery as it now is. */
  const addAnswer = async (request: Request) => {
    const { fileId } = (await request.json()) as { fileId: string };
    added.push({ fileId, position: added.length, sizes: {} });
    return HttpResponse.json({ images: added });
  };

  function renderGallery() {
    const { container } = render(
      <ProductGallery
        productId="product-1"
        productName="Calm Blend"
        images={[]}
        canEdit
      />,
    );
    return (files: File[]) =>
      fireEvent.change(
        container.querySelector<HTMLInputElement>('input[type="file"]')!,
        { target: { files } },
      );
  }

  it('sends one image at a time, a file pasted meanwhile joining the end', async () => {
    let open = 0;
    let most = 0;
    const order: string[] = [];
    server.use(
      http.post(UPLOAD, async ({ request }) => {
        open += 1;
        most = Math.max(most, open);
        const name = await nameOf(request);
        order.push(name);
        return HttpResponse.json({ file: { id: name } }, { status: 201 });
      }),
      http.post(ADD, async ({ request }) => {
        const answer = await addAnswer(request);
        open -= 1;
        return answer;
      }),
    );
    const choose = renderGallery();

    const names = [
      '1.jpg',
      '2.jpg',
      '3.jpg',
      '4.jpg',
      '5.jpg',
      '6.jpg',
      '7.jpg',
    ];
    choose(names.map(photo));
    expect(screen.getAllByText('Waiting')).toHaveLength(6);

    const paste = new Event('paste', { bubbles: true });
    Object.defineProperty(paste, 'clipboardData', {
      value: { files: [photo('pasted.png')] },
    });
    document.body.dispatchEvent(paste);

    await vi.waitFor(() => expect(added).toHaveLength(8));
    expect(order).toEqual([...names, 'pasted.png']);
    expect(most).toBe(1);
  });

  it('tries a 502 again, the row saying so', async () => {
    let uploads = 0;
    server.use(
      http.post(UPLOAD, () => {
        uploads += 1;
        return uploads === 1
          ? new HttpResponse('Bad gateway', { status: 502 })
          : HttpResponse.json({ file: { id: 'file-1' } }, { status: 201 });
      }),
      http.post(ADD, ({ request }) => addAnswer(request)),
    );
    renderGallery()([photo('bottle.jpg')]);

    expect(await screen.findByText('Trying again, 1 of 3')).toBeVisible();
    expect(uploads).toBe(1);

    await vi.advanceTimersByTimeAsync(5_000);
    await vi.waitFor(() => expect(added).toHaveLength(1));
    expect(uploads).toBe(2);
    await vi.waitFor(() => expect(screen.queryByText('bottle.jpg')).toBeNull());
  });

  it('ends Not added once three tries are spent, the rest sent once each', async () => {
    const order: string[] = [];
    server.use(
      http.post(UPLOAD, async ({ request }) => {
        order.push(await nameOf(request));
        return apiError(503, 'Service unavailable');
      }),
    );
    renderGallery()([photo('a.jpg'), photo('b.jpg'), photo('c.jpg')]);

    expect(await screen.findByText('Trying again, 1 of 3')).toBeVisible();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await screen.findByText('Trying again, 2 of 3')).toBeVisible();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await screen.findByText('Trying again, 3 of 3')).toBeVisible();
    await vi.advanceTimersByTimeAsync(45_000);

    await vi.waitFor(() =>
      expect(screen.getAllByText('Not added')).toHaveLength(3),
    );
    expect(order).toEqual([
      'a.jpg',
      'a.jpg',
      'a.jpg',
      'a.jpg',
      'b.jpg',
      'c.jpg',
    ]);
  });

  it('does not try again a refusal about the version, or a 500', async () => {
    let uploads = 0;
    server.use(
      http.post(UPLOAD, () => {
        uploads += 1;
        return uploads === 1
          ? apiError(
              503,
              'A new version is being installed. Try again in a minute; nothing was saved.',
              'api_updating',
            )
          : apiError(500, 'Something went wrong.');
      }),
    );
    renderGallery()([photo('a.jpg'), photo('b.jpg')]);

    await vi.waitFor(() =>
      expect(screen.getAllByText('Not added')).toHaveLength(2),
    );
    await vi.advanceTimersByTimeAsync(60_000);
    expect(uploads).toBe(2);
    expect(screen.queryByText(/^Trying again/)).toBeNull();
  });

  it('counts an add tried again and answered "already on this item" as added', async () => {
    let adds = 0;
    server.use(
      http.post(UPLOAD, () =>
        HttpResponse.json({ file: { id: 'file-1' } }, { status: 201 }),
      ),
      http.post(ADD, async ({ request }) => {
        adds += 1;
        if (adds === 1) {
          // The first try arrived, its answer did not.
          await addAnswer(request);
          return new HttpResponse('Gateway timeout', { status: 504 });
        }
        return apiError(409, 'That image is already on this item.');
      }),
      http.get('/api/v1/products/product-1', () =>
        HttpResponse.json({ images: added }),
      ),
    );
    renderGallery()([photo('bottle.jpg')]);

    expect(await screen.findByText('Trying again, 1 of 3')).toBeVisible();
    await vi.advanceTimersByTimeAsync(5_000);

    expect(
      await screen.findByRole('button', {
        name: 'Calm Blend, image 1 of 1, the cover',
      }),
    ).toBeVisible();
    expect(adds).toBe(2);
    await vi.waitFor(() => expect(screen.queryByText('bottle.jpg')).toBeNull());
  });

  it('keeps "already on this item" a refusal on a first try', async () => {
    server.use(
      http.post(UPLOAD, () =>
        HttpResponse.json({ file: { id: 'file-1' } }, { status: 201 }),
      ),
      http.post(ADD, () =>
        apiError(409, 'That image is already on this item.'),
      ),
    );
    renderGallery()([photo('bottle.jpg')]);

    expect(
      await screen.findByText('That image is already on this item.'),
    ).toBeVisible();
    expect(screen.getByText('Not added')).toBeVisible();
  });
});
