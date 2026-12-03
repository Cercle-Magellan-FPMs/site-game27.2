import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { editionInput, tournamentInput } from '../../src/server/cms/model';
const base = 'http://127.0.0.1:4321',
  password = 'Fictional.Browser.Password.2026!';
async function fixture() {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
  const editionId = randomUUID(),
    tournamentId = randomUUID(),
    slug = 'participation-' + randomUUID(),
    soloId = randomUUID();
  const fieldId = randomUUID(),
    collectiveId = randomUUID();
  const edition = editionInput.parse({
    name: 'Fictional GAME',
    year: 2028,
    slug,
    description: { fr: 'Édition de recette', en: 'Test edition' },
    venue: { fr: 'Salle fictive', en: 'Fictional venue' },
    address: 'Test address',
    start: '2028-03-03T18:00:00+01:00',
    end: '2028-03-05T17:00:00+01:00',
    registrationEnabled: true,
    registrationValidation: 'automatic',
    registrationOpen: new Date(Date.now() - 86400000).toISOString(),
    registrationClose: new Date(Date.now() + 86400000).toISOString(),
    rules: { fr: 'Règlement fictif', en: 'Fictional rules' },
  });
  const tournament = tournamentInput.parse({
    name: 'Fictional Team Tournament',
    slug: 'team-test',
    description: { fr: 'Test en équipe', en: 'Team test' },
    rules: { fr: 'Règles du tournoi', en: 'Tournament rules' },
    confirmed: true,
    registrationEnabled: true,
    mode: 'team',
    minPlayers: 2,
    maxPlayers: 2,
    validation: 'automatic',
    registrationOpen: edition.registrationOpen,
    registrationClose: edition.registrationClose,
  });
  const solo = tournamentInput.parse({
    ...tournament,
    name: 'Fictional Solo Tournament',
    slug: 'solo-test',
    mode: 'individual',
    minPlayers: 1,
    maxPlayers: 1,
  });
  try {
    await pool.query('begin');
    await pool.query(
      "insert into edition(id,legacy_id,slug,name,year,starts_at,ends_at,timezone,venue,address,status) values($1::uuid,$1::text,$2,$3,2028,$4,$5,$6,$7,$8,'published')",
      [
        editionId,
        slug,
        edition.name,
        edition.start,
        edition.end,
        edition.timezone,
        edition.venue,
        edition.address,
      ],
    );
    await pool.query(
      "insert into cms_resource(id,edition_id,kind,key,draft,published,state) values($1,$1,'edition',$2,$3,$3,'published')",
      [editionId, editionId, edition],
    );
    await pool.query(
      "insert into cms_route(kind,scope_id,slug,resource_id) values('edition','00000000-0000-0000-0000-000000000000',$1,$2)",
      [slug, editionId],
    );
    for (const [id, data] of [
      [tournamentId, tournament],
      [soloId, solo],
    ] as const) {
      await pool.query(
        'insert into tournament(id,edition_id,legacy_id,slug,name,confirmed) values($1::uuid,$2::uuid,$1::text,$3,$4,true)',
        [id, editionId, data.slug, data.name],
      );
      await pool.query(
        "insert into cms_resource(id,edition_id,tournament_id,kind,key,draft,published,state) values($1::uuid,$2::uuid,$1::uuid,'tournament',$1::text,$3,$3,'published')",
        [id, editionId, data],
      );
      await pool.query(
        "insert into cms_route(kind,scope_id,slug,resource_id) values('tournament',$1,$2,$3)",
        [editionId, data.slug, id],
      );
    }
    await pool.query(
      "insert into form_version(tournament_id,version,state,definition) values($1,1,'published',$2)",
      [
        tournamentId,
        {
          fields: [
            {
              id: fieldId,
              type: 'short-text',
              scope: 'individual',
              label: { fr: 'Pseudo en jeu', en: 'In-game nickname' },
              description: { fr: '', en: '' },
              required: true,
              order: 0,
              purpose: 'game-id',
              options: [],
            },
            {
              id: collectiveId,
              type: 'select',
              scope: 'collective',
              label: { fr: 'Stratégie collective', en: 'Team strategy' },
              description: { fr: '', en: '' },
              required: true,
              order: 1,
              purpose: 'preference',
              options: [
                { id: 'left', label: { fr: 'Gauche', en: 'Left' } },
                { id: 'right', label: { fr: 'Droite', en: 'Right' } },
              ],
            },
          ],
        },
      ],
    );
    await pool.query('commit');
  } catch (e) {
    await pool.query('rollback');
    throw e;
  } finally {
    await pool.end();
  }
  return { editionId, tournamentId, soloId, slug, fieldId, collectiveId };
}
async function player(request: APIRequestContext, page: Page, language: string) {
  const email = 'phase4-browser-' + randomUUID() + '@example.invalid',
    nickname = 'Pixel-' + randomUUID().slice(0, 6),
    username = 'player_' + randomUUID().replaceAll('-', '').slice(0, 10);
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
  const link = mails.find((m: any) => m.to.includes(email)).text.match(/http[^\s]+/)[0],
    token = new URLSearchParams(new URL(link).hash.slice(1)).get('token');
  expect(
    (
      await request.post(base + '/api/auth/confirm-email', {
        headers: { origin: base },
        data: { token },
      })
    ).status(),
  ).toBe(200);
  await page.goto(`/${language}/account/login/`);
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await page.locator('form button').click();
  await expect(page).toHaveURL(/\/account\/$/);
  expect(
    (
      await page.request.post(base + '/api/account/profile', {
        headers: { origin: base },
        data: {
          firstName: 'Fictional',
          lastName: 'Player',
          nickname,
          username,
          language,
          phone: '',
          phoneCountry: 'BE',
        },
      })
    ).status(),
  ).toBe(200);
  const account = await (await page.request.get(base + '/api/account/state')).json();
  return { email, nickname, username, userId: account.user.id };
}
async function selectEdition(
  page: Page,
  language: string,
  editionId: string,
  section = 'registrations',
) {
  await page.goto(`/${language}/account/play/${section}/`);
  await page
    .getByRole('combobox', { name: language === 'fr' ? 'Édition' : 'Edition', exact: true })
    .selectOption(editionId);
}
async function register(page: Page, language: string, editionId: string) {
  await selectEdition(page, language, editionId);
  await page
    .getByLabel(
      language === 'fr'
        ? 'J’accepte personnellement le règlement et les conditions présentés ci-dessus.'
        : 'I personally accept the regulations and conditions shown above.',
      { exact: true },
    )
    .check();
  await page
    .getByRole('button', {
      name: language === 'fr' ? 'M’inscrire au GAME' : 'Register for GAME',
      exact: true,
    })
    .click();
  await expect(
    page.getByText(language === 'fr' ? 'Mon inscription : Acceptée' : 'My registration: Accepted', {
      exact: true,
    }),
  ).toBeVisible();
}
for (const language of ['fr', 'en']) {
  test(`${language}: player-controlled team invitations, private forms, tournament entry and captain transfer`, async ({
    page,
    request,
    browser,
  }, testInfo) => {
    test.skip(!process.env.TEST_DATABASE_URL, 'Requires isolated backend');
    test.setTimeout(90000);
    const fr = language === 'fr',
      data = await fixture();
    const friendContext = await browser.newContext({ viewport: page.viewportSize()! }),
      friendPage = await friendContext.newPage();
    page.on('dialog', (d) => d.accept());
    friendPage.on('dialog', (d) => d.accept());
    try {
      const cap = await player(request, page, language),
        friend = await player(friendContext.request, friendPage, language);
      await register(page, language, data.editionId);
      await register(friendPage, language, data.editionId);
      await selectEdition(page, language, data.editionId, 'teams');
      await page.locator('[name=teamName]').fill('Browser Pixels ' + randomUUID().slice(0, 6));
      await page
        .getByRole('button', { name: fr ? 'Créer mon équipe' : 'Create my team', exact: true })
        .click();
      const picker = page.locator('[data-player-picker]');
      await expect(picker.locator('[name=playerQuery]')).toBeVisible();
      const teamId = new URL(page.url()).searchParams.get('teamId')!;
      await picker.locator('[name=playerQuery]').fill('@' + friend.username);
      await picker.getByRole('button', { name: fr ? 'Rechercher' : 'Search', exact: true }).click();
      const found = picker.locator('[data-player-results] li');
      await expect(found).toHaveCount(1);
      await expect(found).toContainText(friend.nickname + ' · @' + friend.username);
      await expect(found).not.toContainText(friend.email);
      await found.getByRole('button').click();
      await expect(page.locator('[data-participation-feedback]')).toContainText(
        fr ? 'Demande enregistrée' : 'Request recorded',
      );
      await selectEdition(friendPage, language, data.editionId, 'invitations');
      await friendPage
        .getByRole('button', {
          name: fr ? 'Accepter cette invitation' : 'Accept invitation',
          exact: true,
        })
        .click();
      await expect(
        friendPage.getByText(fr ? 'Aucune invitation.' : 'No invitations.', { exact: true }),
      ).toBeVisible();
      await selectEdition(page, language, data.editionId, 'tournaments');
      const card = page.locator('[data-participation-content] article').filter({
        has: page.getByRole('heading', { name: 'Fictional Team Tournament', exact: true }),
      });
      await card
        .getByRole('button', {
          name: fr ? 'Préparer la composition' : 'Prepare roster',
          exact: true,
        })
        .click();
      await expect(page.locator('[data-participation-detail]')).toContainText(
        fr ? 'Composition pour ce tournoi' : 'Roster for this tournament',
      );
      const entryId = new URL(page.url()).searchParams.get('entryId')!;
      await page
        .getByRole('combobox', { name: cap.nickname + ' · @' + cap.username, exact: true })
        .selectOption('starter');
      await page
        .getByRole('combobox', { name: friend.nickname + ' · @' + friend.username, exact: true })
        .selectOption('starter');
      await page
        .getByRole('button', {
          name: fr ? 'Enregistrer la composition' : 'Save roster',
          exact: true,
        })
        .click();
      await expect(page.locator('[data-participation-feedback]')).toContainText(
        fr ? 'Modification enregistrée' : 'Change saved',
      );
      await page.locator(`[data-field-id="${data.collectiveId}"]`).selectOption('left');
      await page
        .getByRole('button', {
          name: fr ? 'Enregistrer les réponses collectives' : 'Save collective answers',
          exact: true,
        })
        .click();
      async function confirmOwn(p: Page, answer: string) {
        await p.locator(`[data-field-id="${data.fieldId}"]`).fill(answer);
        await p
          .getByLabel(
            fr
              ? 'J’accepte personnellement le règlement de ce tournoi.'
              : 'I personally accept this tournament’s regulations.',
            { exact: true },
          )
          .check();
        await p
          .getByLabel(
            fr
              ? 'Je confirme remplir les conditions d’éligibilité.'
              : 'I confirm that I satisfy the eligibility conditions.',
            { exact: true },
          )
          .check();
        const completed = p.waitForResponse(
          (r) =>
            r.url().includes('/api/participation/entry-confirm') && r.request().method() === 'POST',
        );
        await p
          .getByRole('button', {
            name: fr
              ? 'Confirmer personnellement ma participation'
              : 'Personally confirm participation',
            exact: true,
          })
          .click();
        expect((await completed).status()).toBe(200);
        await expect(p.locator('[data-participation-feedback]')).toContainText(
          fr ? 'Modification enregistrée' : 'Change saved',
        );
      }
      await confirmOwn(page, 'captain-game-id');
      await selectEdition(friendPage, language, data.editionId, 'tournaments');
      await friendPage
        .getByRole('button', { name: fr ? 'Voir mon inscription' : 'View my entry', exact: true })
        .click();
      await confirmOwn(friendPage, 'friend-private-marker');
      await page
        .getByRole('button', {
          name: fr ? 'Soumettre mon inscription au tournoi' : 'Submit my tournament entry',
          exact: true,
        })
        .click();
      await expect(page.locator('[data-participation-detail]')).toContainText(
        fr ? 'Acceptée' : 'Accepted',
      );
      const capView = await (
        await page.request.get(base + '/api/participation/entry?id=' + entryId)
      ).json();
      expect(JSON.stringify(capView)).not.toContain('friend-private-marker');
      expect(capView.entry.snapshot.roster).toHaveLength(2);
      expect(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
          .violations,
      ).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({ path: testInfo.outputPath('participant-entry.png'), fullPage: true });
      await page.goto(`/${language}/account/play/teams/?teamId=${teamId}`);
      await page
        .getByRole('button', {
          name: fr ? 'Transférer le rôle' : 'Transfer captaincy',
          exact: true,
        })
        .click();
      await expect(
        page.getByRole('button', {
          name: fr ? 'Quitter cette équipe' : 'Leave this team',
          exact: true,
        }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: fr ? 'Quitter cette équipe' : 'Leave this team', exact: true })
        .click();
      const after = await (
        await page.request.get(base + '/api/participation/entry?id=' + entryId)
      ).json();
      expect(after.entry.snapshot.roster).toEqual(capView.entry.snapshot.roster);
    } finally {
      await friendContext.close();
    }
  });
  test(`${language}: solo participation and notifications remain independent of teams and payments`, async ({
    page,
    request,
  }, testInfo) => {
    test.skip(!process.env.TEST_DATABASE_URL, 'Requires isolated backend');
    const fr = language === 'fr',
      data = await fixture();
    await player(request, page, language);
    await register(page, language, data.editionId);
    await selectEdition(page, language, data.editionId, 'tournaments');
    const card = page.locator('[data-participation-content] article').filter({
      has: page.getByRole('heading', { name: 'Fictional Solo Tournament', exact: true }),
    });
    await card
      .getByRole('button', {
        name: fr ? 'Préparer mon inscription individuelle' : 'Prepare my individual entry',
        exact: true,
      })
      .click();
    await expect(page.locator('[data-participation-detail]')).toContainText(
      fr ? 'Ma participation' : 'My participation',
    );
    await page
      .getByLabel(
        fr
          ? 'J’accepte personnellement le règlement de ce tournoi.'
          : 'I personally accept this tournament’s regulations.',
        { exact: true },
      )
      .check();
    await page
      .getByLabel(
        fr
          ? 'Je confirme remplir les conditions d’éligibilité.'
          : 'I confirm that I satisfy the eligibility conditions.',
        { exact: true },
      )
      .check();
    await page
      .getByRole('button', {
        name: fr
          ? 'Confirmer personnellement ma participation'
          : 'Personally confirm participation',
        exact: true,
      })
      .click();
    await expect(page.locator('[data-participation-feedback]')).toContainText(
      fr ? 'Modification enregistrée' : 'Change saved',
    );
    await page
      .getByRole('button', {
        name: fr ? 'Soumettre mon inscription au tournoi' : 'Submit my tournament entry',
        exact: true,
      })
      .click();
    await expect(page.locator('[data-participation-detail]')).toContainText(
      fr ? 'Acceptée' : 'Accepted',
    );
    await page.goto(`/${language}/account/play/notifications/`);
    await expect(
      page
        .getByRole('button', { name: fr ? 'Marquer comme lue' : 'Mark as read', exact: true })
        .first(),
    ).toBeVisible();
    await page
      .getByRole('button', { name: fr ? 'Marquer comme lue' : 'Mark as read', exact: true })
      .first()
      .click();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath('participant-notifications.png'),
      fullPage: true,
    });
  });
}

