
import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:3000';

test.describe('Sukarami - Public Smoke Test', () => {

  test('Halaman utama dapat dibuka', async ({ page }) => {
    const response = await page.goto(BASE_URL);
    expect(response?.ok()).toBeTruthy();
    await expect(page.locator('body')).toBeVisible();
  });

  test('Judul website Sukarami', async ({ page }) => {
    await page.goto(BASE_URL);
    await expect(page).toHaveTitle(/Sukarami/i);
  });

  test('Portal pelayanan dapat dibuka', async ({ page }) => {
    const response = await page.goto(`${BASE_URL}/pelayanan`);
    expect(response?.ok()).toBeTruthy();
    await expect(page.locator('body')).toBeVisible();
  });

});
