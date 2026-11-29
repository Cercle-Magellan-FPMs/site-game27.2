import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const sections = [
  '',
  'tournois/',
  'activites/',
  'programme/',
  'infos/',
  'participation/',
  'a-propos/',
  'partenaires/',
  'faq/',
  'reglements/',
  'archives/',
  'galerie/',
  'resultats/',
  'contact/',
  'confidentialite/',
  'design-system/',
  'editions/game-27/',
  'editions/game-27/tournois/league-of-legends/',
  'editions/game-27/tournois/super-smash-bros/',
  'editions/game-27/tournois/counter-strike/',
  'maquettes/participant/',
  'maquettes/equipe/',
  'maquettes/inscription/',
  'maquettes/administration/',
];
for (const lang of ['fr', 'en']) {
  test(`${lang}: routes, overflow and accessibility`, async ({ page }) => {
    for (const section of sections) {
      const response = await page.goto(`/${lang}/${section}`);
      expect(response?.status()).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1')).toHaveCount(1);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
    }
  });
}
test('language switch keeps the page and persists preference', async ({ page }) => {
  await page.goto('/fr/infos/');
  await page.locator('[data-language]').click();
  await expect(page).toHaveURL(/\/en\/infos\//);
  await page.goto('/');
  await expect(page).toHaveURL(/\/en\//);
});
test('mockups never submit or request personal information', async ({ page }) => {
  await page.goto('/en/maquettes/equipe/');
  await expect(page.getByText('Mockup — no data is saved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('form,input')).toHaveCount(0);
  for (const button of await page.locator('main button').all()) await expect(button).toBeDisabled();
  expect((await page.request.get('/en/maquettes/participant/')).headers()['x-robots-tag']).toBe(
    'noindex, nofollow',
  );
});
test('navigation and unknown routes', async ({ page }) => {
  await page.goto('/fr/');
  const toggle = page.getByRole('button', { name: 'Menu', exact: true });
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
  await page.locator('#main-nav').getByRole('link', { name: 'Tournois', exact: true }).click();
  await expect(page).toHaveURL(/\/fr\/tournois\//);
  expect((await page.goto('/fr/unknown/'))?.status()).toBe(404);
});
