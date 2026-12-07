import type { Page } from '@playwright/test';

/**
 * A partner picker's open list, read as a screen reader reads it
 * (ADR-026, amended for #818, R6): the listbox's options top to bottom,
 * the folded row "Other partners (5)" among them, and each group's
 * options by its heading, Customers, Suppliers or Other partners, which
 * names the group (option-group.tsx).
 */

/** Every row the open list shows, top to bottom. */
export const listed = (page: Page) =>
  page.getByRole('listbox').getByRole('option');

/** The rows under one heading of the open list. */
export const inGroup = (page: Page, heading: string) =>
  page
    .getByRole('listbox')
    .getByRole('group', { name: heading, exact: true })
    .getByRole('option');

/** The folded row, by its name: its count, and that it is collapsed. */
export const folded = (page: Page, count: number) =>
  page.getByRole('option', {
    name: `Other partners (${count}), collapsed`,
    exact: true,
  });
