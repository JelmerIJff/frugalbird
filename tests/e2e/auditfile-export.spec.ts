import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { expectNoSidewaysScroll } from './access';
import { bookInvoice, prepareInvoicing } from './bookkeeping';
import { addVirtualAuthenticator, createUserWithAdministration, registerAndSignIn } from './helpers';

// The auditfile of last year, which is not closed, on a throwaway administration with one booked invoice.

const YEAR = new Date().getFullYear() - 1;

test('the auditfile of a year downloads, with the notice that the year is not closed', async ({ page }) => {
  test.setTimeout(90_000);
  const { administration, registrationPath } = createUserWithAdministration();
  await addVirtualAuthenticator(page);
  await registerAndSignIn(page, registrationPath, administration);
  await prepareInvoicing(page);
  await bookInvoice(page, `${YEAR}-02-15`);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rapporten/export');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { name: 'Auditfile (XAF 4.0)' })).toBeVisible();
  const select = page.locator('#export-audit-year');
  await expect(select).toHaveValue(String(YEAR));
  // A year that has not started is not offered
  await expect(select.locator(`option[value="${YEAR + 2}"]`)).toHaveCount(0);
  await select.selectOption(String(YEAR));

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Auditfile downloaden' }).click()]);
  expect(download.suggestedFilename()).toBe(`DAEL${YEAR}.XAF`);
  const xml = (await readFile(await download.path(), 'utf8')).replace(/^\uFEFF/, '');
  expect(xml.startsWith('<?xml ')).toBe(true);
  expect(xml).toMatch(/<softwareDesc>Daelder<\/softwareDesc>/);
  expect(xml).toMatch(new RegExp(`<fiscalYear>${YEAR}</fiscalYear>`));

  await expect(page.getByTestId('form-success')).toHaveText(`DAEL${YEAR}.XAF wordt gedownload.`);
  await expect(page.getByTestId('export-notices')).toContainText(`${YEAR} is nog niet afgesloten.`);
  await expectNoSidewaysScroll(page);
});
