import { messages, genericError, text } from './account';
const panel = document.querySelector<HTMLElement>('[data-admin-panel]');
async function request(endpoint: string, data?: unknown) {
  const r = await fetch(endpoint, {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const value = await r.json();
  if (!r.ok) throw new Error(messages[value.code] || genericError());
  return value;
}
function message(error: unknown) {
  const feedback = document.querySelector<HTMLElement>('[data-admin-feedback]');
  if (feedback) feedback.textContent = error instanceof Error ? error.message : genericError();
}
for (const form of document.querySelectorAll<HTMLFormElement>('[data-admin-endpoint]'))
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const payload = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== ''));
    const feedback = form.querySelector<HTMLElement>('[data-feedback]')!;
    try {
      await request(form.dataset.adminEndpoint!, payload);
      location.reload();
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : genericError();
    }
  });
document.addEventListener('click', async (e) => {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!button) return;
  try {
    if (button.dataset.removeAssignment) {
      await request('/api/admin/remove-role', { assignmentId: button.dataset.removeAssignment });
      location.reload();
    }
    if (button.dataset.adminUserAction) {
      if (
        button.dataset.adminUserAction === 'reset-mfa' &&
        !confirm(
          text(
            'Réinitialiser la MFA et révoquer toutes les sessions de ce compte ?',
            'Reset MFA and revoke all sessions for this account?',
          ),
        )
      )
        return;
      await request('/api/admin/user', {
        userId: button.dataset.userId,
        action: button.dataset.adminUserAction,
      });
      location.reload();
    }
    if (button.dataset.effectiveUser) {
      const data = await request(
        '/api/admin/effective?userId=' + encodeURIComponent(button.dataset.effectiveUser),
      );
      document.querySelector('[data-effective]')!.textContent = JSON.stringify(data, null, 2);
    }
  } catch (error) {
    message(error);
  }
});
document
  .querySelector<HTMLFormElement>('[data-admin-search]')
  ?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    try {
      const data = Object.fromEntries(new FormData(form));
      const payload = Object.fromEntries(
        Object.entries({ ...data, editionId: panel?.dataset.editionId }).filter(([, v]) => v),
      );
      const result = await request('/api/admin/query', payload);
      const target = document.querySelector('[data-users]')!;
      target.replaceChildren();
      for (const user of result.users) {
        const row = document.createElement('tr');
        for (const value of [
          user.firstName + ' ' + user.lastName + (user.email ? ' · ' + user.email : ''),
          user.id,
        ]) {
          const cell = document.createElement('td');
          cell.textContent = value;
          row.append(cell);
        }
        const actions = document.createElement('td');
        if (result.global) {
          for (const [action, label] of [
            ['disable', text('Désactiver', 'Disable')],
            ['enable', text('Réactiver', 'Enable')],
            ['revoke-sessions', text('Révoquer les sessions', 'Revoke sessions')],
            ['reset-mfa', text('Réinitialiser MFA', 'Reset MFA')],
          ]) {
            const b = document.createElement('button');
            b.className = 'button small outline';
            b.textContent = label;
            b.dataset.userId = user.id;
            b.dataset.adminUserAction = action;
            actions.append(b);
          }
          const b = document.createElement('button');
          b.className = 'button small outline';
          b.textContent = text('Permissions effectives', 'Effective permissions');
          b.dataset.effectiveUser = user.id;
          actions.append(b);
        }
        row.append(actions);
        target.append(row);
      }
      form.querySelector('[data-feedback]')!.textContent = text(
        result.users.length
          ? 'Recherche terminée (50 comptes maximum par page).'
          : 'Aucun résultat.',
        result.users.length ? 'Search completed (up to 50 accounts per page).' : 'No results.',
      );
    } catch (error) {
      form.querySelector('[data-feedback]')!.textContent =
        error instanceof Error ? error.message : genericError();
    }
  });
