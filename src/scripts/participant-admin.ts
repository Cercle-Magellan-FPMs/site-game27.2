import { messages, genericError } from './account';
import { participationLabel, participationError } from '../lib/participation-i18n';
import type { Language } from '../lib/i18n';
const lang: Language = document.documentElement.lang === 'en' ? 'en' : 'fr',
  text = (fr: string, en: string) => (lang === 'fr' ? fr : en);
const root = document.querySelector<HTMLElement>('[data-participant-admin]');
const feedback = root?.querySelector<HTMLElement>('[data-participant-admin-feedback]'),
  list = root?.querySelector<HTMLElement>('[data-participant-admin-list]'),
  detail = root?.querySelector<HTMLElement>('[data-participant-admin-detail]');
const editionId = root?.dataset.editionId || '',
  kind = root?.dataset.section || 'events';
let context: any,
  page = 1,
  tournamentId = '',
  search = '',
  filterState = '';
function fail(e: unknown) {
  if (feedback) feedback.textContent = e instanceof Error ? e.message : genericError();
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, value?: string) {
  const e = document.createElement(tag);
  if (value !== undefined) e.textContent = value;
  return e;
}
function input(value = '', type = 'text') {
  const e = el('input');
  e.value = value;
  e.type = type;
  return e;
}
function label(title: string, control: HTMLElement) {
  const l = el('label');
  l.append(el('span', title), control);
  return l;
}
function select(options: { value: string; label: string }[], value?: string) {
  const s = el('select');
  for (const o of options) {
    const e = el('option', o.label);
    e.value = o.value;
    s.append(e);
  }
  s.value = value ?? options[0]?.value ?? '';
  return s;
}
function button(title: string, action: () => unknown) {
  const b = el('button', title);
  b.type = 'button';
  b.className = 'button small outline';
  b.addEventListener('click', () => {
    b.disabled = true;
    Promise.resolve()
      .then(action)
      .catch(fail)
      .finally(() => (b.disabled = false));
  });
  return b;
}
async function api(action: string, data?: unknown, query: Record<string, string> = {}) {
  const r = await fetch('/api/participation/' + action + '?' + new URLSearchParams(query), {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await r.json();
  if (!r.ok)
    throw Error(participationError(lang, result.code) || messages[result.code] || genericError());
  return result;
}
const status = (s: string) => participationLabel(lang, s),
  copy = (p: any) => p?.[lang] || p?.fr || '';
const date = (s: string | null) =>
  s
    ? new Intl.DateTimeFormat(lang, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Europe/Brussels',
      }).format(new Date(s))
    : text('Non renseigné', 'Not provided');
function table(headers: string[]) {
  const wrap = el('div');
  wrap.className = 'table-wrap';
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', text('Participants', 'Participants'));
  const t = el('table'),
    head = el('thead'),
    tr = el('tr');
  for (const h of headers) tr.append(el('th', h));
  head.append(tr);
  const body = el('tbody');
  t.append(head, body);
  wrap.append(t);
  return { wrap, body };
}
async function load() {
  if (!list) return;
  const result = await api('admin-query', {
    editionId,
    kind,
    ...(tournamentId ? { tournamentId } : {}),
    page,
    q: search,
    ...(filterState ? { state: filterState } : {}),
  });
  list.replaceChildren();
  detail?.replaceChildren();
  list.append(el('p', result.total + ' ' + text('résultat(s)', 'result(s)')));
  const stats = el('div');
  stats.className = 'button-row';
  for (const row of result.stats || [])
    stats.append(el('p', status(row.state) + ' : ' + row.count));
  list.append(stats);
  if (!result.deliveryEnabled)
    list.append(
      el(
        'p',
        text(
          'Envoi des notifications événementielles suspendu par l’exploitant. Gmail pour les comptes reste indépendant.',
          'Event notification sending is paused by the operator. Gmail for accounts is independent.',
        ),
      ),
    );
  const failures = (result.emailQueue || [])
    .filter((q: any) => q.state === 'dead')
    .reduce((n: number, q: any) => n + q.count, 0);
  if (failures)
    list.append(
      el(
        'p',
        failures +
          ' ' +
          text(
            'notification(s) nécessitent une reprise opérateur.',
            'notification(s) require operator recovery.',
          ),
      ),
    );

  if (!result.rows.length) {
    list.append(
      el('p', text('Aucun participant pour ces filtres.', 'No participants match these filters.')),
    );
    return;
  }
  const t = table([
    text('Participant ou équipe', 'Participant or team'),
    text('Statut', 'Status'),
    text('Actions', 'Actions'),
  ]);
  for (const row of result.rows) {
    const tr = el('tr'),
      name =
        kind === 'events'
          ? row.person.firstName + ' ' + row.person.lastName
          : kind === 'teams'
            ? row.name
            : String(row.snapshot.name) +
              (row.snapshot.teamName ? ' · ' + row.snapshot.teamName : '');
    tr.append(
      el('td', name),
      el('td', status(kind === 'events' ? row.registration.state : row.state)),
    );
    const actions = el('td');
    if (kind === 'events')
      actions.append(
        button(text('Consulter le participant', 'View participant'), async () =>
          eventDetail(row.registration.id),
        ),
      );
    else if (kind === 'entries')
      actions.append(
        button(text('Consulter l’inscription', 'View entry'), async () => entryDetail(row.id)),
      );
    else {
      actions.append(
        button(text('Consulter l’équipe', 'View team'), async () => teamDetail(row.id)),
      );
      actions.append(el('span', text('Capitaine : ', 'Captain: ') + row.captainUserId));
      if (row.logo) {
        const img = el('img');
        img.src = row.logo;
        img.alt = row.name;
        img.width = 80;
        img.height = 80;
        actions.append(img);
      }
    }
    tr.append(actions);
    t.body.append(tr);
  }
  list.append(t.wrap);
  const controls = el('div');
  controls.className = 'button-row';
  controls.append(
    button(text('Précédent', 'Previous'), async () => {
      if (page > 1) {
        page--;
        await load();
      }
    }),
    el('span', page + ' / ' + Math.max(1, Math.ceil(result.total / 25))),
    button(text('Suivant', 'Next'), async () => {
      if (page * 25 < result.total) {
        page++;
        await load();
      }
    }),
  );
  list.append(controls);
}
function personInfo(person: any, parent: HTMLElement) {
  for (const [key, fr, en] of [
    ['firstName', 'Prénom', 'First name'],
    ['lastName', 'Nom', 'Last name'],
    ['nickname', 'Pseudo', 'Nickname'],
    ['discord', 'Discord', 'Discord'],
    ['email', 'Email', 'Email'],
    ['phone', 'Téléphone', 'Phone'],
  ])
    if (person?.[key]) parent.append(el('p', text(fr, en) + ' : ' + person[key]));
  if (person?.disabledAt) parent.append(el('p', text('Compte désactivé', 'Account disabled')));
}
function decisionForm(
  target: HTMLElement,
  endpoint: string,
  id: string,
  actions: { value: string; label: string }[],
  after: () => Promise<unknown>,
) {
  const f = el('form');
  f.className = 'admin-form participation-form';
  const reason = el('textarea');
  reason.required = true;
  reason.minLength = 10;
  reason.maxLength = 500;
  const action = select(actions);
  const b = el('button', text('Appliquer cette décision', 'Apply decision'));
  b.className = 'button';
  f.append(
    label(text('Décision', 'Decision'), action),
    label(
      text(
        'Motif obligatoire, sans donnée personnelle inutile',
        'Required reason, without unnecessary personal data',
      ),
      reason,
    ),
    b,
  );
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    b.disabled = true;
    void api(endpoint, { id, action: action.value, reason: reason.value })
      .then(after)
      .catch(fail)
      .finally(() => (b.disabled = false));
  });
  target.append(f);
}
async function eventDetail(id: string) {
  if (!detail) return;
  const data = await api('admin-event', undefined, { id });
  detail.replaceChildren();
  const c = el('article');
  c.className = 'info-card participation-card';
  c.append(
    el('h2', text('Inscription individuelle au GAME', 'Individual GAME registration')),
    el('p', status(data.registration.state)),
  );
  personInfo(data.person, c);
  c.append(
    el('h3', text('Règlements acceptés personnellement', 'Personally accepted regulations')),
  );
  for (const a of data.acceptances)
    c.append(el('p', date(a.acceptedAt) + ' · ' + a.language.toUpperCase()));
  if (!data.acceptances.length)
    c.append(
      el(
        'p',
        text(
          'Aucune acceptation enregistrée. L’administration ne peut pas en fabriquer.',
          'No acceptance recorded. Administrators cannot create one.',
        ),
      ),
    );
  c.append(el('h3', text('Équipes et tournois', 'Teams and tournaments')));
  for (const t of [...data.teams, ...data.entries])
    c.append(el('p', t.name + (t.state ? ' · ' + status(t.state) : '')));
  decisionForm(
    c,
    'admin-event',
    id,
    [
      { value: 'accept', label: text('Valider', 'Approve') },
      { value: 'reject', label: text('Refuser', 'Decline') },
      { value: 'cancel', label: text('Annuler', 'Cancel') },
    ],
    async () => {
      await load();
      await eventDetail(id);
    },
  );
  detail.append(c);
}
async function entryDetail(id: string) {
  if (!detail) return;
  const data = await api('admin-entry', undefined, { id }),
    entry = data.entry;
  detail.replaceChildren();
  const c = el('article');
  c.className = 'info-card participation-card';
  c.append(el('h2', String(entry.snapshot.name || '')), el('p', status(entry.state)));
  const roster = table([
    text('Joueur', 'Player'),
    text('Composition', 'Roster'),
    text('Coordonnées autorisées', 'Authorized contact details'),
  ]);
  for (const p of data.players) {
    const tr = el('tr');
    tr.append(
      el('td', p.person.nickname || text('Joueur ', 'Player ') + p.person.id.slice(0, 6)),
      el(
        'td',
        status(p.player.position) +
          ' · ' +
          (p.player.confirmedAt
            ? text('Confirmé', 'Confirmed')
            : text('Confirmation requise', 'Confirmation required')),
      ),
    );
    const info = el('td');
    personInfo(p.person, info);
    if (!p.player.initialConfirmationAt)
      info.append(
        el(
          'p',
          text(
            'Coordonnées masquées : participation jamais confirmée.',
            'Contact details hidden: participation has never been confirmed.',
          ),
        ),
      );
    tr.append(info);
    roster.body.append(tr);
  }
  c.append(roster.wrap);
  c.append(el('h3', text('Réponses et versions de formulaires', 'Form responses and versions')));
  for (const response of data.responses) {
    const version = data.versions.find((v: any) => v.id === response.formVersionId),
      box = el('details');
    box.append(
      el(
        'summary',
        (response.scope === 'collective'
          ? text('Collectif', 'Collective')
          : text('Individuel', 'Individual')) +
          ' · v' +
          (version?.version || '') +
          ' · ' +
          date(response.createdAt),
      ),
    );
    for (const [key, value] of Object.entries(response.answers)) {
      const field = version?.definition.fields.find((f: any) => f.id === key);
      const show = (v: unknown) =>
        typeof v === 'boolean'
          ? text(v ? 'Oui' : 'Non', v ? 'Yes' : 'No')
          : field?.options?.find((o: any) => o.id === v)
            ? copy(field.options.find((o: any) => o.id === v).label)
            : String(v);
      box.append(
        el(
          'p',
          (field ? copy(field.label) : text('Champ', 'Field')) +
            ' : ' +
            (Array.isArray(value) ? value.map(show).join(', ') : show(value)),
        ),
      );
    }
    c.append(box);
  }
  c.append(el('h3', text('Acceptations et historique', 'Acceptances and history')));
  for (const acceptance of data.acceptances)
    c.append(
      el(
        'p',
        text('Règlement accepté le ', 'Regulations accepted on ') + date(acceptance.acceptedAt),
      ),
    );
  for (const h of data.history.slice(0, 20)) {
    const line = el('p', date(h.createdAt) + ' · ' + status(h.action));
    if (h.reason) line.append(el('span', ' · ' + h.reason));
    c.append(line);
  }
  decisionForm(
    c,
    'admin-entry',
    id,
    [
      { value: 'accept', label: text('Valider', 'Approve') },
      {
        value: 'promote',
        label: text('Promouvoir depuis la liste d’attente', 'Promote from waiting list'),
      },
      { value: 'reject', label: text('Refuser', 'Decline') },
      { value: 'cancel', label: text('Annuler', 'Cancel') },
      { value: 'disqualify', label: text('Disqualifier', 'Disqualify') },
    ],
    async () => {
      await load();
      await entryDetail(id);
    },
  );
  if (data.versions.length) {
    const f = el('form');
    f.className = 'admin-form participation-form';
    const version = select(
        data.versions.map((v: any) => ({
          value: v.id,
          label: text('Version ', 'Version ') + v.version,
        })),
      ),
      reason = el('textarea');
    reason.required = true;
    reason.minLength = 10;
    reason.maxLength = 500;
    const b = el(
      'button',
      text('Demander une mise à jour des réponses', 'Request updated answers'),
    );
    b.className = 'button';
    f.append(
      el('h3', text('Nouvelle version de formulaire', 'New form version')),
      label(text('Version publiée', 'Published version'), version),
      label(text('Motif obligatoire', 'Required reason'), reason),
      el(
        'p',
        text(
          'Une inscription acceptée repasse en attente et libère sa place. Chaque joueur devra répondre personnellement.',
          'An accepted entry returns to pending and releases its place. Every player must answer personally.',
        ),
      ),
      b,
    );
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      b.disabled = true;
      void api('admin-form-update', { id, versionId: version.value, reason: reason.value })
        .then(async () => {
          await load();
          await entryDetail(id);
        })
        .catch(fail)
        .finally(() => (b.disabled = false));
    });
    c.append(f);
  }
  if (entry.teamId && data.teamMembers?.length) {
    const f = el('form');
    f.className = 'admin-form participation-form';
    const selections: Record<string, HTMLSelectElement> = {};
    f.append(el('h3', text('Changement exceptionnel de composition', 'Exceptional roster change')));
    for (const m of data.teamMembers) {
      const old = data.players.find(
          (p: any) => p.player.userId === m.userId && !p.player.withdrawnAt,
        ),
        choice = select(
          [
            { value: '', label: text('Non sélectionné', 'Not selected') },
            { value: 'starter', label: status('starter') },
            { value: 'substitute', label: status('substitute') },
          ],
          old?.player.position || '',
        );
      selections[m.userId] = choice;
      f.append(label(m.nickname || text('Joueur ', 'Player ') + m.userId.slice(0, 6), choice));
    }
    const reason = el('textarea');
    reason.required = true;
    reason.minLength = 10;
    reason.maxLength = 500;
    const ack = input('', 'checkbox');
    ack.required = true;
    const b = el('button', text('Enregistrer l’exception motivée', 'Save justified exception'));
    b.className = 'button';
    f.append(
      label(text('Motif obligatoire', 'Required reason'), reason),
      label(
        text(
          'Je comprends que cette opération peut libérer une place et exige la confirmation personnelle des joueurs concernés.',
          'I understand this may release a place and requires personal confirmation by affected players.',
        ),
        ack,
      ),
      b,
    );
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      b.disabled = true;
      void api('admin-roster', {
        id,
        players: Object.entries(selections)
          .filter(([, v]) => v.value)
          .map(([userId, v]) => ({ userId, position: v.value })),
        reason: reason.value,
        acknowledgePlaceRelease: ack.checked,
      })
        .then(async () => {
          await load();
          await entryDetail(id);
        })
        .catch(fail)
        .finally(() => (b.disabled = false));
    });
    c.append(f);
  }
  c.append(
    button(text('Relancer les actions manquantes', 'Remind pending actions'), async () => {
      await api('admin-remind', { id });
      if (feedback) feedback.textContent = text('Rappels enregistrés.', 'Reminders recorded.');
    }),
  );
  detail.append(c);
}
async function teamDetail(id: string) {
  if (!detail) return;
  const data = await api('admin-team', undefined, { id }),
    team = data.team;
  detail.replaceChildren();
  const c = el('article');
  c.className = 'info-card participation-card';
  c.append(el('h2', team.name), el('p', status(team.state)));
  for (const m of data.members) {
    const row = el('div');
    row.className = 'info-card';
    row.append(el('h3', m.person.nickname || text('Joueur ', 'Player ') + m.person.id.slice(0, 6)));
    personInfo(m.person, row);
    if (m.membership.leftAt) row.append(el('p', text('Ancien membre', 'Former member')));
    if (m.person.id === team.captainUserId) row.append(el('p', text('Capitaine', 'Captain')));
    if (!m.registrationId)
      row.append(
        el(
          'p',
          text(
            'Ce membre n’est pas inscrit au GAME : coordonnées masquées.',
            'This member is not registered for GAME: contact details hidden.',
          ),
        ),
      );
    c.append(row);
  }
  for (const entry of data.entries)
    c.append(
      button(String(entry.snapshot.name) + ' · ' + status(entry.state), async () =>
        entryDetail(entry.id),
      ),
    );
  if (team.state === 'active') {
    const f = el('form');
    f.className = 'admin-form participation-form';
    const action = select([
        { value: 'rename', label: text('Modérer le nom', 'Moderate team name') },
        { value: 'transfer', label: text('Transférer le capitaine', 'Transfer captaincy') },
        {
          value: 'dissolve',
          label: text('Dissoudre et annuler les inscriptions', 'Dissolve and cancel entries'),
        },
      ]),
      name = input(team.name),
      member = select(
        data.members
          .filter((m: any) => !m.membership.leftAt)
          .map((m: any) => ({
            value: m.person.id,
            label: m.person.nickname || text('Joueur ', 'Player ') + m.person.id.slice(0, 6),
          })),
      ),
      reason = el('textarea'),
      ack = input('', 'checkbox');
    reason.required = true;
    reason.minLength = 10;
    reason.maxLength = 500;
    name.maxLength = 40;
    const b = el('button', text('Appliquer la modification motivée', 'Apply justified change'));
    b.className = 'button';
    f.append(
      label(text('Action', 'Action'), action),
      label(text('Nom', 'Name'), name),
      label(text('Membre confirmé', 'Confirmed member'), member),
      label(text('Motif obligatoire', 'Required reason'), reason),
      label(
        text(
          'J’autorise l’annulation des inscriptions liées en cas de dissolution.',
          'I authorize cancellation of linked entries when dissolving.',
        ),
        ack,
      ),
      b,
    );
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      b.disabled = true;
      void api('admin-team', {
        id,
        action: action.value,
        name: name.value,
        userId: member.value,
        reason: reason.value,
        cancelEntries: ack.checked,
      })
        .then(async () => {
          await load();
          await teamDetail(id);
        })
        .catch(fail)
        .finally(() => (b.disabled = false));
    });
    c.append(f);
  }
  detail.append(c);
}
async function exportCsv(columns: string[]) {
  const r = await fetch('/api/participation/admin-export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      editionId,
      ...(tournamentId ? { tournamentId } : {}),
      columns,
      language: lang,
    }),
  });
  if (!r.ok) {
    const e = await r.json();
    throw Error(participationError(lang, e.code) || messages[e.code] || genericError());
  }
  const blob = await r.blob(),
    url = URL.createObjectURL(blob),
    link = el('a');
  link.href = url;
  link.download = 'game-participants.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function start() {
  if (!root) return;
  const r = await fetch('/api/cms/workspace');
  if (!r.ok) throw Error(genericError());
  context = await r.json();
  const toolbar = root.querySelector('[data-participant-admin-toolbar]')!;
  const editionAccess = context.rights.some(
    (p: any) =>
      p.permission === 'registration.manage' &&
      (p.scope === 'platform' || p.editionId === editionId),
  );
  if (kind === 'entries') {
    const options = [
        ...(editionAccess
          ? [{ value: '', label: text('Tous les tournois', 'All tournaments') }]
          : []),
        ...context.tournaments
          .filter((t: any) => t.editionId === editionId)
          .map((t: any) => ({ value: t.id, label: t.name })),
      ],
      choice = select(options);
    tournamentId = choice.value;
    toolbar.append(label(text('Tournoi', 'Tournament'), choice));
    choice.addEventListener('change', () => {
      tournamentId = choice.value;
      page = 1;
      void load().catch(fail);
    });
  }
  const query = input('', 'search'),
    states = select([
      { value: '', label: text('Tous les statuts', 'All statuses') },
      ...(kind === 'teams'
        ? ['active', 'dissolved']
        : kind === 'events'
          ? ['pending', 'accepted', 'rejected', 'cancelled']
          : ['draft', 'pending', 'accepted', 'waitlisted', 'rejected', 'cancelled', 'disqualified']
      ).map((value) => ({ value, label: status(value) })),
    ]);
  query.maxLength = 100;
  toolbar.append(
    label(text('Rechercher', 'Search'), query),
    label(text('Statut', 'Status'), states),
    button(text('Filtrer', 'Filter'), async () => {
      search = query.value;
      filterState = states.value;
      page = 1;
      await load();
    }),
  );
  if (kind !== 'teams') {
    const exportBox = el('details');
    exportBox.append(
      el(
        'summary',
        text('Exporter les colonnes nécessaires (CSV)', 'Export necessary columns (CSV)'),
      ),
    );
    const columns = [
        'firstName',
        'lastName',
        'email',
        'nickname',
        'discord',
        'phone',
        'team',
        'position',
        'state',
        'tournament',
      ],
      names = [
        text('Prénom', 'First name'),
        text('Nom', 'Last name'),
        'Email',
        text('Pseudo', 'Nickname'),
        'Discord',
        text('Téléphone', 'Phone'),
        text('Équipe', 'Team'),
        text('Position', 'Position'),
        text('Statut', 'Status'),
        text('Tournoi', 'Tournament'),
      ],
      choices = columns.map((key, i) => {
        const c = input('', 'checkbox');
        c.checked = ['nickname', 'state'].includes(key);
        exportBox.append(label(names[i], c));
        return { key, c };
      });
    exportBox.append(
      el(
        'p',
        text(
          'L’export est limité à votre périmètre et journalisé.',
          'Exports are limited to your scope and audited.',
        ),
      ),
      button(text('Télécharger le CSV', 'Download CSV'), async () =>
        exportCsv(choices.filter((c) => c.c.checked).map((c) => c.key)),
      ),
    );
    toolbar.append(exportBox);
  }
  if (kind === 'entries') {
    const f = el('form');
    f.className = 'admin-form participation-form';
    const fr = el('textarea'),
      en = el('textarea');
    fr.required = true;
    en.required = true;
    fr.maxLength = en.maxLength = 2000;
    const b = el(
      'button',
      text('Notifier les participants de ce tournoi', 'Notify this tournament’s participants'),
    );
    b.className = 'button';
    f.append(
      el('h3', text('Message aux participants', 'Message to participants')),
      label(text('Message FR', 'Message FR'), fr),
      label(text('Message EN', 'Message EN'), en),
      b,
    );
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!tournamentId) {
        fail(Error(text('Choisissez un tournoi précis.', 'Choose a specific tournament.')));
        return;
      }
      b.disabled = true;
      void api('admin-communicate', { tournamentId, message: { fr: fr.value, en: en.value } })
        .then((r) => {
          if (feedback)
            feedback.textContent =
              r.recipients +
              ' ' +
              text(
                'destinataire(s), notifications enregistrées.',
                'recipient(s), notifications recorded.',
              );
        })
        .catch(fail)
        .finally(() => (b.disabled = false));
    });
    toolbar.append(f);
  }
  await load();
}
if (root) void start().catch(fail);