async function enableStaffMfa(page: Page) {
  const enabled = await page.request.post(base + '/api/auth/two-factor/enable', {
    headers: { origin: base },
    data: { password },
  });
  expect(enabled.status()).toBe(200);
  const uri = (await enabled.json()).totpURI,
    secret = new URL(uri).searchParams.get('secret')!;
  const { generateSync } = await import('otplib');
  expect(
    (
      await page.request.post(base + '/api/auth/two-factor/verify-totp', {
        headers: { origin: base },
        data: { code: generateSync({ secret }) },
      })
    ).status(),
  ).toBe(200);
}
for (const language of ['fr', 'en'])
  test(`${language}: scoped participant administration, MFA and selected-column exports`, async ({
    page,
    browser,
    request,
  }, testInfo) => {
    test.skip(!process.env.TEST_DATABASE_URL, 'Requires isolated backend');
    test.setTimeout(90000);
    const fr = language === 'fr',
      data = await fixture();
    const participantContext = await browser.newContext({ viewport: page.viewportSize()! }),
      participantPage = await participantContext.newPage(),
      staffContext = await browser.newContext({ viewport: page.viewportSize()! }),
      staffPage = await staffContext.newPage();
    try {
      const rootUser = await player(request, page, language);
      await enableStaffMfa(page);
      const participant = await player(participantContext.request, participantPage, language);
      await register(participantPage, language, data.editionId);
      const draft = await participantPage.request.post(base + '/api/participation/entry-create', {
        headers: { origin: base },
        data: { tournamentId: data.soloId },
      });
      expect(draft.status()).toBe(200);
      const entryId = (await draft.json()).id;
      expect(
        (
          await participantPage.request.post(base + '/api/participation/entry-confirm', {
            headers: { origin: base },
            data: { id: entryId, answers: {}, acceptRegulation: true, eligibilityConfirmed: true },
          })
        ).status(),
      ).toBe(200);
      expect(
        (
          await participantPage.request.post(base + '/api/participation/entry-submit', {
            headers: { origin: base },
            data: { id: entryId },
          })
        ).status(),
      ).toBe(200);
      const staff = await player(staffContext.request, staffPage, language);
      await enableStaffMfa(staffPage);
      const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
      try {
        await pool.query(
          "insert into role_assignment(user_id,role_id,scope) values($1,'27000000-0000-4000-8000-000000000022','platform')",
          [rootUser.userId],
        );
        const roleId = randomUUID();
        await pool.query(
          "insert into role_definition(id,name,scope,administrative,tournament_id) values($1,$2,'tournament',true,$3)",
          [roleId, 'Fixture Tournament Role ' + roleId, data.soloId],
        );
        for (const permission of [
          'admin.read',
          'tournament.read',
          'tournament.manage',
          'content.manage',
          'entry.manage',
          'entry.export',
          'participant.communicate',
        ])
          await pool.query('insert into role_permission(role_id,permission_id) values($1,$2)', [
            roleId,
            permission,
          ]);
        await pool.query(
          "insert into role_assignment(user_id,role_id,scope,edition_id,tournament_id) values($1,$2,'tournament',$3,$4)",
          [staff.userId, roleId, data.editionId, data.soloId],
        );
      } finally {
        await pool.end();
      }
      await page.goto(`/${language}/admin/participants/events/?editionId=${data.editionId}`);
      await page
        .getByRole('searchbox', { name: fr ? 'Rechercher' : 'Search', exact: true })
        .fill(participant.email);
      await page.getByRole('button', { name: fr ? 'Filtrer' : 'Filter', exact: true }).click();
      await page
        .getByRole('button', {
          name: fr ? 'Consulter le participant' : 'View participant',
          exact: true,
        })
        .click();
      await expect(page.locator('[data-participant-admin-detail]')).toContainText(
        participant.email,
      );
      await page
        .getByText(
          fr ? 'Exporter les colonnes nécessaires (CSV)' : 'Export necessary columns (CSV)',
          { exact: true },
        )
        .click();
      const download = page.waitForEvent('download');
      await page
        .getByRole('button', { name: fr ? 'Télécharger le CSV' : 'Download CSV', exact: true })
        .click();
      const path = testInfo.outputPath('selected-columns.csv');
      await (await download).saveAs(path);
      const { readFile } = await import('node:fs/promises');
      const csv = await readFile(path, 'utf8');
      expect(csv).toContain(participant.nickname);
      expect(csv).not.toContain(participant.email);
      const decision = page.locator('[data-participant-admin-detail] form');
      await decision.locator('select').selectOption('cancel');
      await decision.locator('textarea').fill('Fictional browser cancellation');
      await decision
        .getByRole('button', {
          name: fr ? 'Appliquer cette décision' : 'Apply decision',
          exact: true,
        })
        .click();
      await expect(page.locator('[data-participant-admin-detail]')).toContainText(
        fr ? 'Annulée' : 'Cancelled',
      );
      await staffPage.goto(`/${language}/admin/participants/entries/?editionId=${data.editionId}`);
      await staffPage
        .getByRole('button', { name: fr ? 'Consulter l’inscription' : 'View entry', exact: true })
        .click();
      await expect(staffPage.locator('[data-participant-admin-detail]')).toContainText(
        participant.email,
      );
      const state = await (
          await participantPage.request.get(base + '/api/participation/state')
        ).json(),
        registrationId = state.registrations.find((r: any) => r.editionId === data.editionId).id;
      expect(
        (
          await staffPage.request.get(base + '/api/participation/admin-event?id=' + registrationId)
        ).status(),
      ).toBe(403);
      const foreign = await fixture();
      await register(participantPage, language, foreign.editionId);
      const foreignEntry = await (
        await participantPage.request.post(base + '/api/participation/entry-create', {
          headers: { origin: base },
          data: { tournamentId: foreign.soloId },
        })
      ).json();
      expect(
        (
          await staffPage.request.get(base + '/api/participation/admin-entry?id=' + foreignEntry.id)
        ).status(),
      ).toBe(403);
      expect(
        (
          await new AxeBuilder({ page: staffPage })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
      expect(
        await staffPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true);
      await staffPage.screenshot({
        path: testInfo.outputPath('participant-administration.png'),
        fullPage: true,
      });
    } finally {
      await participantContext.close();
      await staffContext.close();
    }
  });
