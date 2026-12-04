import { playerLabel, type PlayerIdentity } from '../lib/player-identity';
import { text, messages, genericError } from './account';
import { setFeedback } from './form-feedback';
export function playerPicker(
  choose: (player: PlayerIdentity & { id: string }) => Promise<unknown>,
  options: { actionLabel?: string; selectedMessage?: string; confirm?: boolean } = {},
) {
  const form = document.createElement('form');
  form.className = 'player-picker';
  form.dataset.playerPicker = '';
  const label = document.createElement('label');
  label.textContent = text(
    'Rechercher un joueur par @identifiant ou pseudo',
    'Find a player by @username or nickname',
  );
  const input = document.createElement('input');
  input.name = 'playerQuery';
  input.required = true;
  input.minLength = 3;
  input.maxLength = 40;
  input.autocomplete = 'off';
  label.append(input);
  const help = document.createElement('p');
  help.className = 'muted';
  help.textContent = text(
    'Identifiant exact, ou recherche partielle avec accord du joueur. Aucun email ou nom administratif n’est affiché.',
    'Exact username, or partial search with the player’s permission. No email or legal name is displayed.',
  );
  const search = document.createElement('button');
  search.className = 'button small outline';
  search.textContent = text('Rechercher', 'Search');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const results = document.createElement('ul');
  results.dataset.playerResults = '';
  form.append(label, help, search, status, results);
  let busy = false;
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    const controls = Array.from(
      form.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input,button'),
    );
    controls.forEach((c) => (c.disabled = true));
    search.setAttribute('aria-busy', 'true');
    try {
      await action();
    } catch (e) {
      setFeedback(status, 'error', e instanceof Error ? e.message : genericError());
    } finally {
      busy = false;
      controls.forEach((c) => (c.disabled = false));
      search.removeAttribute('aria-busy');
    }
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void perform(async () => {
      setFeedback(status, 'pending', text('Recherche en cours…', 'Searching…'));
      results.replaceChildren();
      const response = await fetch('/api/players?' + new URLSearchParams({ q: input.value }));
      const data = await response.json();
      if (!response.ok) throw Error(messages[data.code] || genericError());
      for (const player of data.players) {
        const row = document.createElement('li'),
          image = document.createElement('img'),
          name = document.createElement('span'),
          invite = document.createElement('button');
        image.src = player.avatar;
        image.alt = '';
        image.width = image.height = 40;
        name.textContent = playerLabel(
          player,
          document.documentElement.lang === 'en' ? 'en' : 'fr',
        );
        invite.type = 'button';
        invite.className = 'button small outline';
        invite.textContent = options.actionLabel || text('Inviter', 'Invite');
        invite.setAttribute(
          'aria-label',
          (options.actionLabel ? options.actionLabel + ' ' : text('Inviter ', 'Invite ')) +
            name.textContent,
        );
        invite.addEventListener('click', () => {
          void perform(async () => {
            if (
              options.confirm !== false &&
              !confirm(
                text('Inviter ce joueur : ', 'Invite this player: ') + name.textContent + ' ?',
              )
            )
              return;
            await choose(player);
            setFeedback(
              status,
              'success',
              options.selectedMessage ||
                text(
                  'Demande enregistrée. Le joueur doit accepter son invitation.',
                  'Request recorded. The player must accept the invitation.',
                ),
            );
          });
        });
        row.append(image, name, invite);
        results.append(row);
      }
      setFeedback(
        status,
        'success',
        data.players.length
          ? text(
              'Sélectionnez le destinataire puis confirmez.',
              'Select the recipient and confirm.',
            )
          : text(
              'Aucun joueur trouvé. Vérifiez son identifiant exact.',
              'No player found. Check the exact username.',
            ),
      );
    });
  });
  return form;
}
