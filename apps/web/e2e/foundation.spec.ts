import { expect, test } from '@playwright/test';

test.describe('CivicLens Web Foundation Routes', () => {
  test('renders home portal directory and department links', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'CivicLens' })).toBeVisible();
    await expect(page.getByText('Roads & Infrastructure')).toBeVisible();
    await expect(page.getByText('Traffic & Public Safety')).toBeVisible();
  });

  test('navigates across citizen, dashboard, admin, and settings foundations', async ({ page }) => {
    for (const route of [
      '/login',
      '/register',
      '/citizen',
      '/citizen/complaints',
      '/dashboard',
      '/dashboard/roads',
      '/admin',
      '/settings',
    ]) {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
    }
  });
});
