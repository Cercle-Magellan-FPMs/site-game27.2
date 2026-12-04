import { text, messages, genericError } from './account';
import { guardForm, markSaved, lockFields, setFeedback, allowDiscard } from './form-feedback';
import type { userRecord } from '../server/services/user-record';
const root = document.querySelector<HTMLElement>('[data-user-record]');
if (root) {
  const userId = root.dataset.userId!,
    feedback = root.querySelector<HTMLElement>('[data-record-feedback]')!;
  const profile = root.querySelector<HTMLFormElement>('[data-record-profile]');
  if (profile) guardForm(profile);
  let busy = false;
  async function perform(
    endpoint: string,
    payload: unknown,
    confirmation: string,
    savingProfile = false,
  ) {
    if (busy || (!savingProfile && !allowDiscard(root!)) || !confirm(confirmation)) return;
    busy = true;
    const unlocks = Array.from(root!.querySelectorAll('form')).map((form) => lockFields(form));
    const buttons = Array.from(root!.querySelectorAll<HTMLButtonElement>('button')).map(
      (button) => ({ button, disabled: button.disabled }),
    );
    buttons.forEach(({ button }) => {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    });
    setFeedback(feedback, 'pending', text('Modification en cours…', 'Applying change…'));
    try {
      const response = await fetch('/api/admin/' + endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        result = await response.json();
      if (!response.ok) throw Error(messages[result.code] || genericError());
      if (profile) markSaved(profile);
      setFeedback(feedback, 'success', text('Demande enregistrée.', 'Request recorded.'));
      location.reload();
    } catch (e) {
      setFeedback(feedback, 'error', e instanceof Error ? e.message : genericError());
    } finally {
      busy = false;
      unlocks.forEach((unlock) => unlock());
      buttons.forEach(({ button, disabled }) => {
        button.disabled = disabled;
        button.removeAttribute('aria-busy');
      });
    }
  }
  profile?.addEventListener('submit', (event) => {
    event.preventDefault();
    void perform(
      'user-profile',
      { ...Object.fromEntries(new FormData(profile)), userId },
      text('Enregistrer ces modifications du profil ?', 'Save these profile changes?'),
      true,
    );
  });
  const roleForm = root.querySelector<HTMLFormElement>('[data-record-role]');
  if (roleForm) {
    type Option = Awaited<ReturnType<typeof userRecord>>['roleOptions'][number];
    const options = JSON.parse(roleForm.dataset.roleOptions!) as Option[];
    roleForm.removeAttribute('data-role-options');
    const select = roleForm.querySelector<HTMLSelectElement>('[name=roleId]')!,
      edition = roleForm.querySelector<HTMLSelectElement>('[data-role-edition]')!;
    select.addEventListener('change', () => {
      const role = options.find((r) => r.id === select.value);
      edition.disabled = role?.scope !== 'edition';
      edition.required = role?.scope === 'edition';
      if (role?.scope === 'tournament') edition.value = role.editionId || '';
    });
    select.dispatchEvent(new Event('change'));
    roleForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const role = options.find((r) => r.id === select.value);
      if (!role) return;
      const payload = {
        userId,
        roleId: role.id,
        ...(role.scope === 'platform'
          ? {}
          : role.scope === 'tournament'
            ? { editionId: role.editionId, tournamentId: role.tournamentId }
            : { editionId: edition.value }),
      };
      void perform(
        'assign-role',
        payload,
        text('Confirmer ce rôle : ', 'Confirm this role: ') +
          select.selectedOptions[0].textContent +
          ' ?',
      );
    });
  }
  root
    .querySelectorAll<HTMLButtonElement>('[data-record-remove-role]')
    .forEach((button) =>
      button.addEventListener(
        'click',
        () =>
          void perform(
            'remove-role',
            { assignmentId: button.dataset.recordRemoveRole },
            text(
              'Retirer cette attribution ? Le dernier superadministrateur reste protégé.',
              'Remove this assignment? The last superadministrator remains protected.',
            ),
          ),
      ),
    );
  root
    .querySelectorAll<HTMLButtonElement>('[data-record-action]')
    .forEach((button) =>
      button.addEventListener(
        'click',
        () =>
          void perform(
            'user',
            { userId, action: button.dataset.recordAction },
            text('Confirmer : ', 'Confirm: ') + button.textContent?.trim() + ' ?',
          ),
      ),
    );
  root
    .querySelector('[data-record-reset]')
    ?.addEventListener(
      'click',
      () =>
        void perform(
          'user-password-reset',
          { userId },
          text(
            'Demander un lien à usage unique vers l’email du compte ? La demande ne garantit pas la livraison.',
            'Request a single-use link to the account email? The request does not guarantee delivery.',
          ),
        ),
    );
}
