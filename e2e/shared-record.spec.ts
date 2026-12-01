import { expect, test } from '@playwright/test';

test('switch capacity, see redaction, act, and verify the audit chain', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One shipment, five companies.');
  await expect(page.getByText('ILLUSTRATIVE / NOT LIVE DATA', { exact: false })).toBeVisible();

  // As the shipper, the subcontract rate is redacted with a reason.
  const why = page.getByRole('button', { name: 'Why is subcontract rate withheld?' });
  await why.click();
  await expect(
    page.getByText(/Withheld because: Belongs to the forwarder–carrier agreement/),
  ).toBeVisible();

  // The shipper cannot confirm pickup; the panel says who can.
  await expect(page.getByRole('button', { name: /Confirm pickup/ })).toHaveCount(0);

  // Switch to the driver: the subcontract rate stays withheld, but pickup is now allowed.
  await page.getByRole('radio', { name: /Carrier driver/ }).check();
  await expect(page.getByText(/15 of 23 fields visible/).first()).toBeVisible();
  await page.getByRole('button', { name: /Confirm pickup/ }).click();

  // The action lands in the audit trail with the driver's capacity.
  const latest = page.locator('#audit-heading ~ ol > li').first();
  await expect(latest).toContainText('#04');
  await expect(latest).toContainText('Pickup confirmed at ECT Delta');
  await expect(latest).toContainText('Piotr Nowak · Carrier driver · PT-2');

  // Verify the chain, then catch a local edit.
  await page.getByRole('button', { name: /Verify chain/ }).click();
  await expect(page.getByText(/Chain intact: 4 of 4 fingerprints/)).toBeVisible();
  await page.getByRole('button', { name: 'Edit event 1 in this browser' }).click();
  await page.getByRole('button', { name: /Verify chain/ }).click();
  await expect(page.getByText(/Chain broken at event 1/)).toBeVisible();
});

test('has no sideways scroll and a clean console', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByRole('heading', { name: 'Who sees what. Who does what.' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  expect(errors).toEqual([]);
});
