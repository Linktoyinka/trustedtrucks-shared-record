import { expect, test } from '@playwright/test';

test('see redaction, act from the stage list, and verify the audit chain', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One shipment, five companies.');
  await expect(page.getByText('ILLUSTRATIVE / NOT LIVE DATA', { exact: false })).toBeVisible();

  // As the shipper, the subcontract rate is redacted with a reason.
  const why = page.getByRole('button', { name: 'Why is subcontract rate withheld?' });
  await why.click();
  await expect(
    page.getByText(/Withheld because: Belongs to the forwarder–carrier agreement/),
  ).toBeVisible();

  // Seeing it as the driver changes the record, not the next step.
  await page.getByRole('tab', { name: /Carrier driver/ }).click();
  await expect(page.getByText(/Viewing as the Carrier driver/)).toContainText(
    '15 of 23 fields visible.',
  );

  // The next step is the first thing in the stage list, and its button names the capacity.
  await expect(page.locator('li[aria-current="step"]')).toContainText('Pickup in Rotterdam');
  await page.getByRole('button', { name: 'Carrier driver: Confirm pickup' }).click();
  await expect(page.locator('li[aria-current="step"]')).toContainText('Arrival in Berlin');

  // The action lands in the audit trail with the driver's capacity.
  const latest = page.locator('#audit-heading ~ ol > li').first();
  await expect(latest).toContainText('#04');
  await expect(latest).toContainText('Pickup confirmed at ECT Delta');
  await expect(latest).toContainText('Piotr Nowak · Carrier driver · PT-2');

  // Verify the chain from the end of the stage list, then catch a local edit.
  const result = page.locator('#check-heading ~ p[role="status"]');
  await page.getByRole('button', { name: 'Verify the chain' }).click();
  await expect(result).toContainText('Chain intact: 4 of 4 fingerprints');
  await page.getByRole('button', { name: 'Tamper with event 1' }).click();
  await page.getByRole('button', { name: 'Verify the chain' }).click();
  await expect(result).toContainText('Chain broken at event 1');
  await expect(page.locator('#event-1')).toContainText('Fingerprint mismatch');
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
