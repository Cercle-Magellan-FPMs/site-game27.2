import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { generateSync } from 'otplib';
import { editionInput } from '../../src/server/cms/model';
import { paymentConfigInput } from '../../src/server/finance/model';
const base = 'http://127.0.0.1:4321',
  password = 'Fictional.Finance.Browser.2026!';
function fakeIban() {
  const bban = '000000000000';
  return 'BE' + String(98 - Number(BigInt(bban + '111400') % 97n)).padStart(2, '0') + bban;
}
async function setup(page: Page, lang: string) {
  const email = 'finance-browser-' + randomUUID() + '@example.invalid';
  const response = await page.request.post(base + '/api/auth/sign-up/email', {
    headers: { origin: base },
    data: {
      email,
      password,
      confirmPassword: password,
      name: 'Fictional Finance',
      firstName: 'Fictional',
      lastName: 'Finance',
      language: lang,
    },
  });
  expect(response.status()).toBe(200);
  const u = (await response.json()).user;
  const messages = await (await page.request.get('http://127.0.0.1:18026/messages')).json();
  const url = messages.find((m: any) => m.to.includes(email)).text.match(/http[^\s]+/)[0];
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
  const id = randomUUID(),
    slug = 'finance-' + randomUUID();
  const d = editionInput.parse({
    name: 'Fictional Finance GAME',
    year: 2028,
    slug,
    description: { fr: 'Recette fictive', en: 'Fictional test' },
    venue: { fr: 'Salle fictive', en: 'Test room' },
    address: 'Fictional test address',
    start: '2028-03-03T18:00:00+01:00',
    end: '2028-03-05T17:00:00+01:00',
    priceCents: 500,
    registrationEnabled: true,
    registrationValidation: 'automatic',
    registrationOpen: new Date(Date.now() - 86400000).toISOString(),
    registrationClose: new Date(Date.now() + 86400000).toISOString(),
    rules: { fr: 'Règlement fictif', en: 'Fictional regulations' },
  });
  const c = paymentConfigInput.parse({
    paymentsEnabled: true,
    ticketsEnabled: true,
    checkInEnabled: true,
    cancellationPolicy: 'release',
    accessConditionsConfirmed: true,
    methods: ['bank', 'cash'],
    beneficiary: 'Fictional test beneficiary',
    iban: fakeIban(),
    partialPayments: true,
    collectivePayments: true,
    instructions: {
      fr: 'Virement fictif de recette uniquement.',
      en: 'Fictional test transfer only.',
    },
  });
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
  try {
    await pool.query('begin');
    await pool.query(
      "insert into role_assignment(user_id,role_id,scope) values($1,'27000000-0000-4000-8000-000000000022','platform')",
      [u.id],
    );
    await pool.query(
      "insert into edition(id,legacy_id,slug,name,year,starts_at,ends_at,timezone,venue,address,status) values($1::uuid,$1::text,$2,$3,2028,$4,$5,$6,$7,$8,'published')",
      [id, slug, d.name, d.start, d.end, d.timezone, d.venue, d.address],
    );
    await pool.query(
      "insert into cms_resource(id,edition_id,kind,key,state,draft,published,revision) values($1,$1,'edition',$2,'published',$3,$3,1)",
      [id, slug, d],
    );
    await pool.query(
      'insert into payment_configuration(edition_id,data,updated_by) values($1,$2,$3)',
      [id, c, u.id],
    );
    await pool.query('commit');
  } catch (e) {
    await pool.query('rollback');
    throw e;
  } finally {
    await pool.end();
  }
  const r = await page.request.post(base + '/api/participation/event-register', {
    headers: { origin: base },
    data: { editionId: id, acceptRegulation: true },
  });
  expect(r.status()).toBe(200);
  return { id, userId: u.id };
}
for (const language of ['fr', 'en'])
  test(`${language}: financial summary, local EPC, manual receipt, one ticket and explicit admission`, async ({
    page,
  }, info) => {
    test.skip(!process.env.TEST_DATABASE_URL, 'Requires isolated PostgreSQL');
    const fr = language === 'fr',
      { id } = await setup(page, language);
    await page.goto(`/${language}/account/finance/`);
    await page
      .getByRole('button', { name: fr ? 'Voir mes paiements' : 'View my payments', exact: true })
      .click();
    await expect(
      page.getByRole('img', {
        name: fr
          ? 'QR EPC de préparation du virement, sans confirmation de paiement'
          : 'EPC QR to prepare a bank transfer, not proof of payment',
      }),
    ).toBeVisible();
    expect(await page.locator('[data-finance-detail]').textContent()).toContain(
      fr ? 'En attente' : 'Pending',
    );
    await page.goto(`/${language}/admin/operations/finance/?editionId=${id}`);
    const receipt = page.locator('form').filter({
      has: page.getByRole('heading', {
        name: fr ? 'Enregistrer un encaissement effectif' : 'Record funds actually received',
        exact: true,
      }),
    });
    await receipt
      .getByLabel(fr ? 'Montant en centimes' : 'Amount in cents', { exact: true })
      .fill('500');
    await receipt
      .getByLabel(
        fr
          ? 'Référence unique de l’encaissement / ligne bancaire'
          : 'Unique receipt / bank statement reference',
        { exact: true },
      )
      .fill('FAKE-BROWSER-' + randomUUID());
    await receipt
      .getByLabel(fr ? 'Justification' : 'Reason', { exact: true })
      .fill('Fictional test receipt, no real cash');
    const paidResponse = page.waitForResponse(
      (r) => r.url().includes('/api/finance/receive') && r.request().method() === 'POST',
    );
    await receipt
      .getByRole('button', {
        name: fr ? 'Confirmer l’encaissement' : 'Confirm receipt',
        exact: true,
      })
      .click();
    const t = await paidResponse;
    expect(t.status()).toBe(200);
    const transaction = await t.json();
    await page
      .getByRole('button', {
        name: fr ? 'Voir le dossier financier' : 'View financial details',
        exact: true,
      })
      .click();
    const allocation = page.locator('form').filter({
      has: page.getByRole('heading', {
        name: fr ? 'Affecter un encaissement' : 'Allocate a received payment',
        exact: true,
      }),
    });
    await allocation
      .getByLabel(fr ? 'UUID de transaction' : 'Transaction UUID', { exact: true })
      .fill(transaction.id);
    await allocation
      .getByLabel(fr ? 'Montant en centimes' : 'Amount in cents', { exact: true })
      .fill('500');
    const allocated = page.waitForResponse(
      (r) => r.url().includes('/api/finance/allocate') && r.request().method() === 'POST',
    );
    await allocation
      .getByRole('button', { name: fr ? 'Affecter' : 'Allocate', exact: true })
      .click();
    expect((await allocated).status()).toBe(200);
    await page.goto(`/${language}/account/finance/`);
    await expect(page.getByText(fr ? 'Payé' : 'Paid', { exact: true })).toBeVisible();
    await page
      .getByRole('button', { name: fr ? 'Obtenir mon billet' : 'Get my ticket', exact: true })
      .click();
    await expect(
      page.getByRole('img', {
        name: fr ? 'QR de mon billet individuel' : 'QR for my individual ticket',
      }),
    ).toBeVisible();
    const reference = (await page.locator('[data-finance-content] p').allTextContents()).find((t) =>
      /^T-[A-F0-9]+$/.test(t),
    )!;
    expect(reference).toBeTruthy();
    await page.screenshot({ path: info.outputPath('payments-ticket.png'), fullPage: true });
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.goto(`/${language}/admin/operations/checkin/?editionId=${id}`);
    await page
      .getByLabel(fr ? 'Référence du billet ou jeton QR' : 'Ticket reference or QR token', {
        exact: true,
      })
      .fill(reference);
    await page
      .getByRole('button', {
        name: fr ? 'Vérifier sans enregistrer de présence' : 'Check without recording arrival',
        exact: true,
      })
      .click();
    await expect(
      page.getByText(fr ? 'Entrée autorisée' : 'Admission allowed', { exact: true }),
    ).toBeVisible();
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    try {
      expect(
        (await pool.query('select count(*)::int n from check_in_event where edition_id=$1', [id]))
          .rows[0].n,
      ).toBe(0);
    } finally {
      await pool.end();
    }
    await page
      .getByRole('button', {
        name: fr ? 'Enregistrer explicitement l’arrivée' : 'Explicitly record arrival',
        exact: true,
      })
      .click();
    await expect(
      page.getByText(fr ? 'Participant déjà enregistré' : 'Participant already checked in', {
        exact: true,
      }),
    ).toBeVisible();
    await page.evaluate(() =>
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: () => Promise.reject(new DOMException('Fictional denied camera', 'NotAllowedError')),
      }),
    );
    await page
      .getByRole('button', { name: fr ? 'Démarrer la caméra' : 'Start camera', exact: true })
      .click();
    await expect(
      page.getByText(
        fr
          ? 'Caméra indisponible. Autorisez l’accès ou utilisez une référence manuelle.'
          : 'Camera unavailable. Allow access or use a manual reference.',
        { exact: true },
      ),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath('check-in.png'), fullPage: true });
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
