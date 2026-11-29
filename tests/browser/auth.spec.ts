import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { generateSync } from 'otplib';
import { Pool } from 'pg';
const password = 'Fictional.Browser.Password.2026!';
const base = 'http://127.0.0.1:4321';
for (const language of ['fr', 'en'])
  test(`${language}: register, verify, profile, MFA, session and admin UI`, async ({
    page,
    request,
  }) => {
    test.skip(
      !process.env.TEST_DATABASE_URL,
      'Backend browser suite requires its isolated PostgreSQL fixture',
    );
    const email = 'browser-' + randomUUID() + '@example.invalid';
    await page.goto(`/${language}/account/signup/`);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    await expect(page.locator('[name=invitationCode]')).toHaveCount(0);
    await page.locator('[name=firstName]').fill('Fictional');
    await page.locator('[name=lastName]').fill('Player');
    await page.locator('[name=email]').fill(email);
    await page.locator('[name=password]').fill(password);
    await page.locator('[name=confirmPassword]').fill(password);
    await page.locator('[name=language]').selectOption(language);
    await page.locator('form button').click();
    await expect(page).toHaveURL(new RegExp(`/${language}/account/verify/`));
    const response = await request.get('http://127.0.0.1:18026/messages');
    const mails = await response.json();
    const mail = mails.find((m: { to: string }) => m.to.includes(email));
    expect(!!mail).toBe(true);
    const link = mail.text.match(/http[^\s]+/)[0];
    await page.goto(link);
    await expect(page).toHaveURL(new RegExp(`/${language}/account/login/`));
    await page.locator('[name=email]').fill(email);
    await page.locator('[name=password]').fill(password);
    await page.locator('form button').click();
    await expect(page).toHaveURL(new RegExp(`/${language}/account/$`));
    await page.goto(`/${language}/account/profile/`);
    await page.locator('[name=nickname]').fill('Pixel Test');
    await page.locator('[name=phone]').fill('+1 202 555 0100');
    await page.locator('[name=phoneCountry]').selectOption('US');
    await page.locator('form button').click();
    await expect(page.locator('[data-feedback]')).toHaveText(
      language === 'fr' ? 'Demande effectuée.' : 'Request completed.',
    );
    await page.reload();
    await expect(page.locator('[name=phone]')).toHaveValue('+12025550100');
    await page.goto(`/${language}/account/security/`);
    await page.locator('[data-kind=enable-mfa] [name=password]').fill(password);
    await page.locator('[data-kind=enable-mfa] button').click();
    await expect(page.locator('[data-enrollment] img')).toBeVisible();
    const uri = await page.locator('[data-enrollment] .secret-text').first().textContent();
    const secret = new URL(uri!).searchParams.get('secret')!;
    await page
      .locator('[data-endpoint="/api/auth/two-factor/verify-totp"] [name=code]')
      .fill(generateSync({ secret }));
    await page.locator('[data-endpoint="/api/auth/two-factor/verify-totp"] button').click();
    await expect(
      page.getByText(language === 'fr' ? 'MFA activée.' : 'MFA enabled.', { exact: true }),
    ).toBeVisible();
    // Grant only within this isolated browser-test database; never a real administrator.
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    try {
      await pool.query(
        "insert into role_assignment(user_id,role_id,scope) select id,'27000000-0000-4000-8000-000000000022','platform' from app_user where email=$1 on conflict do nothing",
        [email],
      );
    } finally {
      await pool.end();
    }
    await page.goto(`/${language}/admin/`);
    await expect(page.locator('[data-admin-panel]')).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.locator('[data-admin-search] [name=q]').fill(email);
    await page.locator('[data-admin-search] button').click();
    await expect(page.locator('[data-users]')).toContainText(email);
    await page.goto(`/${language}/admin/mail/`);
    await expect(page.locator('[name=accountEmail]')).toBeVisible();
    await expect(page.locator('[name=appPassword]')).toHaveValue('');
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    await page.goto(`/${language}/account/sessions/`);
    await expect(page.locator('.info-card')).not.toHaveCount(0);
    await page.goto(`/${language}/account/`);
    await page.locator('form button').click();
    await expect(page).toHaveURL(new RegExp(`/${language}/account/login/`));
    const denied = await page.request.get(base + '/api/admin/state');
    expect(denied.status()).toBe(401);
  });

for (const language of ['fr', 'en'])
  test(`${language}: email links verify automatically on fresh navigation and reject replay`, async ({
    page,
    request,
  }) => {
    test.skip(!process.env.TEST_DATABASE_URL, 'Requires isolated backend fixture');
    const email = 'autoverify-' + randomUUID() + '@example.invalid';
    const created = await request.post(base + '/api/auth/sign-up/email', {
      headers: { origin: base },
      data: {
        email,
        password,
        confirmPassword: password,
        name: 'Fictional Player',
        firstName: 'Fictional',
        lastName: 'Player',
        language,
      },
    });
    expect(created.status()).toBe(200);
    const mails = await (await request.get('http://127.0.0.1:18026/messages')).json();
    const link = mails
      .find((mail: { to: string }) => mail.to.includes(email))
      .text.match(/http[^\s]+/)[0];
    const confirmation = page.waitForResponse(
      (r) => r.url().endsWith('/api/auth/confirm-email') && r.request().method() === 'POST',
    );
    await page.goto(link);
    expect((await confirmation).status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`/${language}/account/login/$`));
    const replay = page.waitForResponse((r) => r.url().endsWith('/api/auth/confirm-email'));
    await page.goto(link);
    expect((await replay).status()).toBe(400);
    await expect(page.locator('[data-kind=confirm-email] [data-feedback]')).toHaveText(
      language === 'fr'
        ? 'Ce lien est invalide, expiré ou déjà utilisé. Demandez un nouveau lien.'
        : 'This link is invalid, expired or already used. Request a new link.',
    );
    expect(new URL(page.url()).hash).toBe('');
  });
