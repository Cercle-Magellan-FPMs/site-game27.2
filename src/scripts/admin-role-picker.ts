import { playerPicker } from './player-picker';
import { text } from './account';
const host = document.querySelector<HTMLElement>('[data-admin-role-picker]');
if (host) {
  const lang = document.documentElement.lang === 'en' ? 'en' : 'fr';
  host.append(
    playerPicker(
      async (player) => {
        const query = new URLSearchParams({ intent: 'assignment' });
        if (host.dataset.editionId) query.set('editionId', host.dataset.editionId);
        location.assign(`/${lang}/admin/users/${encodeURIComponent(player.id)}/?${query}`);
      },
      {
        actionLabel: text('Choisir', 'Select'),
        selectedMessage: text('Ouverture de la fiche d’attribution.', 'Opening assignment record.'),
        confirm: false,
      },
    ),
  );
}
