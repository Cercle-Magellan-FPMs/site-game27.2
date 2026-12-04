import { playerLabel } from '../lib/player-identity';
import {
  foodRequest,
  foodError,
  text,
  el,
  label,
  input,
  select,
  foodState,
  localDate,
} from './catering-common';
import { setFeedback } from './form-feedback';
const root = document.querySelector<HTMLElement>('[data-food-kitchen]');
if (root) {
  const seed = JSON.parse(root.dataset.seed || '{}'),
    feedback = root.querySelector<HTMLElement>('[data-food-feedback]')!,
    filterBox = root.querySelector<HTMLElement>('[data-food-filters]')!,
    actions = root.querySelector<HTMLElement>('[data-food-actions]')!,
    orders = root.querySelector<HTMLElement>('[data-food-orders]')!,
    totals = root.querySelector<HTMLElement>('[data-food-totals]')!,
    pagination = root.querySelector<HTMLElement>('[data-food-pagination]')!;
  const lang = document.documentElement.lang === 'en' ? 'en' : 'fr',
    name = (p: { fr: string; en: string }) => p[lang] || p.fr,
    selected = new Map<string, number>();
  let rows: any[] = [],
    page = 1,
    pending = false;
  const filter = el('form');
  filter.className = 'admin-form food-filters';
  const search = input(''),
    slot = select('', [
      ['', text('Tous les créneaux', 'All slots')],
      ...seed.slots.map((s: any): [string, string] => [s.id, name(s.data.label)]),
    ]),
    state = select('', [
      ['', text('Tous les états confirmés', 'All confirmed states')],
      ...['reserved', 'preparing', 'ready', 'collected', 'cancelled', 'no-show'].map(
        (s): [string, string] => [s, foodState(s)],
      ),
    ]),
    late = input(false, 'checkbox'),
    reload = el('button', text('Actualiser la file', 'Refresh queue'));
  reload.className = 'button';
  filter.append(
    label(text('Référence ou pseudo', 'Reference or nickname'), search),
    label(text('Créneau', 'Slot'), slot),
    label(text('État', 'State'), state),
    label(text('Commandes en retard uniquement', 'Late orders only'), late),
    reload,
  );
  filterBox.append(filter);
  const filters = () => ({
    editionId: seed.editionId,
    q: search.value.trim(),
    ...(slot.value ? { slotId: slot.value } : {}),
    ...(state.value ? { state: state.value } : {}),
    late: late.checked,
    page,
  });
  filter.addEventListener('submit', (e) => {
    e.preventDefault();
    page = 1;
    void load();
  });
  const count = el('p'),
    reason = input('');
  reason.maxLength = 500;
  actions.append(
    count,
    label(text('Raison (annulation ou non-retrait)', 'Reason (cancellation or no-show)'), reason),
  );
  const release = input(false, 'checkbox');
  actions.append(
    label(
      text(
        'Annulation après préparation : libérer explicitement le stock',
        'Cancellation after preparation: explicitly release stock',
      ),
      release,
    ),
  );
  let savedCommand: { hash: string; key: string } | undefined;
  for (const [action, permission, title] of [
    ['prepare', 'food.prepare', text('Préparer la sélection', 'Prepare selected')],
    ['ready', 'food.prepare', text('Marquer prête', 'Mark ready')],
    ['collect', 'food.collect', text('Confirmer le retrait', 'Confirm collection')],
    ['cancel', 'food.cancel', text('Annuler la sélection', 'Cancel selected')],
    ['no-show', 'food.prepare', text('Marquer non retirée', 'Mark not collected')],
  ]) {
    if (!seed.permissions.includes(permission)) continue;
    const button = el('button', title);
    button.type = 'button';
    button.className = 'button small outline';
    button.disabled = !seed.gates.kitchen;
    actions.append(button);
    button.addEventListener('click', async () => {
      if (pending || !selected.size) return;
      if (selected.size > 50) {
        setFeedback(
          feedback,
          'error',
          text('Sélectionnez au maximum 50 réservations.', 'Select no more than 50 reservations.'),
        );
        return;
      }
      if ((action === 'cancel' || action === 'no-show') && !reason.value.trim()) {
        setFeedback(feedback, 'error', text('Indiquez une raison.', 'Enter a reason.'));
        return;
      }
      if (!window.confirm(title + ' ?')) return;
      const command = {
          editionId: seed.editionId,
          rows: [...selected].map(([id, revision]) => ({ id, revision })),
          action,
          reason: reason.value.trim(),
          releaseInventory: release.checked,
        },
        hash = JSON.stringify(command);
      if (savedCommand?.hash !== hash) savedCommand = { hash, key: crypto.randomUUID() };
      busy(true);
      setFeedback(feedback, 'pending', text('Traitement…', 'Processing…'));
      try {
        await foodRequest('command', { ...command, commandKey: savedCommand.key });
        savedCommand = undefined;
        setFeedback(
          feedback,
          'success',
          text('Changement confirmé par le serveur.', 'Change confirmed by the server.'),
        );
        await load(true);
      } catch (e) {
        setFeedback(feedback, 'error', foodError(e));
      } finally {
        busy(false);
      }
    });
  }
  if (!seed.gates.kitchen)
    actions.append(
      el(
        'p',
        text(
          'Verrou opérateur fermé : les changements d’état sont refusés.',
          'Operator gate closed: state changes are refused.',
        ),
      ),
    );
  if (seed.permissions.includes('food.export')) {
    const exportButton = el('button', text('Exporter la file filtrée', 'Export filtered queue'));
    exportButton.type = 'button';
    exportButton.className = 'button small outline';
    exportButton.addEventListener('click', async () => {
      if (pending) return;
      busy(true);
      setFeedback(feedback, 'pending', text('Préparation de l’export…', 'Preparing export…'));
      try {
        const response = await fetch('/api/catering/export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filters: filters(), language: lang }),
        });
        if (!response.ok) throw Error((await response.json()).code);
        const blob = await response.blob(),
          url = URL.createObjectURL(blob),
          a = el('a');
        a.href = url;
        a.download = 'game-catering.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setFeedback(feedback, 'success', text('Export prêt.', 'Export ready.'));
      } catch (e) {
        setFeedback(feedback, 'error', foodError(e));
      } finally {
        busy(false);
      }
    });
    actions.append(exportButton);
  }
  function busy(value: boolean) {
    pending = value;
    filter.inert = value;
    actions.inert = value;
    orders.inert = value;
    pagination.inert = value;
    root!.setAttribute('aria-busy', String(value));
  }
  async function load(inside = false) {
    if (pending && !inside) return;
    if (!inside) {
      busy(true);
      setFeedback(feedback, 'pending', text('Chargement…', 'Loading…'));
    }
    try {
      const [result, summary] = await Promise.all([
        foodRequest('kitchen', filters()),
        foodRequest('totals', filters()),
      ]);
      rows = result.rows;
      selected.clear();
      count.textContent = text('Sélection : ', 'Selected: ') + '0';
      orders.replaceChildren();
      totals.replaceChildren(
        el('h2', text('Quantités de la file filtrée', 'Filtered queue quantities')),
      );
      for (const t of summary)
        totals.append(
          el(
            'p',
            name(t.snapshot.title) +
              (t.snapshot.variantTitle ? ' · ' + name(t.snapshot.variantTitle) : '') +
              ' · ' +
              t.quantity +
              text(' unité(s), ', ' unit(s), ') +
              t.portions +
              text(' portions', ' portions'),
          ),
        );
      if (!summary.length)
        totals.append(el('p', text('Aucune quantité à préparer.', 'No quantities to prepare.')));
      if (!rows.length)
        orders.append(
          el(
            'p',
            text('Aucune réservation pour ces filtres.', 'No reservations for these filters.'),
          ),
        );
      for (const row of rows) {
        const card = el('article');
        card.className = 'card food-order';
        const choose = input(false, 'checkbox');
        choose.addEventListener('change', () => {
          if (choose.checked) selected.set(row.id, row.revision);
          else selected.delete(row.id);
          count.textContent = text('Sélection : ', 'Selected: ') + selected.size;
        });
        const avatar = el('img');
        avatar.src = row.avatar;
        avatar.alt = '';
        avatar.width = 48;
        avatar.height = 48;
        avatar.className = 'food-avatar';
        card.append(avatar);
        card.append(
          label(row.reference + ' · ' + foodState(row.state), choose),
          el('h2', playerLabel(row, lang)),
          el('p', name(row.slot.label) + ' · ' + localDate(row.slot.startsAt)),
        );
        const list = el('ul');
        for (const line of row.lines) {
          const content =
            line.quantity +
            ' × ' +
            name(line.snapshot.title) +
            (line.snapshot.variantTitle ? ' · ' + name(line.snapshot.variantTitle) : '') +
            (line.snapshot.options.length
              ? ' — ' + line.snapshot.options.map((o: any) => name(o.title)).join(', ')
              : '');
          list.append(el('li', content));
        }
        card.append(list);
        if (row.note) card.append(el('p', text('Remarque : ', 'Note: ') + row.note));
        if (
          new Date(row.slot.endsAt).getTime() < Date.now() &&
          ['reserved', 'preparing', 'ready'].includes(row.state)
        )
          card.append(el('strong', text('En retard', 'Late')));
        orders.append(card);
      }
      pagination.replaceChildren(
        el(
          'p',
          text('Réservations : ', 'Reservations: ') +
            result.total +
            ' · ' +
            text('Page ', 'Page ') +
            page,
        ),
      );
      for (const [delta, title] of [
        [-1, text('Précédent', 'Previous')],
        [1, text('Suivant', 'Next')],
      ] as [number, string][]) {
        const b = el('button', title);
        b.className = 'button small outline';
        b.disabled = delta < 0 ? page <= 1 : page * 25 >= result.total;
        b.addEventListener('click', () => {
          page += delta;
          void load();
        });
        pagination.append(b);
      }
      if (!inside) setFeedback(feedback, 'success', text('File actualisée.', 'Queue refreshed.'));
    } catch (e) {
      setFeedback(feedback, 'error', foodError(e));
    } finally {
      if (!inside) busy(false);
    }
  }
  void load();
}
