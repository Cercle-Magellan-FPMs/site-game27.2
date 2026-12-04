import { ZodError } from 'zod';
import { badgeConfig } from '../server/badges/model';
import { guardForm, allowDiscard, markSaved, setFeedback, lockFields } from './form-feedback';
import { text, messages, genericError } from './account';
const root = document.querySelector<HTMLElement>('[data-badges]');
const label = text;
const fieldNames: Record<string, [string, string]> = {
  widthMm: ['Largeur du badge (mm)', 'Badge width (mm)'],
  heightMm: ['Hauteur du badge (mm)', 'Badge height (mm)'],
  pageWidthMm: ['Largeur de la feuille (mm)', 'Sheet width (mm)'],
  pageHeightMm: ['Hauteur de la feuille (mm)', 'Sheet height (mm)'],
  marginMm: ['Marges (mm)', 'Margins (mm)'],
  gapMm: ['Espacement (mm)', 'Spacing (mm)'],
  bleedMm: ['Fond perdu (mm)', 'Bleed (mm)'],
  cropMarks: ['Repères de coupe', 'Crop marks'],
  includeUsername: ['Identifiant GAME', 'GAME username'],
  includeAvatar: ['Avatar', 'Avatar'],
  includeNames: ['Nom et prénom (permission distincte)', 'Legal name (separate permission)'],
  includeTeam: ['Équipe', 'Team'],
  includeTournaments: ['Liste des tournois', 'Tournament list'],
  includeQr: ['QR du billet existant uniquement', 'Existing ticket QR only'],
};
const errors: Record<string, string> = {
  BADGE_EXPORTS_DISABLED: label(
    'Les exports réels sont fermés par l’exploitant ou le modèle.',
    'Real exports are closed by the operator or template.',
  ),
  BADGE_CONTENT_OVERFLOW: label(
    'Le contenu ne tient pas lisiblement. Augmentez le format du badge ou réduisez les rubriques affichées.',
    'Content cannot fit legibly. Increase badge size or reduce displayed sections.',
  ),
  BADGE_LAYOUT_INVALID: label(
    'Le badge ne tient pas sur la feuille avec ces marges.',
    'Badge does not fit the sheet with these margins.',
  ),
  INVALID_BADGE_SELECTION: label(
    'La sélection contient un compte indisponible ou hors périmètre. Relancez la recherche.',
    'Selection includes an unavailable or out-of-scope account. Search again.',
  ),
  MEDIA_RIGHTS_REQUIRED: label(
    'Le logo doit être approuvé dans la médiathèque avant un export réel.',
    'The logo must be approved in the media library before real export.',
  ),
  CONFLICT: label(
    'Le modèle a changé. Conservez votre saisie et rechargez avant de réessayer.',
    'Template changed. Keep your input and reload before retrying.',
  ),
  BADGE_UNSUPPORTED_CHARACTERS: label(
    'Cette écriture requiert une police supplémentaire. Aucun PDF réel produit.',
    'This script needs an additional font. No real PDF was produced.',
  ),
  BADGE_CONTRAST: label(
    'Choisissez un texte sombre suffisamment contraste sur blanc et sur la couleur accent.',
    'Choose dark text with sufficient contrast on white and the accent colour.',
  ),
  BADGE_QR_SPACE_REQUIRED: label(
    'Agrandissez le badge pour conserver un QR lisible.',
    'Increase badge size to keep the QR readable.',
  ),
  BADGE_CROP_MARGIN_REQUIRED: label(
    'Augmentez les marges pour le fond perdu et les reperes.',
    'Increase margins for bleed and crop marks.',
  ),
  BADGE_BUSY: label(
    'Un PDF est déjà en préparation. Réessayez dans un instant.',
    'Another PDF is being prepared. Retry shortly.',
  ),
};
function errorText(error: unknown) {
  const code =
    error instanceof ZodError
      ? error.issues.find((issue) => issue.code === 'custom')?.message || 'INVALID_INPUT'
      : error instanceof Error
        ? error.message
        : '';
  return messages[code] || errors[code] || genericError();
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, value?: string) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
}
function wrap(title: string, node: HTMLElement) {
  const container = el('label', title);
  container.append(node);
  return container;
}
function select(choices: { value: string; name: string }[], value = '') {
  const node = el('select');
  for (const choice of choices) {
    const option = el('option', choice.name);
    option.value = choice.value;
    node.append(option);
  }
  node.value = value;
  return node;
}
function button(title: string, action: () => void) {
  const node = el('button', title);
  node.type = 'button';
  node.className = 'button small outline';
  node.addEventListener('click', action);
  return node;
}
if (root) {
  const data = JSON.parse(root.dataset.seed || '{}');
  delete root.dataset.seed;
  const feedback = root.querySelector<HTMLElement>('[data-badge-feedback]')!,
    editor = root.querySelector<HTMLElement>('[data-badge-editor]')!;
  const filter = root.querySelector<HTMLFormElement>('[data-badge-filter]')!,
    result = root.querySelector<HTMLElement>('[data-badge-people]')!;
  const exportButton = root.querySelector<HTMLButtonElement>('[data-badge-export]')!,
    progress = root.querySelector<HTMLProgressElement>('[data-badge-progress]')!;
  let current: any = data.rows[0],
    page = 1,
    total = 0,
    pending = false,
    teamRequest = 0;
  const selected = new Set<string>();
  const query = () => ({
    editionId: data.editionId,
    ...(filter.tournamentId.value ? { tournamentId: filter.tournamentId.value } : {}),
    ...(filter.teamId.value ? { teamId: filter.teamId.value } : {}),
    ...(filter.state.value ? { state: filter.state.value } : {}),
    q: filter.q.value,
    page,
  });
  const report = (state: 'pending' | 'success' | 'error', message: string) =>
    setFeedback(feedback, state, message);
  function fail(error: unknown) {
    report('error', errorText(error));
  }
  async function request(action: string, value: unknown) {
    const response = await fetch('/api/badges/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    });
    if (!response.ok) {
      const body = await response.json();
      throw Error(body.code);
    }
    return response;
  }
  function selectedCount() {
    root!.querySelector('[data-badge-selected]')!.textContent =
      label('Comptes uniques sélectionnés : ', 'Selected unique accounts: ') + selected.size;
    exportButton.disabled = pending || !selected.size || !current?.enabled || !data.operatorEnabled;
  }
  function busy(value: boolean) {
    pending = value;
    editor.inert = value;
    filter.inert = value;
    result.inert = value;
    root!.querySelector<HTMLSelectElement>('[data-badge-mode]')!.disabled = value;
    selectedCount();
  }
  async function people() {
    if (pending) return;
    busy(true);
    selectedCount();
    result.inert = true;
    const unlockFilter = lockFields(filter);
    report('pending', label('Recherche en cours...', 'Searching...'));
    try {
      const response = await request('selection', query()),
        value = await response.json();
      total = value.total;
      result.replaceChildren();
      for (const person of value.rows) {
        const box = el('label');
        box.className = 'badge-person';
        const check = el('input');
        check.type = 'checkbox';
        check.checked = selected.has(person.id);
        check.addEventListener('change', () => {
          if (check.checked) {
            if (selected.size >= 200) {
              check.checked = false;
              report(
                'error',
                label('Maximum 200 comptes par PDF.', 'Maximum 200 accounts per PDF.'),
              );
              return;
            }
            selected.add(person.id);
          } else selected.delete(person.id);
          selectedCount();
        });
        const image = el('img');
        image.src = person.avatarUrl;
        image.addEventListener(
          'error',
          () => {
            image.src = '/images/avatar-default.svg';
          },
          { once: true },
        );
        image.alt = '';
        image.width = image.height = 40;
        const name = el(
          'span',
          (person.nickname || 'GAME') + (person.username ? ' / @' + person.username : ''),
        );
        box.append(check, image, name);
        result.append(box);
      }
      if (!value.rows.length)
        result.append(
          el('p', label('Aucun compte dans ce périmètre.', 'No accounts in this scope.')),
        );
      root!.querySelector('[data-badge-page]')!.textContent =
        label('Page ', 'Page ') + page + ' / ' + Math.max(1, Math.ceil(total / 25));
      report('success', label('Résultats actualisés.', 'Results updated.'));
    } catch (error) {
      fail(error);
    } finally {
      busy(false);
      result.inert = false;
      unlockFilter();
      selectedCount();
    }
  }
  async function teams() {
    const serial = ++teamRequest;
    try {
      const value = await (
        await request('teams', {
          editionId: data.editionId,
          ...(filter.tournamentId.value ? { tournamentId: filter.tournamentId.value } : {}),
          q: filter.teamSearch.value,
        })
      ).json();
      if (serial !== teamRequest) return;
      const input = filter.teamId as HTMLSelectElement;
      input.replaceChildren(
        new Option(label('Toutes', 'All'), ''),
        ...value.rows.map((team: any) => new Option(team.name, team.id)),
      );
      root!.querySelector('[data-badge-team-count]')!.textContent =
        value.rows.length +
        ' / ' +
        value.total +
        ' ' +
        label(
          'équipes. Affinez la recherche si nécessaire.',
          'teams. Refine the search if needed.',
        );
    } catch (error) {
      fail(error);
    }
  }
  function edit(row?: any, discardConfirmed = false) {
    if (!discardConfirmed && !allowDiscard(editor)) return;
    current = row;
    editor.replaceChildren();
    const choices = select(
      [
        { value: '', name: label('Nouveau modèle', 'New template') },
        ...data.rows.map((r: any) => ({ value: r.id, name: r.name })),
      ],
      row?.id || '',
    );
    choices.setAttribute('aria-label', label('Modèle', 'Template'));
    choices.addEventListener('change', () => {
      if (!allowDiscard(editor)) {
        choices.value = current?.id || '';
        return;
      }
      edit(
        data.rows.find((r: any) => r.id === choices.value),
        true,
      );
    });
    const chooser = wrap(label('Modèle', 'Template'), choices);
    chooser.className = 'admin-form';
    editor.append(chooser);
    const form = el('form');
    form.className = 'admin-form badge-editor';
    const cfg = badgeConfig.parse(row?.config || {}),
      readers = new Map<string, () => unknown>();
    const name = el('input');
    name.name = 'name';
    name.value = row?.name || '';
    name.maxLength = 100;
    name.required = true;
    const enabled = el('input');
    enabled.type = 'checkbox';
    enabled.name = 'enabled';
    enabled.checked = !!row?.enabled;
    form.append(
      wrap(label('Nom du modèle', 'Template name'), name),
      wrap(
        label(
          'Autoriser ce modèle (verrou exploitant également requis)',
          'Allow this template (operator gate also required)',
        ),
        enabled,
      ),
    );
    const category = el('fieldset');
    category.append(
      el(
        'legend',
        label(
          'Catégorie visuelle, sans droit supplémentaire',
          'Visual category, no additional right',
        ),
      ),
    );
    const fr = el('input'),
      en = el('input');
    fr.value = cfg.category.fr;
    en.value = cfg.category.en;
    fr.required = en.required = true;
    category.append(wrap('FR', fr), wrap('EN', en));
    form.append(category);
    readers.set('category', () => ({ fr: fr.value, en: en.value }));
    const orientation = select(
      [
        { value: 'landscape', name: label('Paysage', 'Landscape') },
        { value: 'portrait', name: label('Portrait', 'Portrait') },
      ],
      cfg.orientation,
    );
    form.append(wrap(label('Orientation du badge', 'Badge orientation'), orientation));
    readers.set('orientation', () => orientation.value);
    for (const key of [
      'widthMm',
      'heightMm',
      'pageWidthMm',
      'pageHeightMm',
      'marginMm',
      'gapMm',
      'bleedMm',
    ] as const) {
      const input = el('input');
      input.name = key;
      input.type = 'number';
      input.step = '0.1';
      input.value = String(cfg[key]);
      form.append(wrap(label(...fieldNames[key]), input));
      readers.set(key, () => Number(input.value));
    }
    for (const key of ['primary', 'dark'] as const) {
      const input = el('input');
      input.type = 'color';
      input.value = cfg[key];
      form.append(
        wrap(
          key === 'primary'
            ? label('Couleur accent', 'Accent colour')
            : label('Couleur sombre', 'Dark colour'),
          input,
        ),
      );
      readers.set(key, () => input.value);
    }
    const logoChoices = [
      { value: '', name: label('Sans logo', 'No logo') },
      ...data.media.map((m: any) => ({
        value: m.id,
        name: m.alt[document.documentElement.lang] || m.alt.fr,
      })),
    ];
    if (cfg.logoMediaId && !logoChoices.some((m: any) => m.value === cfg.logoMediaId))
      logoChoices.push({ value: cfg.logoMediaId, name: label('Logo actuel', 'Current logo') });
    const logo = select(logoChoices, cfg.logoMediaId || '');
    form.append(wrap(label('Logo approuvé de l’édition', 'Approved edition logo'), logo));
    readers.set('logoMediaId', () => logo.value || null);
    for (const key of [
      'cropMarks',
      'includeUsername',
      'includeAvatar',
      'includeNames',
      'includeTeam',
      'includeTournaments',
      'includeQr',
    ] as const) {
      const input = el('input');
      input.type = 'checkbox';
      input.name = key;
      input.checked = cfg[key];
      form.append(wrap(label(...fieldNames[key]), input));
      readers.set(key, () => input.checked);
    }
    const read = () =>
      badgeConfig.parse({
        ...cfg,
        ...Object.fromEntries([...readers].map(([key, get]) => [key, get()])),
      });
    const status = el('p');
    status.dataset.badgeEditorFeedback = '';
    status.setAttribute('role', 'status');
    form.append(
      button(label('Télécharger un aperçu fictif', 'Download fictional preview'), () => {
        try {
          void pdf('sample', {
            editionId: data.editionId,
            ...(filter.tournamentId.value ? { tournamentId: filter.tournamentId.value } : {}),
            config: read(),
            language: document.documentElement.lang,
            mode: root!.querySelector<HTMLSelectElement>('[data-badge-mode]')!.value,
          });
        } catch (error) {
          fail(error);
        }
      }),
    );
    const actions = el('div');
    actions.className = 'form-actions';
    if (data.manage) {
      const save = el('button', label('Enregistrer le modèle', 'Save template'));
      save.className = 'button';
      save.type = 'submit';
      actions.append(save);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (pending || save.disabled) return;
        try {
          const config = read();
          if (
            enabled.checked &&
            !row?.enabled &&
            !confirm(
              label(
                'Autoriser les exports de ce modèle si le verrou exploitant est ouvert ?',
                'Allow exports from this template when the operator gate is open?',
              ),
            )
          )
            return;
          busy(true);
          form.inert = true;
          save.setAttribute('aria-busy', 'true');
          setFeedback(status, 'pending', label('Enregistrement...', 'Saving...'));
          const unlock = lockFields(form);
          try {
            const saved = await (
              await request('save', {
                editionId: data.editionId,
                ...(row ? { id: row.id, revision: row.revision } : {}),
                data: { name: name.value, enabled: enabled.checked, config },
              })
            ).json();
            const index = data.rows.findIndex((r: any) => r.id === saved.id);
            if (index >= 0) data.rows[index] = saved;
            else data.rows.push(saved);
            markSaved(form);
            edit(saved);
            report('success', label('Modèle enregistré.', 'Template saved.'));
          } finally {
            unlock();
          }
        } catch (error) {
          setFeedback(status, 'error', errorText(error));
        } finally {
          busy(false);
          form.inert = false;
          save.removeAttribute('aria-busy');
          selectedCount();
        }
      });
      if (row)
        actions.append(
          button(label('Supprimer ce modèle', 'Delete template'), async () => {
            if (
              pending ||
              !confirm(
                label(
                  'Supprimer ce modèle ? Les copies déjà imprimées ne changent pas.',
                  'Delete this template? Already printed copies are unchanged.',
                ),
              )
            )
              return;
            busy(true);
            try {
              await request('delete', {
                editionId: data.editionId,
                id: row.id,
                revision: row.revision,
              });
              data.rows = data.rows.filter((r: any) => r.id !== row.id);
              markSaved(form);
              edit();
              report('success', label('Modèle supprimé.', 'Template deleted.'));
            } catch (error) {
              fail(error);
            } finally {
              busy(false);
            }
          }),
        );
    } else {
      enabled.disabled = true;
      form
        .querySelectorAll('input,select')
        .forEach((input) => ((input as HTMLInputElement).disabled = true));
    }
    actions.append(status);
    form.append(actions);
    editor.append(form);
    if (data.manage) guardForm(form);
    selectedCount();
  }
  async function pdf(action: 'sample' | 'export', value: unknown) {
    if (pending) return;
    busy(true);
    progress.hidden = false;
    exportButton.setAttribute('aria-busy', 'true');
    selectedCount();
    report('pending', label('Préparation du PDF...', 'Preparing PDF...'));
    try {
      const response = await request(action, value),
        blob = await response.blob(),
        url = URL.createObjectURL(blob),
        link = el('a');
      link.href = url;
      link.download = 'game-badges-' + action + '.pdf';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      const warnings = response.headers.get('X-Badge-Warnings');
      report(
        'success',
        response.headers.get('X-Badge-Count') +
          ' ' +
          label('badges / ', 'badges / ') +
          response.headers.get('X-Badge-Pages') +
          ' ' +
          label(
            'pages. Contrôlez le PDF avant impression.',
            'pages. Review the PDF before printing.',
          ) +
          (warnings
            ? ' ' +
              label(
                'Certains caractères manquent dans les polices : vérifiez le rendu.',
                'Some characters are unavailable in the fonts: review rendering.',
              )
            : ''),
      );
    } catch (error) {
      fail(error);
    } finally {
      busy(false);
      progress.hidden = true;
      exportButton.removeAttribute('aria-busy');
      selectedCount();
    }
  }
  filter.addEventListener('submit', (event) => {
    event.preventDefault();
    if (pending) return;
    page = 1;
    selected.clear();
    void people();
  });
  root.querySelector('[data-badge-team-search]')!.addEventListener('click', () => void teams());
  filter.tournamentId.addEventListener('change', () => {
    if (pending) return;
    selected.clear();
    page = 1;
    void teams();
    void people();
  });
  root.querySelector('[data-badge-prev]')!.addEventListener('click', () => {
    if (page > 1 && !pending) {
      page--;
      void people();
    }
  });
  root.querySelector('[data-badge-next]')!.addEventListener('click', () => {
    if (page * 25 < total && !pending) {
      page++;
      void people();
    }
  });
  exportButton.addEventListener('click', () => {
    if (!current || pending) return;
    void pdf('export', {
      templateId: current.id,
      userIds: [...selected],
      ...(filter.tournamentId.value ? { tournamentId: filter.tournamentId.value } : {}),
      language: document.documentElement.lang,
      mode: root.querySelector<HTMLSelectElement>('[data-badge-mode]')!.value,
    });
  });
  root.querySelector('[data-badge-mode]')!.parentElement!.classList.add('admin-form');
  edit(current);
  void teams();
  void people();
}
