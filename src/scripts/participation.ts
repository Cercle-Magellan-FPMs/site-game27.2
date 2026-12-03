import { playerLabel } from '../lib/player-identity';
import { playerPicker } from './player-picker';
import { messages, genericError } from './account';
import { participationLabel, participationError } from '../lib/participation-i18n';
import type { Language } from '../lib/i18n';
const lang: Language = document.documentElement.lang === 'en' ? 'en' : 'fr';
const text = (fr: string, en: string) => (lang === 'fr' ? fr : en);
const status = (key: string) => participationLabel(lang, key);
const root = document.querySelector<HTMLElement>('[data-participation]');
const feedback = root?.querySelector<HTMLElement>('[data-participation-feedback]');
const content = root?.querySelector<HTMLElement>('[data-participation-content]');
const detail = root?.querySelector<HTMLElement>('[data-participation-detail]');
let state: any,
  editionId = '',
  notificationPage = 1;
const section = root?.dataset.section || 'overview';
let busy = false;
const disabledControls = new WeakMap<
  HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement,
  boolean
>();
function applyBusy() {
  root?.setAttribute('aria-busy', String(busy));
  for (const control of root?.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement
  >('input,select,textarea,button') || []) {
    if (busy) {
      if (!disabledControls.has(control)) disabledControls.set(control, control.disabled);
      control.disabled = true;
    } else if (disabledControls.has(control)) {
      control.disabled = disabledControls.get(control)!;
      disabledControls.delete(control);
    }
  }
}
function runAction(action: () => unknown) {
  if (busy) return;
  busy = true;
  applyBusy();
  Promise.resolve()
    .then(action)
    .catch(fail)
    .finally(() => {
      busy = false;
      applyBusy();
    });
}
function fail(e: unknown) {
  if (feedback) feedback.textContent = e instanceof Error ? e.message : genericError();
}
async function api(action: string, data?: unknown, query: Record<string, string> = {}) {
  const r = await fetch(
    '/api/participation/' + action + '?' + new URLSearchParams({ lang, ...query }),
    {
      method: data ? 'POST' : 'GET',
      headers: data ? { 'Content-Type': 'application/json' } : undefined,
      body: data ? JSON.stringify(data) : undefined,
    },
  );
  const result = await r.json();
  if (!r.ok)
    throw Error(participationError(lang, result.code) || messages[result.code] || genericError());
  return result;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, value?: string) {
  const e = document.createElement(tag);
  if (value !== undefined) e.textContent = value;
  return e;
}
function avatarRow(person: { avatar?: string }, name: string) {
  const row = el('li', name),
    image = el('img');
  image.src = person.avatar || '/images/avatar-default.svg';
  image.alt = '';
  image.width = image.height = 40;
  image.className = 'player-avatar';
  row.prepend(image);
  return row;
}
function label(title: string, field: HTMLElement) {
  const e = el('label');
  e.append(el('span', title), field);
  return e;
}
function input(value: unknown = '', type = 'text') {
  const e = el('input');
  e.type = type;
  e.value = String(value ?? '');
  if (type === 'checkbox') e.checked = value === true;
  return e;
}
function select(choices: { value: string; label: string }[], value?: string) {
  const e = el('select');
  for (const c of choices) {
    const o = el('option', c.label);
    o.value = c.value;
    e.append(o);
  }
  e.value = value ?? choices[0]?.value ?? '';
  return e;
}
function link(title: string, url: string) {
  const e = el('a', title);
  e.href = url;
  e.className = 'text-link';
  return e;
}
function button(title: string, action: () => unknown) {
  const b = el('button', title);
  b.type = 'button';
  b.className = 'button small outline';
  b.addEventListener('click', () => {
    runAction(action);
  });
  return b;
}
function form(title: string, submit: string, action: (form: HTMLFormElement) => Promise<unknown>) {
  const f = el('form');
  f.className = 'admin-form participation-form';
  f.append(el('h3', title));
  const b = el('button', submit);
  b.className = 'button';
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    runAction(() => action(f));
  });
  return { form: f, submit: b };
}
function card(title: string) {
  const c = el('article');
  c.className = 'info-card participation-card';
  c.append(el('h2', title));
  return c;
}
const copy = (p: any) =>
  lang === 'en' && p?.fr && !p?.en ? p.fr + ' (translation missing)' : p?.[lang] || p?.fr || '';
