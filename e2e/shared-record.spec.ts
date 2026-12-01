import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

const current = (page: Page) => page.locator('li[aria-current="step"]');

/** Takes one step from the stage list and waits for the stage to move on. */
async function step(page: Page, name: string, next: string | null) {
  await page.getByRole('button', { name }).click();
  if (next) await expect(current(page)).toContainText(next);
}

const viewing = (page: Page) => page.getByText(/^Viewing as the /);

test('the page explains itself, runs the main path and opens the factoring scope', async ({
  page,
}) => {
  await page.goto('/');

  // A plain intro first, then one obvious next step.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One shipment, five companies.');
  await expect(
    page.getByText(/Each sees only what it needs\. Move the shipment forward/),
  ).toBeVisible();
  await expect(current(page)).toContainText('Pickup in Rotterdam');
  await expect(page.getByRole('button', { name: 'Carrier driver: Confirm pickup' })).toBeVisible();

  // Redaction with a reason, one tap away.
  await page.getByRole('button', { name: 'Why is subcontract rate withheld?' }).click();
  await expect(
    page.getByText(/Withheld because: Belongs to the forwarder–carrier agreement/),
  ).toBeVisible();

  // The main path from the stage list. Each button names the capacity it acts in.
  await step(page, 'Carrier driver: Confirm pickup', 'Arrival in Berlin');
  const pickup = page.getByRole('group', { name: 'Result of this step' });
  await expect(pickup).toContainText('Event 4 recorded. Piotr Nowak as Carrier driver');
  await step(page, 'Forwarder dispatcher: Add a delay note', 'Arrival in Berlin');
  await step(page, 'Carrier driver: Report arrival', 'Customs cleared');
  await step(page, 'Customs broker: Clear the customs hold', 'Proof of delivery uploaded');
  await step(page, 'Carrier driver: Upload the POD', 'Delivery accepted');
  await step(page, 'Shipper: Accept delivery', 'Invoice raised');

  // Before the invoice, the factoring partner sees nothing.
  await page.getByRole('tab', { name: /Factoring partner/ }).click();
  await expect(viewing(page)).toContainText('0 of 23 fields visible.');
  await expect(current(page)).toContainText('Two ways forward');

  // Raising the invoice opens its purpose-bound scope; the change is said in place.
  await step(page, 'Forwarder dispatcher: Raise invoice', 'Invoice financed');
  await expect(viewing(page)).toContainText('7 of 23 fields visible.');
  await expect(page.getByRole('group', { name: 'Result of this step' })).toContainText(
    'The Factoring partner can now see the shipper, forwarder, agreement, payment terms, customer rate, proof of delivery and invoice.',
  );
  await expect(page.locator('#record-panel [data-changed]')).toHaveCount(7);
  await expect(page.getByRole('tabpanel')).toContainText('INV-SW-26-3318');

  await step(page, 'Factoring partner: Finance the invoice', null);
  await expect(page.getByRole('heading', { name: 'Financed. Now check the proof.' })).toBeFocused();
  await expect(page.locator('#event-11')).toContainText('Selin Aydın · Factoring partner · PT-3');
});

test('the dispute branch holds financing until E1 or E2 evidence resolves it', async ({ page }) => {
  await page.goto('/');
  await step(page, 'Carrier driver: Confirm pickup', 'Arrival in Berlin');
  await step(page, 'Carrier driver: Report arrival', 'Customs cleared');
  await step(page, 'Customs broker: Clear the customs hold', 'Proof of delivery uploaded');
  await step(page, 'Carrier driver: Upload the POD', 'Delivery accepted');
  await step(page, 'Shipper: Accept delivery', 'Invoice raised');

  await step(page, 'Shipper: Raise a dispute', 'Evidence added');
  await expect(page.getByText('Settlement hold on.')).toBeVisible();
  await expect(page.getByText(/Blocked: financing cannot start/)).toBeVisible();

  // A party's own word is not enough to resolve it.
  await step(page, 'Carrier driver: Add a statement', 'Evidence added');
  await expect(page.getByRole('button', { name: 'Shipper: Resolve the dispute' })).toHaveCount(0);
  await step(page, 'Forwarder dispatcher: Add the telematics door log', 'Dispute resolved');
  await step(page, 'Shipper: Resolve the dispute', 'Invoice raised');
  await expect(page.getByText('Settlement hold on.')).toHaveCount(0);

  await step(page, 'Forwarder dispatcher: Raise invoice', 'Invoice financed');
  await step(page, 'Factoring partner: Finance the invoice', null);

  // Verify the chain, then tamper with event 1 and watch verification catch it.
  const result = page.locator('#check-heading ~ p[role="status"]');
  await page.getByRole('button', { name: 'Verify the chain' }).click();
  await expect(result).toContainText('Chain intact: 14 of 14 fingerprints');
  await page.getByRole('button', { name: 'Tamper with event 1' }).click();
  await page.getByRole('button', { name: 'Verify the chain' }).click();
  await expect(result).toContainText('Chain broken at event 1');
  await expect(page.locator('#event-1')).toContainText('Fingerprint mismatch');
  await expect(page.locator('#event-1')).toContainText('€1,186.20');

  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(current(page)).toContainText('Pickup in Rotterdam');
});

test('the See it as tabs work from the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: /Shipper/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /Forwarder dispatcher/ })).toBeFocused();
  await expect(viewing(page)).toContainText('23 of 23 fields visible.');
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: /Customs broker/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // Viewing never changes who takes the next step.
  await expect(page.getByRole('button', { name: 'Carrier driver: Confirm pickup' })).toBeVisible();
});

test('has no sideways scroll and a clean console', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(
    page.getByRole('heading', { name: 'Reference: who sees what, who does what' }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  expect(errors).toEqual([]);
});
