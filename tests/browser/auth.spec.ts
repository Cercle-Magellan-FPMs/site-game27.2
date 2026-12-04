import { testPdf } from '../fixtures/pdf';
import { baseRoles, resourceIds } from '../../src/server/db/resource-ids';
import sharp from 'sharp';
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
  }, testInfo) => {
    test.skip(
      !process.env.TEST_DATABASE_URL,
      'Backend browser suite requires its isolated PostgreSQL fixture',
    );
    test.setTimeout(90000); // Includes the complete native account and administrative-record lifecycle.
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
    const username = 'pixel_' + randomUUID().replaceAll('-', '').slice(0, 12);
    await page.locator('[name=username]').fill(username.toUpperCase());
    await page.locator('[name=bio]').fill('Fictional player bio');
    await page.locator('[name=phone]').fill('+1 202 555 0100');
    await page.locator('[name=phoneCountry]').selectOption('US');
    const profileForm = page.locator('form[data-endpoint="/api/account/profile"]');
    await expect(profileForm).toHaveAttribute('data-dirty', 'true');
    // Delay and reject one request: never show success or discard user input on failure.
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      '**/api/account/profile',
      async (route) => {
        await pending;
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ code: 'INVALID_INPUT' }),
        });
      },
      { times: 1 },
    );
    await profileForm.locator('button').click();
    await expect(profileForm.locator('button')).toBeDisabled();
    await expect(profileForm.locator('[name=nickname]')).toBeDisabled();
    await expect(profileForm.locator('[data-feedback]')).toHaveAttribute('data-state', 'pending');
    release();
    await expect(profileForm.locator('[data-feedback]')).toHaveAttribute('data-state', 'error');
    await expect(page.locator('[name=nickname]')).toHaveValue('Pixel Test');
    await expect(profileForm).toHaveAttribute('data-dirty', 'true');
    await profileForm.locator('button').click();
    await expect(profileForm.locator('[data-feedback]')).toHaveText(
      language === 'fr' ? 'Demande effectuée.' : 'Request completed.',
    );
    await expect(profileForm.locator('[data-feedback]')).toHaveAttribute('data-state', 'success');
    await expect(profileForm).toHaveAttribute('data-dirty', 'false');
    await page.reload();
    await expect(page.locator('[name=phone]')).toHaveValue('+12025550100');
    await expect(page.locator('[name=username]')).toHaveValue(username);
    await expect(page.locator('[name=bio]')).toHaveValue('Fictional player bio');
    await expect(page.locator('[name=discoverable]')).not.toBeChecked();
    const avatar = page.locator('[data-avatar]');
    const png = await sharp({
      create: { width: 48, height: 32, channels: 3, background: '#42e1dd' },
    })
      .png()
      .toBuffer();
    await avatar
      .locator('input[type=file]')
      .setInputFiles({ name: 'fictional.png', mimeType: 'image/png', buffer: png });
    await expect(avatar.locator('canvas')).toBeVisible();
    await avatar.locator('[name=zoom]').focus();
    await page.keyboard.press('ArrowRight');
    await avatar
      .getByRole('button', {
        name: language === 'fr' ? 'Enregistrer l’avatar' : 'Save avatar',
        exact: true,
      })
      .click();
    await expect(avatar.locator('[data-avatar-feedback]')).toHaveAttribute('data-state', 'success');
    await page.reload();
    await expect(avatar.locator('[data-avatar-current]')).toHaveAttribute('src', /api\/avatar/);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    page.once('dialog', (dialog) => dialog.accept());
    await avatar.locator('[data-avatar-delete]').click();
    await expect(avatar.locator('[data-avatar-current]')).toHaveAttribute(
      'src',
      '/images/avatar-default.svg',
    );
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
    await page.goto(`/${language}/admin/users/`);
    await page.locator('[data-user-filter] [name=q]').fill(email);
    await page.locator('[data-user-filter] button').click();
    await expect(page.locator('[data-user-feedback]')).toHaveAttribute('data-state', 'success');
    await expect(page.locator('[data-user-rows] tr')).toHaveCount(1);
    await expect(page.locator('[data-user-rows]')).toContainText(email);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath('users-directory.png'), fullPage: true });
    await page.locator('[data-user-rows]').getByRole('link').click();
    await expect(page.locator('[data-user-record]')).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    const managedEmail = 'managed-' + randomUUID() + '@example.invalid',
      managedUsername = 'managed_' + randomUUID().replaceAll('-', '').slice(0, 10);
    expect(
      (
        await request.post(base + '/api/auth/sign-up/email', {
          headers: { origin: base },
          data: {
            email: managedEmail,
            password,
            confirmPassword: password,
            name: 'Managed Fixture',
            firstName: 'Managed',
            lastName: 'Fixture',
            language,
          },
        })
      ).status(),
    ).toBe(200);
    const managedMail = (await (await request.get('http://127.0.0.1:18026/messages')).json()).find(
      (mail: any) => mail.to.includes(managedEmail),
    );
    const managedToken = new URLSearchParams(
      new URL(managedMail.text.match(/http[^\s]+/)[0]).hash.slice(1),
    ).get('token');
    expect(
      (
        await request.post(base + '/api/auth/confirm-email', {
          headers: { origin: base },
          data: { token: managedToken },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.post(base + '/api/auth/sign-in/email', {
          headers: { origin: base },
          data: { email: managedEmail, password },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.post(base + '/api/account/profile', {
          headers: { origin: base },
          data: {
            firstName: 'Managed',
            lastName: 'Fixture',
            nickname: 'Managed Fixture',
            username: managedUsername,
            language,
          },
        })
      ).status(),
    ).toBe(200);
    await page.goto(`/${language}/admin/users/`);
    await page.locator('[data-user-filter] [name=q]').fill(managedEmail);
    await page.locator('[data-user-filter] button').click();
    await expect(page.locator('[data-user-rows] tr')).toHaveCount(1);
    await page.locator('[data-user-rows]').getByRole('link').click();
    const record = page.locator('[data-user-record]');
    await expect(record).toContainText(managedEmail);
    const profileEditor = record.locator('[data-record-profile]');
    await profileEditor.locator('xpath=..').locator('summary').click();
    await profileEditor.locator('[name=firstName]').fill('ManagedUpdated');
    page.once('dialog', (dialog) => dialog.accept());
    await profileEditor
      .getByRole('button', {
        name: language === 'fr' ? 'Enregistrer le profil' : 'Save profile',
        exact: true,
      })
      .click();
    await expect(record).toContainText('ManagedUpdated');
    const roles = record.locator('[data-record-role]');
    await expect(roles.locator(`option[value="${baseRoles.comitee}"]`)).toHaveText(
      language === 'fr' ? 'Comité' : 'Committee',
    );
    await roles.locator('[name=roleId]').selectOption(baseRoles.comitee);
    await roles.locator('[data-role-edition]').selectOption(resourceIds['edition-game-27']);
    page.once('dialog', (dialog) => dialog.accept());
    await roles.locator('button').click();
    const assignment = record
      .locator('#roles > ul > li')
      .filter({ hasText: language === 'fr' ? 'Comité' : 'Committee' });
    await expect(assignment).toHaveCount(1);
    page.once('dialog', (dialog) => dialog.accept());
    await assignment
      .getByRole('button', { name: language === 'fr' ? 'Retirer' : 'Remove', exact: true })
      .click();
    await expect(assignment).toHaveCount(0);
    page.once('dialog', (dialog) => dialog.accept());
    await record.locator('[data-record-reset]').click();
    await expect
      .poll(async () => {
        const items = await (await request.get('http://127.0.0.1:18026/messages')).json();
        return items.some(
          (mail: any) => mail.to.includes(managedEmail) && mail.text.includes('/account/reset/'),
        );
      })
      .toBe(true);
    page.once('dialog', (dialog) => dialog.accept());
    await record.locator('[data-record-action="revoke-sessions"]').click();
    await expect
      .poll(async () => (await request.get(base + '/api/account/state')).status())
      .toBe(401);
    page.once('dialog', (dialog) => dialog.accept());
    await record.locator('[data-record-action="disable"]').click();
    await expect(record.locator('[data-record-action="enable"]')).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await record.locator('[data-record-action="enable"]').click();
    await expect(record.locator('[data-record-action="disable"]')).toBeVisible();
    expect(
      (
        await request.post(base + '/api/auth/sign-in/email', {
          headers: { origin: base },
          data: { email: managedEmail, password },
        })
      ).status(),
    ).toBe(200);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    const scopedRecord = new URL(page.url());
    scopedRecord.searchParams.set('editionId', resourceIds['edition-game-27']);
    scopedRecord.searchParams.set('intent', 'assignment');
    await page.goto(scopedRecord.toString());
    await page.locator('[data-language]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', language === 'fr' ? 'en' : 'fr');
    expect(new URL(page.url()).searchParams.get('editionId')).toBe(resourceIds['edition-game-27']);
    expect(new URL(page.url()).searchParams.get('intent')).toBe('assignment');
    await expect(page.locator('[data-user-record]')).toBeVisible();
    await page.locator('[data-language]').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath('user-record.png'), fullPage: true });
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

for (const language of ['fr', 'en'])
  test(`${language}: CMS edits publish without rebuild, builds forms and protects media`, async ({
    page,
    request,
  }, testInfo) => {
    test.skip(!process.env.TEST_DATABASE_URL, 'Requires isolated backend');
    const fr = language === 'fr',
      email = 'cms-browser-' + randomUUID() + '@example.invalid';
    const created = await request.post(base + '/api/auth/sign-up/email', {
      headers: { origin: base },
      data: {
        email,
        password,
        confirmPassword: password,
        name: 'Fictional CMS',
        firstName: 'Fictional',
        lastName: 'CMS',
        language,
      },
    });
    expect(created.status()).toBe(200);
    const mails = await (await request.get('http://127.0.0.1:18026/messages')).json();
    const link = mails
      .find((m: { to: string }) => m.to.includes(email))
      .text.match(/http[^\s]+/)[0];
    await page.goto(link);
    await expect(page).toHaveURL(new RegExp('/account/login/'));
    await page.locator('[name=email]').fill(email);
    await page.locator('[name=password]').fill(password);
    await page.locator('form button').click();
    await expect(page).toHaveURL(new RegExp('/account/$'));
    await page.goto(`/${language}/account/security/`);
    await page.locator('[data-kind=enable-mfa] [name=password]').fill(password);
    await page.locator('[data-kind=enable-mfa] button').click();
    await expect(page.locator('[data-enrollment] .secret-text').first()).toBeVisible();
    const uri = await page.locator('[data-enrollment] .secret-text').first().textContent();
    const secret = new URL(uri!).searchParams.get('secret')!;
    await page
      .locator('[data-endpoint="/api/auth/two-factor/verify-totp"] [name=code]')
      .fill(generateSync({ secret }));
    await page.locator('[data-endpoint="/api/auth/two-factor/verify-totp"] button').click();
    await expect(
      page.getByText(fr ? 'MFA activée.' : 'MFA enabled.', { exact: true }),
    ).toBeVisible();
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    try {
      await pool.query(
        "insert into role_assignment(user_id,role_id,scope) select id,'27000000-0000-4000-8000-000000000022','platform' from app_user where email=$1",
        [email],
      );
    } finally {
      await pool.end();
    }
    await page.goto(`/${language}/admin/cms/editions/`);
    await page
      .locator('[data-cms-toolbar]')
      .getByRole('button', { name: fr ? 'Créer' : 'Create', exact: true })
      .click();
    const editor = page.locator('.cms-editor');
    await editor.locator('[name=name]').fill('UI edition');
    const slug = 'ui-' + randomUUID();
    await editor.locator('[name=slug]').fill(slug);
    await editor.locator('[name=start]').fill('2029-03-02T18:00');
    await editor.locator('[name=end]').fill('2029-03-04T17:00');
    await editor.locator('[name=address]').fill('Fictional test address');
    await editor.locator('[data-field=venue] textarea').first().fill('Salle fictive');
    await editor
      .getByRole('button', { name: fr ? 'Enregistrer le brouillon' : 'Save draft', exact: true })
      .click();
    await expect(page).toHaveURL(/editionId=/);
    await expect(page.locator('.cms-editor [name=name]')).toHaveValue('UI edition');
    const editionId = new URL(page.url()).searchParams.get('editionId')!;
    const preview = await page.request.get(base + `/${language}/preview/${editionId}/`);
    expect(preview.status()).toBe(200);
    const previewHtml = await preview.text();
    expect(previewHtml).toContain(fr ? 'Brouillon privé' : 'Private draft');
    expect(previewHtml).toContain(fr ? 'Début' : 'Start');
    expect(previewHtml).not.toContain('<dt>registrationOpen</dt>');
    expect(
      (
        await request.get(base + `/${language}/preview/${editionId}/`, { maxRedirects: 0 })
      ).status(),
    ).toBe(302);

    await page.getByRole('button', { name: fr ? 'Publier' : 'Publish', exact: true }).click();
    await expect
      .poll(async () => (await request.get(base + `/${language}/editions/${slug}/`)).status())
      .toBe(200);
    await page.locator('.cms-editor [name=name]').fill('UI unpublished edit');
    await expect(page.locator('.cms-editor')).toHaveAttribute('data-dirty', 'true');
    page.once('dialog', (dialog) => dialog.dismiss());
    await page
      .locator('[data-cms-toolbar]')
      .getByRole('button', { name: fr ? 'Créer' : 'Create', exact: true })
      .click();
    await expect(page.locator('.cms-editor [name=name]')).toHaveValue('UI unpublished edit');
    await page.route(
      '**/api/cms/save?*',
      (route) =>
        route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ code: 'CONFLICT' }),
        }),
      { times: 1 },
    );
    await page
      .locator('.cms-editor')
      .getByRole('button', { name: fr ? 'Enregistrer le brouillon' : 'Save draft', exact: true })
      .click();
    await expect(page.locator('[data-cms-editor-feedback]')).toHaveAttribute('data-state', 'error');
    await expect(page.locator('.cms-editor [name=name]')).toHaveValue('UI unpublished edit');
    await expect(page.locator('.cms-editor')).toHaveAttribute('data-dirty', 'true');
    await page
      .locator('.cms-editor')
      .getByRole('button', { name: fr ? 'Enregistrer le brouillon' : 'Save draft', exact: true })
      .click();
    await expect(page.locator('[data-cms-feedback]')).toHaveText(
      fr ? 'Brouillon enregistré.' : 'Draft saved.',
    );
    expect(await (await request.get(base + `/${language}/editions/${slug}/`)).text()).not.toContain(
      'UI unpublished edit',
    );
    await page.getByRole('button', { name: fr ? 'Publier' : 'Publish', exact: true }).click();
    await expect
      .poll(async () => await (await request.get(base + `/${language}/editions/${slug}/`)).text())
      .toContain('UI unpublished edit');
    await page.goto(`/${language}/admin/cms/tournaments/?editionId=${editionId}`);
    await page
      .locator('[data-cms-toolbar]')
      .getByRole('button', { name: fr ? 'Créer' : 'Create', exact: true })
      .click();
    await page.locator('.cms-editor [name=name]').fill('UI tournament');
    await page.locator('.cms-editor [name=slug]').fill('ui-game');
    await page.locator('.cms-editor [data-field=description] textarea').first().fill('Jeu de test');
    await page
      .locator('.cms-editor')
      .getByRole('button', { name: fr ? 'Enregistrer le brouillon' : 'Save draft', exact: true })
      .click();
    await expect(page.locator('.cms-editor h2')).toHaveText(
      fr ? 'Modifier le brouillon' : 'Edit draft',
    );
    const sharp = (await import('sharp')).default;
    const png = await sharp({
      create: { width: 16, height: 16, channels: 3, background: '#42e1dd' },
    })
      .png()
      .toBuffer();
    const logoPicker = page.locator('[data-media-field=logo]');
    await logoPicker.locator('summary').click();
    await logoPicker.locator('input[type=file]').setInputFiles({
      name: 'invalid.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not an image'),
    });
    await logoPicker
      .getByLabel(fr ? 'Texte alternatif FR' : 'Alternative text FR', { exact: true })
      .fill('Logo fictif');
    await logoPicker
      .getByLabel(fr ? 'Texte alternatif EN' : 'Alternative text EN', { exact: true })
      .fill('Fictional logo');
    await logoPicker
      .getByRole('button', { name: fr ? 'Téléverser en privé' : 'Upload privately', exact: true })
      .click();
    await expect(logoPicker.locator('[role=status]')).toHaveAttribute('data-state', 'error');
    await expect(logoPicker.locator('select')).toHaveValue('');
    await expect(
      logoPicker.getByLabel(fr ? 'Texte alternatif FR' : 'Alternative text FR', { exact: true }),
    ).toHaveValue('Logo fictif');
    await logoPicker
      .locator('input[type=file]')
      .setInputFiles({ name: 'inline.png', mimeType: 'image/png', buffer: png });
    let releaseUpload!: () => void;
    const uploadGate = new Promise<void>((resolve) => {
      releaseUpload = resolve;
    });
    await page.route(
      '**/api/cms/media?*',
      async (route) => {
        await uploadGate;
        await route.continue();
      },
      { times: 1 },
    );
    const inlineResponse = page.waitForResponse(
      (r) => r.url().includes('/api/cms/media?') && r.request().method() === 'POST',
    );
    await logoPicker
      .getByRole('button', { name: fr ? 'Téléverser en privé' : 'Upload privately', exact: true })
      .click();
    try {
      await expect(logoPicker.locator('progress')).toBeVisible();
      await expect(logoPicker.locator('[role=status]')).toHaveAttribute('data-state', 'pending');
      await page
        .locator('.cms-editor')
        .getByRole('button', { name: fr ? 'Enregistrer le brouillon' : 'Save draft', exact: true })
        .click();
      await expect(page.locator('[data-cms-editor-feedback]')).toContainText(
        fr ? 'Attendez la fin' : 'Wait for the upload',
      );
      await expect(logoPicker.locator('select')).toHaveValue('');
    } finally {
      releaseUpload();
    }
    const uploaded = await inlineResponse;
    expect(uploaded.status()).toBe(200);
    const inlineAsset = await uploaded.json();
    expect(inlineAsset.tournamentId).toBeTruthy();
    await expect(logoPicker.locator('[role=status]')).toHaveAttribute('data-state', 'success');
    await expect(logoPicker.locator('select')).toHaveValue('/media/' + inlineAsset.id);
    await expect(logoPicker.locator('img')).toBeVisible();
    expect((await request.get(base + '/media/' + inlineAsset.id)).status()).toBe(404);
    await page
      .locator('.cms-editor')
      .getByRole('button', { name: fr ? 'Enregistrer le brouillon' : 'Save draft', exact: true })
      .click();
    await expect(logoPicker.locator('select')).toHaveValue('/media/' + inlineAsset.id);
    await logoPicker
      .getByRole('button', { name: fr ? 'Retirer du brouillon' : 'Remove from draft', exact: true })
      .click();
    await expect(logoPicker.locator('select')).toHaveValue('');
    await logoPicker.locator('select').selectOption('/media/' + inlineAsset.id);
    await page
      .locator('.cms-editor')
      .getByRole('button', { name: fr ? 'Enregistrer le brouillon' : 'Save draft', exact: true })
      .click();
    await expect(logoPicker.locator('select')).toHaveValue('/media/' + inlineAsset.id);
    const documents = page
      .locator('.cms-editor')
      .getByRole('group', { name: 'Documents', exact: true });
    await documents
      .getByRole('button', { name: fr ? 'Ajouter un \u00e9l\u00e9ment' : 'Add item', exact: true })
      .click();
    await documents.locator('[data-field=label] textarea').first().fill('Document fictif');
    await documents.locator('[data-field=label] textarea').last().fill('Fictional document');
    const documentPicker = documents.locator('[data-media-field=document]');
    await documentPicker.locator('summary').click();
    await documentPicker
      .locator('input[type=file]')
      .setInputFiles({ name: 'rules.pdf', mimeType: 'application/pdf', buffer: testPdf() });
    await documentPicker
      .getByLabel(fr ? 'Texte alternatif FR' : 'Alternative text FR', { exact: true })
      .fill('Document fictif');
    await documentPicker
      .getByLabel(fr ? 'Texte alternatif EN' : 'Alternative text EN', { exact: true })
      .fill('Fictional document');
    const pdfResponse = page.waitForResponse(
      (r) => r.url().includes('/api/cms/media?') && r.request().method() === 'POST',
    );
    await documentPicker
      .getByRole('button', {
        name: fr ? 'T\u00e9l\u00e9verser en priv\u00e9' : 'Upload privately',
        exact: true,
      })
      .click();
    const pdfUpload = await pdfResponse;
    expect(pdfUpload.status()).toBe(200);
    const pdfAsset = await pdfUpload.json();
    expect(pdfAsset.mime).toBe('application/pdf');
    await expect(documentPicker.locator('select')).toHaveValue('/media/' + pdfAsset.id);
    expect((await request.get(base + '/media/' + pdfAsset.id)).status()).toBe(404);
    await page
      .locator('.cms-editor')
      .getByRole('button', { name: fr ? 'Enregistrer le brouillon' : 'Save draft', exact: true })
      .click();
    await expect(documentPicker.locator('select')).toHaveValue('/media/' + pdfAsset.id);
    await page.screenshot({ path: testInfo.outputPath('cms-inline-media.png'), fullPage: true });
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    await page
      .getByRole('button', {
        name: fr ? 'Construire le formulaire d’inscription' : 'Build registration form',
        exact: true,
      })
      .click();
    const builder = page.locator('[data-form-builder]');
    await builder
      .getByRole('button', { name: fr ? 'Ajouter un champ' : 'Add field', exact: true })
      .click();
    await builder.locator('[data-field=label] textarea').first().fill('Riot ID');
    await builder
      .getByRole('button', {
        name: fr ? 'Publier cette définition' : 'Publish definition',
        exact: true,
      })
      .click();
    await expect(page.locator('[data-cms-feedback]')).toContainText(
      fr ? 'Version publiée' : 'Published version',
    );
    await page.goto(`/${language}/admin/cms/media/?editionId=${editionId}`);
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: png });
    await page
      .locator('[data-cms-list] > form')
      .getByLabel(fr ? 'Texte alternatif FR' : 'Alternative text FR', { exact: true })
      .fill('Fixture');
    await page
      .locator('[data-cms-list] > form')
      .getByLabel(fr ? 'Texte alternatif EN' : 'Alternative text EN', { exact: true })
      .fill('Fixture');
    const upload = page.waitForResponse(
      (r) => r.url().includes('/api/cms/media?') && r.request().method() === 'POST',
    );
    await page
      .getByRole('button', { name: fr ? 'Téléverser en privé' : 'Upload privately', exact: true })
      .click();
    const response = await upload;
    expect(response.status()).toBe(200);
    const asset = await response.json();
    expect((await request.get(base + '/media/' + asset.id)).status()).toBe(404);
    await expect(page.locator('[data-cms-list] img').first()).toBeVisible();
    if (testInfo.project.name === 'mobile')
      await expect(page.locator('.admin-menu')).not.toHaveAttribute('open', '');
    await page.screenshot({ path: testInfo.outputPath('cms-media.png'), fullPage: true });
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.goto(`/${language}/admin/cms/general/`);
    await expect(page.locator('select[name=editionId]').first()).toHaveValue(editionId);
    const badgeUsername = 'badge_' + randomUUID().replaceAll('-', '').slice(0, 12);
    expect(
      (
        await page.request.post(base + '/api/account/profile', {
          headers: { origin: base },
          data: {
            firstName: 'Fictional',
            lastName: 'Badge',
            nickname: 'Badge Fixture',
            username: badgeUsername,
            language,
          },
        })
      ).status(),
    ).toBe(200);
    await page.goto(`/${language}/admin/badges/?editionId=${editionId}`);
    await expect(page.locator('h1')).toHaveText(fr ? 'Badges imprimables' : 'Printable badges');
    const badgeEditor = page.locator('.badge-editor');
    await badgeEditor.locator('[name=name]').fill('Fictional badge template');
    await badgeEditor.locator('[name=widthMm]').fill('20');
    await badgeEditor
      .getByRole('button', {
        name: fr ? 'Enregistrer le mod\u00e8le' : 'Save template',
        exact: true,
      })
      .click();
    await expect(badgeEditor.locator('[data-badge-editor-feedback]')).toHaveAttribute(
      'data-state',
      'error',
    );
    await expect(badgeEditor.locator('[name=widthMm]')).toHaveValue('20');
    await badgeEditor.locator('[name=widthMm]').fill('85');
    const samplePdf = page.waitForResponse((r) => r.url().includes('/api/badges/sample'));
    await badgeEditor
      .getByRole('button', {
        name: fr ? 'Télécharger un aperçu fictif' : 'Download fictional preview',
        exact: true,
      })
      .click();
    const previewResponse = await samplePdf;
    expect(previewResponse.status()).toBe(200);
    expect(previewResponse.headers()['content-type']).toBe('application/pdf');
    await badgeEditor
      .getByRole('button', { name: fr ? 'Enregistrer le modèle' : 'Save template', exact: true })
      .click();
    await expect(page.locator('[data-badge-feedback]')).toContainText(
      fr ? 'Modèle enregistré.' : 'Template saved.',
    );
    const badgeFilter = page.locator('[data-badge-filter]');
    await badgeFilter.locator('[name=q]').fill(badgeUsername);
    await badgeFilter
      .getByRole('button', {
        name: fr ? 'Rechercher et réinitialiser la sélection' : 'Search and reset selection',
        exact: true,
      })
      .click();
    await expect(page.locator('.badge-person')).toHaveCount(1);
    await page.locator('.badge-person input').check();
    await expect
      .poll(() =>
        page
          .locator('.badge-person img')
          .evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    await expect(page.locator('[data-badge-export]')).toBeDisabled();
    await badgeEditor.locator('[name=enabled]').check();
    page.once('dialog', (dialog) => dialog.accept());
    await badgeEditor
      .getByRole('button', { name: fr ? 'Enregistrer le modèle' : 'Save template', exact: true })
      .click();
    await expect(page.locator('[data-badge-export]')).toBeEnabled();
    const generated = page.waitForResponse((r) => r.url().includes('/api/badges/export'));
    await page.locator('[data-badge-export]').click();
    const badgePdf = await generated;
    expect(badgePdf.status()).toBe(200);
    expect(badgePdf.headers()['x-badge-count']).toBe('1');
    expect(badgePdf.headers()['cache-control']).toBe('private, no-store');
    await expect(page.locator('[data-badge-feedback]')).toContainText(
      fr ? 'Contrôlez le PDF' : 'Review the PDF',
    );
    await page.screenshot({ path: testInfo.outputPath('badges-ui.png'), fullPage: true });
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
