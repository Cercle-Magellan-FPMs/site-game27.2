import sharp from 'sharp';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { generateSync } from 'otplib';
import { editionInput } from '../../src/server/cms/model';
const base = 'http://127.0.0.1:4321',
  password = 'Fictional.Catering.Browser.2026!';
async function setup(page: Page, lang: string) {
  const email = 'catering-browser-' + randomUUID() + '@example.invalid';
  const signup = await page.request.post('/api/auth/sign-up/email', {
    headers: { origin: base },
    data: {
      email,
      password,
      confirmPassword: password,
      name: 'Fictional Catering',
      firstName: 'Fictional',
      lastName: 'Catering',
      language: lang,
    },
  });
  expect(signup.status()).toBe(200);
  const user = (await signup.json()).user;
  const messages = await (await page.request.get('http://127.0.0.1:18026/messages')).json(),
    url = messages.find((m: any) => m.to.includes(email)).text.match(/http[^\s]+/)[0];
  await page.goto(url);
  await expect(page).toHaveURL(/account\/login\//);
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await page.locator('form button').click();
  await expect(page).toHaveURL(/account\/$/);
  await page.goto(`/${lang}/account/security/`);
  await page.locator('[data-kind=enable-mfa] [name=password]').fill(password);
  await page.locator('[data-kind=enable-mfa] button').click();
  const secretText = page.locator('[data-enrollment] .secret-text').first();
  await expect(secretText).toBeVisible();
  const secret = new URL((await secretText.textContent())!).searchParams.get('secret')!;
  await page
    .locator('[data-endpoint="/api/auth/two-factor/verify-totp"] [name=code]')
    .fill(generateSync({ secret }));
  await page.locator('[data-endpoint="/api/auth/two-factor/verify-totp"] button').click();
  await expect(
    page.getByText(lang === 'fr' ? 'MFA activée.' : 'MFA enabled.', { exact: true }),
  ).toBeVisible();
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
  try {
    await pool.query(
      "insert into role_assignment(user_id,role_id,scope) values($1,'27000000-0000-4000-8000-000000000022','platform')",
      [user.id],
    );
  } finally {
    await pool.end();
  }
  const data = editionInput.parse({
    name: 'Fictional Catering GAME',
    slug: 'food-browser-' + randomUUID(),
    year: 2028,
    description: { fr: 'Recette fictive', en: 'Fictional test' },
    venue: { fr: 'Salle fictive', en: 'Fictional room' },
    address: 'Fictional test address',
    start: '2028-03-03T18:00:00+01:00',
    end: '2028-03-05T17:00:00+01:00',
  });
  const response = await page.request.post('/api/cms/create', {
    headers: { origin: base },
    data: { kind: 'edition', data },
  });
  expect(response.status()).toBe(200);
  const edition = await response.json();
  const publish = await page.request.post('/api/cms/transition', {
    headers: { origin: base },
    data: { id: edition.id, revision: edition.revision, action: 'publish' },
  });
  expect(publish.status()).toBe(200);
  return edition.id as string;
}
async function accessible(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
}
for (const lang of ['fr', 'en'])
  test(`${lang}: catering menu to collection without financial mutations`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(90000);
    page.setDefaultTimeout(10000);
    const fr = lang === 'fr',
      tr = (a: string, b: string) => (fr ? a : b),
      id = await setup(page, lang);
    page.on('dialog', (dialog) => dialog.accept());
    await page.goto(`/${lang}/admin/catering/?editionId=${id}`);
    await page.getByRole('button', { name: tr('Catégories', 'Categories'), exact: true }).click();
    await page.getByLabel(tr('Titre FR', 'Title FR'), { exact: true }).fill('Catégorie fictive');
    await page.getByLabel(tr('Titre EN', 'Title EN'), { exact: true }).fill('Fictional category');
    await page.route(
      '**/api/catering/category',
      (route) => route.fulfill({ status: 409, json: { code: 'CONFLICT' } }),
      { times: 1 },
    );
    await page
      .getByRole('button', { name: tr('Enregistrer et publier', 'Save and publish'), exact: true })
      .click();
    await expect(page.locator('.food-editor [role=status][data-state=error]')).toContainText(
      tr('Ce contenu a changé', 'This content changed'),
    );
    await expect(page.getByLabel(tr('Titre FR', 'Title FR'), { exact: true })).toHaveValue(
      'Catégorie fictive',
    );

    await page
      .getByRole('button', { name: tr('Enregistrer et publier', 'Save and publish'), exact: true })
      .click();
    await expect(page.locator('[data-food-feedback]')).toHaveText(
      tr('Contenu enregistré.', 'Content saved.'),
    );
    await page.getByRole('button', { name: tr('Produits', 'Products'), exact: true }).click();
    await page
      .getByLabel(tr('Nom du produit FR', 'Product name FR'), { exact: true })
      .fill('Produit fictif');
    await page
      .getByLabel(tr('Nom du produit EN', 'Product name EN'), { exact: true })
      .fill('Fictional product');
    await page
      .getByLabel(tr('Gestion du stock', 'Stock mode'), { exact: true })
      .selectOption('limited');
    await page.getByLabel(tr('Stock total', 'Total stock'), { exact: true }).fill('2');
    await page
      .getByLabel(tr('Disponible à la réservation', 'Available for reservation'), { exact: true })
      .check();
    await page
      .getByLabel(
        tr(
          'Disponible sur tous les créneaux, y compris futurs',
          'Available in every slot, including future slots',
        ),
        { exact: true },
      )
      .check();
    await page
      .getByLabel(
        tr(
          'J’ai revérifié les allergènes de cette recette, de ses variantes et options',
          'I reviewed allergens for this recipe, variants and options',
        ),
        { exact: true },
      )
      .check();
    await page
      .getByRole('button', { name: tr('Enregistrer et publier', 'Save and publish'), exact: true })
      .click();
    await expect(
      page.getByLabel(tr('Élément à modifier', 'Item to edit'), { exact: true }),
    ).not.toHaveValue('');
    const photo = page.locator('fieldset[data-media-field=food]');
    await photo
      .getByText(tr('Ajouter ou remplacer un fichier', 'Add or replace a file'), { exact: true })
      .click();
    const bytes = await sharp({
      create: { width: 64, height: 64, channels: 3, background: '#42e1dd' },
    })
      .png()
      .toBuffer();
    await photo
      .locator('input[type=file]')
      .setInputFiles({ name: 'fictional-food.png', mimeType: 'image/png', buffer: bytes });
    await photo
      .getByLabel(tr('Texte alternatif FR', 'Alternative text FR'), { exact: true })
      .fill('Photo fictive');
    await photo
      .getByLabel(tr('Texte alternatif EN', 'Alternative text EN'), { exact: true })
      .fill('Fictional photo');
    await photo
      .getByRole('button', { name: tr('Téléverser en privé', 'Upload privately'), exact: true })
      .click();
    await expect(photo.locator('select')).not.toHaveValue('');
    await page
      .getByLabel(tr('Référence des droits de la photo', 'Photo rights reference'), { exact: true })
      .fill('Fictional generated fixture; no real photo');
    await page
      .getByRole('button', {
        name: tr(
          'Approuver la photo sélectionnée pour publication',
          'Approve selected photo for publication',
        ),
        exact: true,
      })
      .click();
    await expect(
      page.getByText(
        tr(
          'Photo approuvée. Le produit reste à publier.',
          'Photo approved. The product still needs publication.',
        ),
        { exact: true },
      ),
    ).toBeVisible();
    await page
      .getByLabel(
        tr(
          'J’ai revérifié les allergènes de cette recette, de ses variantes et options',
          'I reviewed allergens for this recipe, variants and options',
        ),
        { exact: true },
      )
      .check();
    await page
      .getByRole('button', { name: tr('Enregistrer et publier', 'Save and publish'), exact: true })
      .click();
    await expect(page.locator('.food-editor')).toHaveAttribute('data-dirty', 'false');
    await page.getByRole('button', { name: tr('Créneaux', 'Slots'), exact: true }).click();
    await page
      .getByLabel(tr('Libellé du créneau FR', 'Slot label FR'), { exact: true })
      .fill('Créneau fictif');
    await page
      .getByLabel(tr('Libellé du créneau EN', 'Slot label EN'), { exact: true })
      .fill('Fictional slot');
    await page
      .getByLabel(tr('Début (date et fuseau ISO)', 'Start (ISO date and timezone)'), {
        exact: true,
      })
      .fill(new Date(Date.now() + 86400000).toISOString());
    await page
      .getByLabel(tr('Fin (date et fuseau ISO)', 'End (ISO date and timezone)'), { exact: true })
      .fill(new Date(Date.now() + 88200000).toISOString());
    await page.getByLabel(tr('État', 'Status'), { exact: true }).selectOption('open');
    await page.getByLabel(tr('Capacité', 'Capacity'), { exact: true }).selectOption('limited');
    await page
      .getByLabel(
        tr('Capacité commandes (vide : aucune limite)', 'Order capacity (empty: no limit)'),
        { exact: true },
      )
      .fill('1');
    await page
      .getByRole('button', { name: tr('Enregistrer le créneau', 'Save slot'), exact: true })
      .click();
    await expect(
      page.getByLabel(tr('Élément à modifier', 'Item to edit'), { exact: true }),
    ).not.toHaveValue('');
    await page.getByRole('button', { name: tr('Paramètres', 'Settings'), exact: true }).click();
    await page.getByLabel(tr('Menu publié', 'Menu published'), { exact: true }).check();
    await page
      .getByLabel(tr('Réservations autorisées par l’édition', 'Edition permits reservations'), {
        exact: true,
      })
      .check();
    await page
      .getByLabel(tr('Cuisine autorisée par l’édition', 'Edition permits kitchen'), { exact: true })
      .check();
    await page
      .getByLabel(tr('Éligibilité', 'Eligibility'), { exact: true })
      .selectOption('verified-account');
    await page
      .getByRole('button', { name: tr('Enregistrer et publier', 'Save and publish'), exact: true })
      .click();
    await expect(page.locator('.food-editor')).toHaveAttribute('data-dirty', 'false');
    await accessible(page);
    await page.goto(`/${lang}/account/catering/?editionId=${id}`);
    const product = page.locator('[data-food-menu] .food-product');
    await expect(product).toHaveCount(1);
    await expect
      .poll(() => product.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await product
      .getByRole('button', { name: tr('Ajouter au panier', 'Add to cart'), exact: true })
      .click();
    await expect(page.locator('[data-food-cart] form')).toHaveAttribute('data-dirty', 'true');
    await page
      .getByLabel(tr('Créneau de retrait obligatoire', 'Required collection slot'), { exact: true })
      .selectOption({
        label:
          (await page
            .getByLabel(tr('Créneau de retrait obligatoire', 'Required collection slot'), {
              exact: true,
            })
            .locator('option')
            .nth(1)
            .textContent()) || '',
      });
    let release: (() => void) | undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/catering/reserve', async (route) => {
      await held;
      await route.continue();
    });
    await page
      .getByRole('button', {
        name: tr('Confirmer ma réservation', 'Confirm reservation'),
        exact: true,
      })
      .click();
    await expect(page.locator('[data-food-public]')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('[data-food-own] .food-order')).toHaveCount(0);
    release!();
    await expect(page.locator('[data-food-own] .food-order')).toHaveCount(1);
    await expect(page.locator('[data-food-feedback]')).toContainText(
      tr('Réservation confirmée', 'Reservation confirmed'),
    );
    await accessible(page);
    await page.goto(`/${lang}/admin/catering/kitchen/?editionId=${id}`);
    let card = page.locator('[data-food-orders] .food-order');
    await expect(card).toHaveCount(1);
    await expect
      .poll(() =>
        card.locator('.food-avatar').evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await card.getByRole('checkbox').check();
    await page
      .getByRole('button', { name: tr('Préparer la sélection', 'Prepare selected'), exact: true })
      .click();
    await expect(card).toContainText(tr('En préparation', 'Preparing'));
    await card.getByRole('checkbox').check();
    await page
      .getByRole('button', { name: tr('Marquer prête', 'Mark ready'), exact: true })
      .click();
    await expect(card).toContainText(tr('Prête', 'Ready'));
    await card.getByRole('checkbox').check();
    await page
      .getByRole('button', { name: tr('Confirmer le retrait', 'Confirm collection'), exact: true })
      .click();
    await expect(card).toContainText(tr('Retirée', 'Collected'));
    await accessible(page);
    await page.screenshot({ path: testInfo.outputPath('catering-kitchen.png'), fullPage: true });
    await page.goto(`/${lang}/account/catering/?editionId=${id}`);
    await expect(page.locator('[data-food-own]')).toContainText(tr('Retirée', 'Collected'));
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    try {
      for (const table of ['financial_order', 'payment_transaction', 'ticket', 'check_in_event']) {
        expect(
          (
            await pool.query('select count(*)::integer n from ' + table + ' where edition_id=$1', [
              id,
            ])
          ).rows[0].n,
        ).toBe(0);
      }
    } finally {
      await pool.end();
    }
  });
