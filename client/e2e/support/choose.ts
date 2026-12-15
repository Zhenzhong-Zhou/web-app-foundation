import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Chooses an option in a field's open list, opened by the caller (a click
 * on a select, typing in a picker), and waits for what the click does
 * before the test goes on (#870; `docs/conventions.md`, "A test waits for
 * what an effect does"): the list holds the option, the click closes it,
 * and the field reads the choice. A click that reached the option without
 * choosing it then fails here, saying so, rather than 30 s later on the
 * next field, which the open list hides from roles.
 */
export async function choose(
  page: Page,
  field: Locator,
  name: string | RegExp,
): Promise<void> {
  const list = page.getByRole('listbox');
  const option = list.getByRole('option', { name });
  await expect(option).toBeVisible();
  await option.click();
  await expect(list).toBeHidden();
  // A select shows its choice as its text, a picker as its input's value.
  if (await field.evaluate((element) => element instanceof HTMLInputElement)) {
    await expect(field).toHaveValue(
      typeof name === 'string'
        ? new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        : name,
    );
  } else {
    await expect(field).toContainText(name);
  }
}
