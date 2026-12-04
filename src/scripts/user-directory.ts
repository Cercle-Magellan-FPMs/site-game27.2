import { text, messages, genericError } from './account';
import { playerLabel } from '../lib/player-identity';
import { lockFields, setFeedback } from './form-feedback';
import type { queryUsers } from '../server/services/user-directory';
const root = document.querySelector<HTMLElement>('[data-user-directory]');
if (root) {
  type State = Awaited<ReturnType<typeof queryUsers>>;
  let state = JSON.parse(root.dataset.seed!) as State,
    busy = false;
  root.removeAttribute('data-seed');
  const lang = document.documentElement.lang === 'en' ? 'en' : 'fr';
  const form = root.querySelector<HTMLFormElement>('[data-user-filter]')!,
    rows = root.querySelector('[data-user-rows]')!,
    feedback = root.querySelector<HTMLElement>('[data-user-feedback]')!;
  const prev = root.querySelector<HTMLButtonElement>('[data-user-prev]')!,
    next = root.querySelector<HTMLButtonElement>('[data-user-next]')!,
    submit = form.querySelector('button')!;
  const results = root.querySelector<HTMLElement>('[data-user-results]')!;
  const date = (value: unknown) =>
    value
      ? new Intl.DateTimeFormat(lang, {
          dateStyle: 'short',
          timeStyle: 'short',
          timeZone: 'Europe/Brussels',
        }).format(new Date(String(value)))
      : text('Inconnue', 'Unknown');
  function render() {
    rows.replaceChildren();
    if (!state.rows.length) {
      const row = document.createElement('tr'),
        cell = document.createElement('td');
      cell.colSpan = state.global ? 5 : 4;
      cell.textContent = text(
        'Aucun compte ne correspond à ces filtres.',
        'No accounts match these filters.',
      );
      row.append(cell);
      rows.append(row);
    }
    for (const user of state.rows) {
      const row = document.createElement('tr'),
        identity = document.createElement('td'),
        image = document.createElement('img'),
        name = document.createElement('p');
      image.src = user.avatar;
      image.alt = '';
      image.width = image.height = 40;
      image.className = 'player-avatar';
      image.onerror = () => {
        image.onerror = null;
        image.src = '/images/avatar-default.svg';
      };
      name.textContent = playerLabel(user, lang);
      identity.append(image, name);
      if (state.global) {
        const contact = document.createElement('p');
        contact.className = 'muted';
        contact.textContent =
          [user.firstName, user.lastName].filter(Boolean).join(' ') + ' · ' + user.email;
        identity.append(contact);
      }
      const status = document.createElement('td');
      status.textContent =
        (user.disabledAt ? text('Désactivé', 'Disabled') : text('Actif', 'Active')) +
        ' · ' +
        (user.emailVerified
          ? text('Email vérifié', 'Email verified')
          : text('Email à vérifier', 'Email unverified'));
      if (state.global)
        status.append(
          document.createTextNode(
            ' · MFA ' +
              (user.twoFactorEnabled
                ? text('configurée', 'configured')
                : text('non configurée', 'not configured')),
          ),
        );
      if (user.deletionRequestedAt)
        status.append(
          document.createTextNode(' · ' + text('Suppression demandée', 'Deletion requested')),
        );
      const created = document.createElement('td');
      created.textContent = date(user.createdAt);
      row.append(identity, status, created);
      if (state.global) {
        const activity = document.createElement('td');
        activity.textContent = date(user.lastActivity);
        row.append(activity);
      }
      const actions = document.createElement('td'),
        link = document.createElement('a');
      link.className = 'text-link';
      link.textContent = text('Ouvrir la fiche', 'Open record');
      link.setAttribute(
        'aria-label',
        text('Ouvrir la fiche de ', 'Open record for ') + playerLabel(user, lang),
      );
      link.href =
        `/${lang}/admin/users/${encodeURIComponent(user.id)}/` +
        (state.editionId ? '?editionId=' + encodeURIComponent(state.editionId) : '');
      actions.append(link);
      row.append(actions);
      rows.append(row);
    }
    root!.querySelector('[data-user-pagination]')!.textContent =
      `${state.total} ${text('comptes', 'accounts')} · ${text('Page', 'Page')} ${state.page} / ${Math.max(1, state.pages)}`;
    prev.disabled = busy || state.page <= 1;
    next.disabled = busy || state.page >= state.pages;
  }
  async function load(page: number) {
    if (busy) return;
    const values = Object.fromEntries(new FormData(form));
    const payload: Record<string, unknown> = {
      ...Object.fromEntries(Object.entries(values).filter(([, v]) => v !== '')),
      page,
      pageSize: Number(values.pageSize),
    };
    if (root!.dataset.editionId) payload.editionId = root!.dataset.editionId;
    for (const name of ['verified', 'mfa'])
      if (name in payload) payload[name] = payload[name] === 'true';
    busy = true;
    const unlock = lockFields(form);
    submit.disabled = prev.disabled = next.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    results.inert = true;
    results.setAttribute('aria-busy', 'true');
    setFeedback(feedback, 'pending', text('Recherche en cours…', 'Searching…'));
    try {
      const response = await fetch('/api/admin/users-query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        data = await response.json();
      if (!response.ok) throw Error(messages[data.code] || genericError());
      state = data;
      render();
      setFeedback(feedback, 'success', text('Résultats actualisés.', 'Results updated.'));
    } catch (e) {
      setFeedback(feedback, 'error', e instanceof Error ? e.message : genericError());
    } finally {
      busy = false;
      unlock();
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
      results.inert = false;
      results.removeAttribute('aria-busy');
      prev.disabled = state.page <= 1;
      next.disabled = state.page >= state.pages;
    }
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void load(1);
  });
  prev.addEventListener('click', () => void load(state.page - 1));
  next.addEventListener('click', () => void load(state.page + 1));
  render();
}
