import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL || 'admin@datasonar.io';
const PASSWORD = process.env.E2E_PASSWORD || 'admin123!';

async function signIn(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/overview/);
}

test('landing page offers the local package download', async ({ page, request }) => {
  await page.goto('/');
  const link = page.getByRole('link', { name: /download local app/i }).first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  expect(href).toBe('/downloads/DataSonar-Local.zip');

  const response = await request.get(href!);
  expect(response.status()).toBe(200);
  const body = await response.body();
  expect(body.length).toBeGreaterThan(1_000_000);

  const installer = page.getByRole('link', { name: /windows installer/i }).first();
  await expect(installer).toBeVisible();
  const installerHref = await installer.getAttribute('href');
  expect(installerHref).toBe('/downloads/DataSonar-Setup-1.0.4.exe');
  const installerResponse = await request.get(installerHref!);
  expect(installerResponse.status()).toBe(200);
  const installerBody = await installerResponse.body();
  expect(installerBody.length).toBeGreaterThan(1_000_000);
});

test('signs in and opens the new dashboard pages', async ({ page }) => {
  await signIn(page);

  await page.getByRole('link', { name: 'Upload CSV' }).first().click();
  await expect(page.getByRole('heading', { name: 'Upload CSV' })).toBeVisible();

  await page.getByRole('link', { name: 'ML models' }).first().click();
  await expect(page.getByRole('heading', { name: 'ML models' })).toBeVisible();
  await expect(page.getByText('pretrained-stable')).toBeVisible({ timeout: 15_000 });

  await page.getByRole('link', { name: 'Alert rules' }).first().click();
  await expect(page.getByRole('heading', { name: 'Alert rules', exact: true })).toBeVisible();
});

test('uploads a CSV file and sends it to Ingestion', async ({ page }) => {
  await signIn(page);

  await page.goto('/upload');
  const pipelineId = `e2e-upload-${Date.now()}`;
  await page.getByPlaceholder('e.g. sales-csv').fill(pipelineId);
  await page.locator('input[type="file"]').setInputFiles({
    name: 'e2e-upload.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('id,name,score\n1,Alice,10\n2,Bob,20\n'),
  });

  await expect(page.getByText('2 rows ready')).toBeVisible();
  await page.getByRole('button', { name: /Send 2 rows/ }).click();
  await expect(page.getByText('Event accepted')).toBeVisible({ timeout: 15_000 });
});