function date(value: string | null, timezone = 'Europe/Brussels') {
  return value
    ? new Intl.DateTimeFormat(lang, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: timezone,
      }).format(new Date(value))
    : text('À annoncer', 'To be announced');
}
function currentEdition() {
  return state.editions.find((e: any) => e.id === editionId);
}
function setQuery(key: string, id: string) {
  const u = new URL(location.href);
  u.searchParams.delete('teamId');
  u.searchParams.delete('entryId');
  u.searchParams.set(key, id);
  history.replaceState(null, '', u.pathname + u.search);
}
function checklist(values: string[], parent: HTMLElement) {
  const ul = el('ul');
  for (const v of values) ul.append(el('li', v));
  parent.append(ul);
}
function regulations(data: any, parent: HTMLElement) {
  const box = el('details');
  box.append(el('summary', text('Règlements et conditions', 'Regulations and conditions')));
  for (const k of [
    'rules',
    'participationConditions',
    'minorsConditions',
    'visitorConditions',
    'cancellation',
  ])
    if (copy(data[k])) box.append(el('p', copy(data[k])));
  parent.append(box);
}
async function refresh() {
  state = await api('state', undefined, { page: String(notificationPage) });
  const requestedEdition = new URLSearchParams(location.search).get('editionId');
  if (state.editions.some((e: any) => e.id === requestedEdition)) editionId = requestedEdition!;
  const selected = localStorage.getItem('game-participant-edition');
  editionId = state.editions.some((e: any) => e.id === editionId)
    ? editionId
    : state.editions.some((e: any) => e.id === selected)
      ? selected
      : state.editions[0]?.id || '';
  render();
  const p = new URLSearchParams(location.search);
  if (p.get('teamId') && state.teams.some((t: any) => t.id === p.get('teamId')))
    await teamDetail(p.get('teamId')!);
  else if (p.get('teamId')) history.replaceState(null, '', location.pathname);
  if (p.get('entryId')) await entryDetail(p.get('entryId')!);
}
async function mutate(action: string, data: unknown) {
  if (feedback) feedback.textContent = '';
  await api(action, data);
  await refresh();
  if (feedback) feedback.textContent = text('Modification enregistrée.', 'Change saved.');
}
function render() {
  if (!content || !root) return;
  content.replaceChildren();
  detail?.replaceChildren();
  const toolbar = root.querySelector('[data-participation-toolbar]')!;
  toolbar.replaceChildren();
  if (state.editions.length) {
    const choices = select(
      state.editions.map((e: any) => ({ value: e.id, label: e.data.name })),
      editionId,
    );
    choices.addEventListener('change', () => {
      editionId = choices.value;
      localStorage.setItem('game-participant-edition', editionId);
      history.replaceState(null, '', location.pathname);
      render();
    });
    toolbar.append(label(text('Édition', 'Edition'), choices));
  }
  if (!state.eventTechnicalEnabled) {
    const notice = el(
      'p',
      text(
        'Les inscriptions événementielles sont désactivées pendant cette bêta. Votre compte reste utilisable.',
        'Event registration is disabled during this beta. Your account remains available.',
      ),
    );
    notice.className = 'notice';
    content.append(notice);
  }
  if (section === 'overview') overview();
  else if (section === 'registrations') registrations();
  else if (section === 'teams') teams();
  else if (section === 'invitations') invitations();
  else if (section === 'tournaments' || section === 'forms') tournaments();
  else if (section === 'notifications') notifications();
  else schedule();
  applyBusy();
}
function overview() {
  const e = currentEdition(),
    c = card(text('Mes prochaines actions', 'My next steps'));
  const actions = [];
  if (e) {
    if (e.missingProfile.length)
      actions.push(
        text('Compléter mon profil : ', 'Complete my profile: ') +
          e.missingProfile
            .map(
              (k: string) =>
                ({
                  phone: text('téléphone', 'phone'),
                  nickname: text('pseudo', 'nickname'),
                  discord: 'Discord',
                })[k],
            )
            .join(', '),
      );
    if (!e.registration)
      actions.push(
        text(
          'M’inscrire au GAME lorsque les inscriptions seront ouvertes.',
          'Register for GAME when registration opens.',
        ),
      );
    else if (!e.rulesAccepted)
      actions.push(
        text('Accepter le règlement actuel du GAME.', 'Accept the current GAME regulations.'),
      );
    else if (e.registration.state === 'pending')
      actions.push(
        text(
          'Attendre la validation de mon inscription au GAME.',
          'Wait for GAME registration approval.',
        ),
      );
  }
  if (state.invitations.some((i: any) => i.state === 'pending'))
    actions.push(text('Répondre à mes invitations.', 'Respond to my invitations.'));
  if (
    state.entries.some(
      (i: any) =>
        i.own &&
        (!i.own.confirmedAt || !i.own.rulesCurrent) &&
        ['draft', 'pending', 'accepted', 'waitlisted'].includes(i.state),
    )
  )
    actions.push(
      text(
        'Confirmer ma participation et compléter mes formulaires de tournoi.',
        'Confirm my participation and complete tournament forms.',
      ),
    );
  if (!actions.length)
    actions.push(
      text(
        'Aucune action immédiate. Consultez vos statuts et les prochaines échéances.',
        'No immediate action. Check your statuses and upcoming deadlines.',
      ),
    );
  checklist(actions, c);
  c.append(
    link(text('Mes inscriptions', 'My registrations'), `/${lang}/account/play/registrations/`),
    link(text('Mes tournois', 'My tournaments'), `/${lang}/account/play/tournaments/`),
  );
  content!.append(c);
  const player = card(text('Mon identifiant de joueur', 'My player ID'));
  player.append(
    el(
      'p',
      state.profile?.username
        ? '@' + state.profile.username
        : text(
            'Choisissez votre identifiant dans Mon profil.',
            'Choose your username in My profile.',
          ),
    ),
    el(
      'p',
      text(
        'Partagez votre @identifiant avec votre capitaine pour être invité. Vos coordonnées ne sont pas publiques.',
        'Share your @username with your captain to receive an invitation. Your contact details are private.',
      ),
    ),
  );
  content!.append(player);
  const future = card(text('Paiements et billets', 'Payments and tickets'));
  future.append(
    el(
      'p',
      text(
        'Consultez vos paiements et billets ; les activations sont contrôlées par édition.',
        'View your payments and tickets; activation is controlled per edition.',
      ),
    ),
  );
  future.append(
    link(text('Mes paiements et billets', 'My payments and tickets'), `/${lang}/account/finance/`),
  );
  content!.append(future);
}
function registrations() {
  const e = currentEdition();
  if (!e) {
    content!.append(el('p', text('Aucune édition publiée.', 'No published editions.')));
    return;
  }
  const c = card(e.data.name);
  c.append(
    el('p', status(e.availability.state)),
    el('p', text('Ouverture : ', 'Opens: ') + date(e.data.registrationOpen, e.data.timezone)),
    el('p', text('Fermeture : ', 'Closes: ') + date(e.data.registrationClose, e.data.timezone)),
  );
  const price = e.data.priceCents;
  c.append(
    el(
      'p',
      price === null
        ? text('Tarif à annoncer', 'Price to be announced')
        : price === 0
          ? text('Participation gratuite', 'Free entry')
          : new Intl.NumberFormat(lang, { style: 'currency', currency: e.data.currency }).format(
              price / 100,
            ),
    ),
  );
  regulations(e.data, c);
  if (e.missingProfile.length)
    c.append(
      link(text('Compléter mon profil', 'Complete my profile'), `/${lang}/account/profile/`),
    );
  if (e.registration)
    c.append(
      el('p', text('Mon inscription : ', 'My registration: ') + status(e.registration.state)),
    );
  if (
    e.availability.open ||
    (state.eventTechnicalEnabled &&
      e.canManageTeams &&
      e.data.registrationEnabled &&
      e.registration &&
      !e.rulesAccepted &&
      ['pending', 'accepted'].includes(e.registration.state))
  ) {
    const accept = input(false, 'checkbox');
    accept.required = true;
    const f = form(
      text('Inscription individuelle au GAME', 'Individual GAME registration'),
      e.registration
        ? text('Actualiser mon acceptation', 'Update my acceptance')
        : text('M’inscrire au GAME', 'Register for GAME'),
      async () => mutate('event-register', { editionId: e.id, acceptRegulation: accept.checked }),
    );
    f.form.append(
      label(
        text(
          'J’accepte personnellement le règlement et les conditions présentés ci-dessus.',
          'I personally accept the regulations and conditions shown above.',
        ),
        accept,
      ),
      el(
        'p',
        text(
          'Cette acceptation du règlement est distincte de la politique de confidentialité.',
          'Acceptance of regulations is separate from the privacy policy.',
        ),
      ),
      link(text('Confidentialité', 'Privacy'), `/${lang}/confidentialite/`),
      f.submit,
    );
    c.append(f.form);
  }
  if (e.registration && ['pending', 'accepted'].includes(e.registration.state))
    c.append(
      button(text('Annuler mon inscription au GAME', 'Cancel my GAME registration'), async () => {
        if (
          confirm(
            text(
              'Cette annulation retire aussi votre participation aux tournois de cette édition. Continuer ?',
              'This also withdraws your tournament participation for this edition. Continue?',
            ),
          )
        )
          await mutate('event-cancel', { id: e.registration.id });
      }),
    );
  content!.append(c);
}
function teams() {
  const e = currentEdition(),
    list = state.teams.filter((t: any) => t.editionId === editionId);
  if (!list.length)
    content!.append(
      el(
        'p',
        text('Vous n’avez aucune équipe dans cette édition.', 'You have no teams in this edition.'),
      ),
    );
  for (const t of list) {
    const c = card(t.name);
    c.append(
      el('p', status(t.state)),
      button(text('Voir mon équipe', 'View my team'), async () => {
        setQuery('teamId', t.id);
        await teamDetail(t.id);
      }),
    );
    content!.append(c);
  }
  if (e && e.canManageTeams && state.eventTechnicalEnabled && e.data.registrationEnabled) {
    const name = input();
    name.required = true;
    name.minLength = 2;
    name.maxLength = 40;
    name.name = 'teamName';
    const f = form(
      text('Créer une équipe', 'Create a team'),
      text('Créer mon équipe', 'Create my team'),
      async () => {
        const team = await api('team-create', { editionId, name: name.value });
        setQuery('teamId', team.id);
        await refresh();
      },
    );
    f.form.append(label(text('Nom de l’équipe', 'Team name'), name), f.submit);
    content!.append(f.form);
  }
}
async function teamDetail(id: string) {
  if (!detail) return;
  const t = await api('team', undefined, { id });
  detail.replaceChildren();
  const c = card(t.name),
    cap = t.captainUserId === state.userId;
  if (t.logo) {
    const image = el('img');
    image.src = t.logo;
    image.alt = t.name;
    image.width = 180;
    image.height = 180;
    c.append(image);
  }
  const ul = el('ul');
  for (const m of t.members) {
    const li = el('li');
    const avatar = el('img');
    avatar.src = m.avatar;
    avatar.alt = '';
    avatar.width = avatar.height = 40;
    avatar.className = 'player-avatar';
    li.append(avatar, el('span', playerLabel(m, lang)));
    if (m.userId === t.captainUserId) li.append(el('strong', ' · ' + text('Capitaine', 'Captain')));
    if (cap && m.userId !== state.userId)
      li.append(
        button(text('Exclure', 'Remove'), async () =>
          mutate('team-exclude', { id, userId: m.userId }),
        ),
      );
    ul.append(li);
  }
  c.append(ul);
  if (cap && t.state === 'active') {
    const name = input(t.name);
    name.maxLength = 40;
    name.required = true;
    const rename = form(
      text('Nom de l’équipe', 'Team name'),
      text('Enregistrer le nom', 'Save name'),
      async () => mutate('team-rename', { id, name: name.value }),
    );
    rename.form.append(label(text('Nom', 'Name'), name), rename.submit);
    c.append(rename.form);
    const file = input('', 'file');
    file.accept = 'image/png,image/jpeg,image/webp,image/svg+xml';
    const logo = form(
      text('Logo facultatif', 'Optional logo'),
      text('Téléverser mon logo', 'Upload my logo'),
      async () => {
        if (!file.files?.[0]) return;
        const data = new FormData();
        data.set('file', file.files[0]);
        const r = await fetch('/api/participation/team-logo?id=' + encodeURIComponent(id), {
          method: 'POST',
          body: data,
        });
        if (!r.ok) {
          const error = await r.json();
          throw Error(participationError(lang, error.code) || genericError());
        }
        await refresh();
      },
    );
    logo.form.append(label(text('Image, 10 Mo maximum', 'Image, up to 10 MB'), file), logo.submit);
    c.append(logo.form);
    c.append(
      playerPicker(async (player) => {
        await mutate('team-invite', { id, playerId: player.id });
        if (feedback)
          feedback.textContent = text(
            'Demande enregistrée. Le joueur doit accepter son invitation.',
            'Request recorded. The player must accept the invitation.',
          );
      }),
    );
    const target = input('', 'email');
    target.required = true;
    target.maxLength = 254;
    target.name = 'inviteTarget';
    const invite = form(
      text('Inviter un joueur', 'Invite a player'),
      text('Envoyer l’invitation', 'Send invitation'),
      async () => {
        await mutate('team-invite', { id, email: target.value });
        if (feedback)
          feedback.textContent = text(
            'Demande enregistrée. Une invitation n’ajoute jamais automatiquement un membre.',
            'Request recorded. Invitations never automatically add a member.',
          );
      },
    );
    invite.form.append(label(text('Destinataire', 'Recipient'), target), invite.submit);
    const legacyInvite = el('details');
    legacyInvite.append(
      el('summary', text('Inviter par email connu', 'Invite by known email')),
      invite.form,
    );
    c.append(legacyInvite);
    for (const i of t.invitations) {
      const line = el('p', status(i.state) + ' · ' + date(i.expiresAt));
      if (i.state === 'pending')
        line.append(
          button(text('Révoquer cette invitation', 'Revoke invitation'), async () =>
            mutate('invitation-revoke', { id: i.id }),
          ),
        );
      c.append(line);
    }
    const candidates = t.members.filter((m: any) => m.userId !== state.userId);
    if (candidates.length) {
      const next = select(
        candidates.map((m: any) => ({
          value: m.userId,
          label: playerLabel(m, lang),
        })),
      );
      const transfer = form(
        text('Transférer le rôle de capitaine', 'Transfer captaincy'),
        text('Transférer le rôle', 'Transfer captaincy'),
        async () => mutate('team-transfer', { id, userId: next.value }),
      );
      transfer.form.append(
        label(text('Nouveau capitaine confirmé', 'Confirmed new captain'), next),
        transfer.submit,
      );
      c.append(transfer.form);
    }
    const cancel = input(false, 'checkbox');
    const dissolve = form(
      text('Dissoudre l’équipe', 'Dissolve the team'),
      text('Dissoudre mon équipe', 'Dissolve my team'),
      async () => {
        if (
          confirm(
            text(
              'Dissoudre cette équipe ? Son historique sera conservé.',
              'Dissolve this team? Its history will be preserved.',
            ),
          )
        )
          await mutate('team-dissolve', { id, cancelEntries: cancel.checked });
      },
    );
    dissolve.form.append(
      label(
        text(
          'J’autorise l’annulation des inscriptions de cette équipe.',
          'I authorize cancellation of this team’s entries.',
        ),
        cancel,
      ),
      dissolve.submit,
    );
    c.append(dissolve.form);
  } else if (t.state === 'active')
    c.append(
      button(text('Quitter cette équipe', 'Leave this team'), async () =>
        mutate('team-leave', { id }),
      ),
    );
  c.append(
    el(
      'p',
      text(
        'Une modification de l’équipe générale ne modifie pas silencieusement les compositions déjà inscrites.',
        'Changes to the general team do not silently alter registered tournament rosters.',
      ),
    ),
  );
  detail.append(c);
  applyBusy();
}
function invitations() {
  const list = state.invitations.filter((i: any) => i.editionId === editionId);
  if (!list.length) content!.append(el('p', text('Aucune invitation.', 'No invitations.')));
  for (const i of list) {
    const c = card(i.name);
    c.append(el('p', status(i.state) + ' · ' + date(i.expiresAt)));
    if (i.state === 'pending')
      c.append(
        button(text('Accepter cette invitation', 'Accept invitation'), async () =>
          mutate('invitation-answer', { id: i.id, action: 'accept' }),
        ),
        button(text('Refuser cette invitation', 'Decline invitation'), async () =>
          mutate('invitation-answer', { id: i.id, action: 'decline' }),
        ),
      );
    content!.append(c);
  }
}
function tournaments() {
  const edition = currentEdition();
  if (!edition) return;
  const own = state.entries.filter((e: any) => e.editionId === editionId);
  if (!own.length)
    content!.append(el('p', text('Aucune inscription à un tournoi.', 'No tournament entries.')));
  for (const entry of own) {
    const c = card(entry.name + (entry.teamName ? ' · ' + entry.teamName : ''));
    c.append(
      el('p', status(entry.state)),
      button(
        section === 'forms'
          ? text('Mes réponses et confirmations', 'My answers and confirmations')
          : text('Voir mon inscription', 'View my entry'),
        async () => {
          setQuery('entryId', entry.id);
          await entryDetail(entry.id);
        },
      ),
    );
    content!.append(c);
  }
  if (section === 'forms') return;
  for (const t of edition.tournaments) {
    const c = card(t.name);
    c.append(
      el('p', status(t.availability.state)),
      el('p', text('Clôture : ', 'Closes: ') + date(t.availability.closesAt)),
      el('p', text('Verrouillage : ', 'Roster locks: ') + date(t.rosterDeadline)),
    );
    if (t.availability.remaining !== null && t.availability.remaining !== undefined)
      c.append(
        el('p', text('Places disponibles : ', 'Available places: ') + t.availability.remaining),
      );
    if (t.availability.open) {
      if (t.mode === 'individual')
        c.append(
          button(
            text('Préparer mon inscription individuelle', 'Prepare my individual entry'),
            async () => {
              const entry = await api('entry-create', { tournamentId: t.id });
              setQuery('entryId', entry.id);
              await refresh();
            },
          ),
        );
      else {
        const teams = state.teams.filter(
          (team: any) =>
            team.editionId === editionId &&
            team.state === 'active' &&
            team.captainUserId === state.userId,
        );
        if (teams.length) {
          const choice = select(teams.map((team: any) => ({ value: team.id, label: team.name })));
          const f = form(
            text('Inscrire mon équipe', 'Enter my team'),
            text('Préparer la composition', 'Prepare roster'),
            async () => {
              const entry = await api('entry-create', { tournamentId: t.id, teamId: choice.value });
              setQuery('entryId', entry.id);
              await refresh();
            },
          );
          f.form.append(label(text('Équipe', 'Team'), choice), f.submit);
          c.append(f.form);
        } else
          c.append(
            link(
              text('Créer ou rejoindre une équipe', 'Create or join a team'),
              `/${lang}/account/play/teams/`,
            ),
          );
      }
    }
    content!.append(c);
  }
}
function dynamicFields(fields: any[], answers: any, parent: HTMLElement) {
  const readers = new Map<string, () => unknown>();
  for (const field of fields.sort((a, b) => a.order - b.order)) {
    const value = answers?.[field.id],
      title = copy(field.label) + (field.required ? ' *' : '');
    let control: HTMLElement;
    if (field.type === 'long-text') {
      const area = el('textarea');
      area.value = value || '';
      area.required = field.required;
      area.minLength = field.minLength ?? 0;
      area.maxLength = field.maxLength ?? 3000;
      control = area;
      readers.set(field.id, () => area.value);
    } else if (field.type === 'select') {
      const choice = select(
        [
          { value: '', label: text('Choisir', 'Choose') },
          ...field.options.map((o: any) => ({ value: o.id, label: copy(o.label) })),
        ],
        value || '',
      );
      choice.required = field.required;
      control = choice;
      readers.set(field.id, () => choice.value);
    } else if (field.type === 'multi-select') {
      const group = el('fieldset');
      group.append(el('legend', title));
      const options = field.options.map((o: any) => {
        const check = input(Array.isArray(value) && value.includes(o.id), 'checkbox');
        group.append(label(copy(o.label), check));
        return { id: o.id, check };
      });
      control = group;
      readers.set(field.id, () =>
        options.filter((o: any) => o.check.checked).map((o: any) => o.id),
      );
    } else {
      const entry = input(
        field.type === 'checkbox' ? value === true : (value ?? ''),
        field.type === 'number'
          ? 'number'
          : field.type === 'url'
            ? 'url'
            : field.type === 'checkbox'
              ? 'checkbox'
              : 'text',
      );
      entry.required = field.required;
      if (field.min !== undefined) entry.min = String(field.min);
      if (field.max !== undefined) entry.max = String(field.max);
      if (field.type === 'number') entry.step = 'any';
      if (field.minLength !== undefined) entry.minLength = field.minLength;
      if (field.maxLength !== undefined) entry.maxLength = field.maxLength;
      control = entry;
      readers.set(field.id, () =>
        field.type === 'checkbox'
          ? entry.checked
          : field.type === 'number'
            ? entry.value === ''
              ? undefined
              : Number(entry.value)
            : entry.value,
      );
    }
    control.dataset.fieldId = field.id;
    parent.append(field.type === 'multi-select' ? control : label(title, control));
    if (copy(field.description)) parent.append(el('small', copy(field.description)));
  }
  return () =>
    Object.fromEntries(
      [...readers].map(([key, get]) => [key, get()]).filter(([, v]) => v !== undefined),
    );
}
async function entryDetail(id: string) {
  if (!detail) return;
  const result = await api('entry', undefined, { id }),
    entry = result.entry;
  detail.replaceChildren();
  const c = card(
    String(entry.snapshot.name || '') +
      (entry.snapshot.teamName ? ' · ' + entry.snapshot.teamName : ''),
  );
  c.append(
    el('p', status(entry.state)),
    el(
      'p',
      text('Date limite de composition : ', 'Roster deadline: ') + date(result.rosterDeadline),
    ),
  );
  if (!result.writable)
    c.append(
      el(
        'p',
        text(
          'Les modifications et soumissions sont actuellement fermées. Le retrait reste possible.',
          'Changes and submissions are currently closed. You can still withdraw.',
        ),
      ),
    );
  else if (result.rosterLocked)
    c.append(
      el(
        'p',
        text(
          'Composition verrouillée. Les changements exceptionnels nécessitent un responsable ; une nouvelle acceptation du règlement conserve vos réponses.',
          'Roster locked. Exceptional changes require an organizer; accepting updated regulations keeps your answers.',
        ),
      ),
    );
  const selected = result.players.filter((p: any) => !p.withdrawnAt),
    ul = el('ul');
  for (const p of selected)
    ul.append(
      avatarRow(
        p,
        playerLabel(p, lang) +
          ' · ' +
          status(p.position) +
          ' · ' +
          (!p.needsConfirmation
            ? text('Participation confirmée', 'Participation confirmed')
            : text('Confirmation manquante', 'Confirmation missing')) +
          (result.owner
            ? ' · ' +
              (result.financialIndicators[p.userId]
                ? text('En règle financièrement', 'Financially eligible')
                : text('Situation financière à vérifier', 'Financial status needs review'))
            : ''),
      ),
    );
  c.append(ul);
  if (result.writable && !result.rosterLocked && result.owner && entry.teamId) {
    const team = await api('team', undefined, { id: entry.teamId });
    const choices: Record<string, HTMLSelectElement> = {};
    const release = input(false, 'checkbox');
    const f = form(
      text('Composition pour ce tournoi', 'Roster for this tournament'),
      text('Enregistrer la composition', 'Save roster'),
      async () =>
        mutate('entry-roster', {
          id,
          players: Object.entries(choices)
            .filter(([, c]) => !!c.value)
            .map(([userId, c]) => ({ userId, position: c.value })),
          acknowledgePlaceRelease: release.checked,
        }),
    );
    for (const p of team.members) {
      const existing = selected.find((x: any) => x.userId === p.userId),
        choice = select(
          [
            { value: '', label: text('Non sélectionné', 'Not selected') },
            { value: 'starter', label: status('starter') },
            { value: 'substitute', label: status('substitute') },
          ],
          existing?.position || '',
        );
      choices[p.userId] = choice;
      f.form.append(label(playerLabel(p, lang), choice));
    }
    if (entry.state === 'accepted')
      f.form.append(
        label(
          text(
            'Je comprends que ce changement remet l’inscription en préparation et peut libérer sa place.',
            'I understand this change returns the entry to preparation and may release its place.',
          ),
          release,
        ),
      );
    f.form.append(f.submit);
    c.append(f.form);
  }
  const fields = result.form?.definition.fields || [];
  if (
    result.writable &&
    !result.rosterLocked &&
    result.owner &&
    fields.some((f: any) => f.scope === 'collective')
  ) {
    let get: () => unknown;
    const f = form(
      text('Formulaire collectif', 'Collective form'),
      text('Enregistrer les réponses collectives', 'Save collective answers'),
      async () => mutate('entry-collective', { id, answers: get() }),
    );
    get = dynamicFields(
      fields.filter((f: any) => f.scope === 'collective'),
      result.collectiveAnswers,
      f.form,
    );
    f.form.append(f.submit);
    c.append(f.form);
  }
  if (
    result.writable &&
    (!result.rosterLocked || !result.ownPlayer?.confirmedAt || !result.ownRulesCurrent) &&
    result.ownPlayer &&
    !result.ownPlayer.withdrawnAt &&
    ['draft', 'pending', 'accepted', 'waitlisted'].includes(entry.state)
  ) {
    const accept = input(false, 'checkbox'),
      eligible = input(false, 'checkbox');
    accept.required = true;
    eligible.required = true;
    let get: () => unknown;
    const f = form(
      text('Ma participation et mes réponses privées', 'My participation and private answers'),
      text('Confirmer personnellement ma participation', 'Personally confirm participation'),
      async () =>
        mutate('entry-confirm', {
          id,
          answers: get(),
          acceptRegulation: accept.checked,
          eligibilityConfirmed: eligible.checked,
        }),
    );
    f.form.append(
      el(
        'p',
        copy(result.regulations) ||
          text(
            'Règlement à consulter auprès du responsable.',
            'Contact the organizer for the regulations.',
          ),
      ),
    );
    if (copy(result.eligibility)) f.form.append(el('p', copy(result.eligibility)));
    get = dynamicFields(
      fields.filter((f: any) => f.scope === 'individual'),
      result.ownAnswers,
      f.form,
    );
    f.form.append(
      label(
        text(
          'J’accepte personnellement le règlement de ce tournoi.',
          'I personally accept this tournament’s regulations.',
        ),
        accept,
      ),
      label(
        text(
          'Je confirme remplir les conditions d’éligibilité.',
          'I confirm that I satisfy the eligibility conditions.',
        ),
        eligible,
      ),
      f.submit,
    );
    c.append(f.form);
  }
  if (
    result.ownPlayer?.confirmedAt &&
    !result.ownPlayer.withdrawnAt &&
    ['draft', 'pending', 'accepted', 'waitlisted'].includes(entry.state)
  )
    c.append(
      button(text('Retirer ma participation', 'Withdraw my participation'), async () => {
        if (
          confirm(
            text(
              'Votre retrait peut libérer la place de cette inscription. Continuer ?',
              'Withdrawing may release this entry’s place. Continue?',
            ),
          )
        )
          await mutate('entry-withdraw', { id });
      }),
    );
  if (
    result.writable &&
    result.owner &&
    ['draft', 'pending', 'accepted', 'waitlisted'].includes(entry.state)
  )
    c.append(
      button(text('Soumettre mon inscription au tournoi', 'Submit my tournament entry'), async () =>
        mutate('entry-submit', { id }),
      ),
    );
  if (result.owner && ['draft', 'pending', 'accepted', 'waitlisted'].includes(entry.state))
    c.append(
      button(text('Annuler cette inscription', 'Cancel this entry'), async () => {
        if (confirm(text('Annuler cette inscription ?', 'Cancel this entry?')))
          await mutate('entry-cancel', { id });
      }),
    );
  if (result.owner && ['draft', 'pending', 'waitlisted'].includes(entry.state))
    c.append(
      button(
        text('Relancer les confirmations manquantes', 'Remind players with pending confirmations'),
        async () => {
          await api('entry-remind', { id });
          if (feedback)
            feedback.textContent = text(
              'Rappels enregistrés, sans doublon pour la journée.',
              'Reminders recorded, deduplicated for today.',
            );
        },
      ),
    );
  c.append(
    el(
      'p',
      text(
        'Le capitaine ne peut ni confirmer un autre joueur ni lire ses réponses individuelles privées.',
        'The captain cannot confirm another player or read their private individual answers.',
      ),
    ),
  );
  detail.append(c);
  applyBusy();
}
function notifications() {
  if (!state.notifications.length)
    content!.append(el('p', text('Aucune notification.', 'No notifications.')));
  for (const n of state.notifications) {
    const c = card(n.subject);
    c.append(el('p', n.text), el('small', date(n.createdAt)));
    if (n.href) c.append(link(text('Voir les détails', 'View details'), n.href));
    if (!n.readAt)
      c.append(
        button(text('Marquer comme lue', 'Mark as read'), async () =>
          mutate('notification-read', { id: n.id }),
        ),
      );
    content!.append(c);
  }
  const pager = el('div');
  pager.className = 'button-row';
  pager.append(
    button(text('Précédent', 'Previous'), async () => {
      if (notificationPage > 1) {
        notificationPage--;
        await refresh();
      }
    }),
    el('span', notificationPage + ' / ' + Math.max(1, Math.ceil(state.notificationTotal / 30))),
    button(text('Suivant', 'Next'), async () => {
      if (notificationPage * 30 < state.notificationTotal) {
        notificationPage++;
        await refresh();
      }
    }),
  );
  content!.append(pager);
}
function schedule() {
  if (!state.schedule.length)
    content!.append(
      el(
        'p',
        text(
          'Aucun horaire pertinent publié pour le moment.',
          'No relevant schedule has been published yet.',
        ),
      ),
    );
  for (const slot of state.schedule) {
    const c = card(copy(slot.title));
    c.append(
      el('p', slot.editionName),
      el('p', date(slot.start, slot.timezone) + ' → ' + date(slot.end, slot.timezone)),
      el('p', slot.room || ''),
      el('p', copy(slot.description)),
    );
    content!.append(c);
  }
}
if (root) void refresh().catch(fail);
