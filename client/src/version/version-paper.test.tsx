import { Dialog, DialogContent, DialogTitle, TextField } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import type { Blocker } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { UnsavedChangesDialog } from '../components/unsaved-changes-dialog';
import { DeleteDraftDialog } from '../invoices/delete-draft-dialog';
import { ProductGallery } from '../products/product-gallery';
import { deploy } from '../test/version';
import { themeFor } from '../theme';
import { PAPER_CLOSE } from './version-paper';

/** In the app's theme, whose dialog defaults add the line. */
const renderThemed = (ui: ReactNode) =>
  render(<ThemeProvider theme={themeFor('en')}>{ui}</ThemeProvider>);

const LINE =
  'A new version is ready, and this tab can no longer save changes. Copy anything you’ve typed, then reload.';

/**
 * The amber line at the very top of every dialog, above its title, once
 * this tab's saves would be refused (ADR-081): added once by the theme, so
 * no dialog had to change, and left out of the image viewer.
 */
describe('the amber line in dialogs', () => {
  it('tops a dialog opened once saves would be refused, above its title', async () => {
    await deploy({ urgent: true });
    renderThemed(
      <DeleteDraftDialog
        invoiceId="invoice-1"
        open
        onClose={() => undefined}
        onDeleted={() => undefined}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Delete this draft?' });
    const line = within(dialog).getByRole('status');
    expect(line).toHaveTextContent(LINE);
    expect(within(line).getByRole('button', { name: 'Reload' })).toBeVisible();
    expect(
      line.compareDocumentPosition(
        within(dialog).getByRole('heading', { name: 'Delete this draft?' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('appears in a dialog already open, another one, when it turns urgent', async () => {
    const blocker = {
      state: 'blocked',
      reset: () => undefined,
      proceed: () => undefined,
    } as unknown as Blocker;
    renderThemed(
      <UnsavedChangesDialog blocker={blocker} message="Your role is lost." />,
    );
    const dialog = screen.getByRole('dialog', {
      name: 'Leave without saving?',
    });
    expect(within(dialog).queryByRole('status')).not.toBeInTheDocument();

    await deploy({ urgent: true });
    expect(within(dialog).getByRole('status')).toHaveTextContent(LINE);
  });

  it('says the new version’s arrival inside an open dialog, which hides the page’s announcement', async () => {
    renderThemed(
      <DeleteDraftDialog
        invoiceId="invoice-1"
        open
        onClose={() => undefined}
        onDeleted={() => undefined}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Delete this draft?' });
    const announcement = dialog.querySelector('[aria-live="polite"]')!;
    expect(announcement).toBeEmptyDOMElement();

    await deploy();
    expect(announcement).toHaveTextContent(
      'A new version is ready. It loads by itself when you open another page. Everything you’ve saved is kept; you don’t need to do anything.',
    );
  });

  it('leaves the image viewer out, which only shows a picture', async () => {
    await deploy({ urgent: true });
    const user = userEvent.setup();
    renderThemed(
      <ProductGallery
        productId="product-1"
        productName="Calm Blend"
        images={[
          {
            fileId: 'file-1',
            position: 0,
            sizes: {},
          },
        ]}
        canEdit={false}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: /^Open Calm Blend, image 1 of 1/ }),
    );
    const viewer = await screen.findByRole('dialog');
    expect(within(viewer).queryByRole('status')).not.toBeInTheDocument();
  });
});

/**
 * A form dialog's Close at its top (ADR-090, amended December 2026, D2a):
 * drawn once in the paper, before the title, and shown by the theme where
 * the form fills a phone's screen, which the browser checks
 * (form-dialogs.spec.ts). jsdom applies no media query, so here it is
 * hidden, and found as such.
 */
describe('the Close at the top of a form dialog', () => {
  /** A form dialog as the app's are, which holds back while it saves. */
  const FormDialog = ({ onClose }: { onClose?: () => void }) => (
    <Dialog open onClose={onClose} aria-labelledby="title">
      <form>
        <DialogTitle id="title">Add a location</DialogTitle>
        <DialogContent>
          <TextField label="Name" />
        </DialogContent>
      </form>
    </Dialog>
  );

  const close = () =>
    within(screen.getByRole('dialog', { name: 'Add a location' })).getByRole(
      'button',
      { name: 'Close', hidden: true },
    );

  it('sits before the title and closes as Escape does, through the dialog’s own onClose', async () => {
    const onClose = vi.fn();
    renderThemed(<FormDialog onClose={onClose} />);

    expect(close().closest(`.${PAPER_CLOSE}`)).not.toBeNull();
    // Not drawn outside a phone's width.
    expect(close()).not.toBeVisible();
    expect(
      close().compareDocumentPosition(
        screen.getByRole('heading', { name: 'Add a location' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await userEvent.click(close());
    expect(onClose).toHaveBeenCalledWith(expect.anything(), 'escapeKeyDown');
  });

  it('is off while the dialog holds its onClose back, a save in flight', () => {
    renderThemed(<FormDialog />);

    expect(close()).toBeDisabled();
  });

  it('is left out of a dialog always the whole screen, which has its own', async () => {
    const user = userEvent.setup();
    renderThemed(
      <ProductGallery
        productId="product-1"
        productName="Calm Blend"
        images={[{ fileId: 'file-1', position: 0, sizes: {} }]}
        canEdit={false}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: /^Open Calm Blend, image 1 of 1/ }),
    );
    const viewer = await screen.findByRole('dialog');
    expect(viewer.querySelector(`.${PAPER_CLOSE}`)).toBeNull();
  });
});
