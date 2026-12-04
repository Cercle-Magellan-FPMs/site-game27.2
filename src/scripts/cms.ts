import { mediaPicker } from './cms-media-picker';
import { guardForm, markSaved, allowDiscard, setFeedback, lockFields } from './form-feedback';
import { fieldsFor, localDate, zonedDate, type Field } from '../lib/cms-fields';
import { messages, genericError, text } from './account';
const root = document.querySelector<HTMLElement>('[data-cms]');
const label = (fr: string, en: string) => text(fr, en);
const feedback = root?.querySelector<HTMLElement>('[data-cms-feedback]');
const errors: Record<string, string> = {
  CONFLICT: label(
    'Ce contenu a été modifié. Rechargez avant de réessayer.',
    'Content changed. Reload before retrying.',
  ),
  REVIEW_REQUIRED: label(
    'Confirmez la révision des éléments repris avant publication.',
    'Confirm review of copied settings before publishing.',
  ),
  INCOMPLETE_PUBLICATION: label(
    'Complétez les champs requis pour la publication.',
    'Complete required publication fields.',
  ),
  MEDIA_NOT_PUBLISHED: label(
    'Publiez les médias référencés avec leurs autorisations.',
    'Publish referenced media with their permissions.',
  ),
  MEDIA_RIGHTS_REQUIRED: label(
    'Les textes alternatifs FR/EN et une preuve ou référence d’autorisation sont requis.',
    'FR/EN alternative texts and a permission reference are required.',
  ),
  MEDIA_REFERENCED: label(
    'Ce média est encore référencé. Retirez ses références avant suppression.',
    'This media is still referenced. Remove references before deleting.',
  ),
  INVALID_FILE: label('Fichier invalide ou trop volumineux.', 'Invalid or oversized file.'),
  INVALID_DATES: label('Vérifiez l’ordre des dates.', 'Check date ordering.'),
  INVALID_LOCAL_DATE: label(
    'Cette heure locale n’existe pas dans le fuseau choisi.',
    'This local time does not exist in the selected timezone.',
  ),
  INVALID_ROSTER: label('Composition incohérente.', 'Inconsistent roster settings.'),
  FINANCE_REVIEW_REQUIRED: label(
    'Ces frais nécessitent une validation du comité.',
    'These fees require committee approval.',
  ),
  SPONSOR_NOT_CONFIRMED: label(
    'Confirmez le sponsor et renseignez son logo et son lien.',
    'Confirm the sponsor and provide its logo and link.',
  ),
  SLUG_TAKEN: label('Ce slug est déjà utilisé.', 'This slug is already in use.'),
};
function report(state: 'pending' | 'success' | 'error', message: string) {
  setFeedback(feedback, state, message);
  setFeedback(root?.querySelector<HTMLElement>('[data-cms-editor-feedback]'), state, message);
}
function notify(error: unknown) {
  report(
    'error',
    error instanceof Error
      ? messages[error.message] || errors[error.message] || error.message
      : genericError(),
  );
}
async function api(action: string, data?: unknown, query: Record<string, string> = {}) {
  const response = await fetch('/api/cms/' + action + '?' + new URLSearchParams(query), {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const value = await response.json();
  if (!response.ok) throw Error(errors[value.code] || messages[value.code] || genericError());
  return value;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, content?: string) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  return node;
}
function button(title: string, action: () => unknown, outline = true) {
  const b = el('button', title);
  b.type = 'button';
  b.className = 'button small' + (outline ? ' outline' : '');
  b.addEventListener('click', () => {
    b.disabled = true;
    Promise.resolve()
      .then(action)
      .catch(notify)
      .finally(() => (b.disabled = false));
  });
  return b;
}
function link(title: string, href: string) {
  const a = el('a', title);
  a.href = href;
  a.className = 'text-link';
  return a;
}
function inputLabel(title: string, input: HTMLElement) {
  const l = el('label', title);
  l.append(input);
  return l;
}
function select(options: { value: string; label: string }[], value?: string) {
  const s = el('select');
  for (const o of options) {
    const n = el('option', o.label);
    n.value = o.value;
    s.append(n);
  }
  s.value = value ?? options[0]?.value ?? '';
  return s;
}
function textInput(value: unknown = '', type = 'text') {
  const i = el('input');
  i.type = type;
  i.value = String(value ?? '');
  return i;
}
const sectionKinds: Record<string, string> = {
  tournaments: 'tournament',
  pages: 'page',
  activities: 'activity',
  schedule: 'schedule',
  sponsors: 'sponsor',
  faq: 'page',
  announcements: 'announcement',
};
let context: any,
  editionId = root?.dataset.editionId || '',
  section = root?.dataset.section || '',
  kind = sectionKinds[section] || 'edition',
  page = 1,
  search = '',
  state = '',
  media: any[] = [],
  scopedTournament = '';
let editorTournament = '';
let mediaTotal = 0,
  mediaCategory = '',
  mediaVisibility = '';
const has = (permission: string, tournamentId?: string) =>
  context?.rights.some(
    (r: any) =>
      r.permission === permission &&
      (r.scope === 'platform' ||
        (r.editionId === editionId && (r.scope === 'edition' || r.tournamentId === tournamentId))),
  );
const zone = () =>
  context.editions.find((e: any) => e.id === editionId)?.timezone || 'Europe/Brussels';
function editorField(
  spec: Field,
  value: any,
  parent: HTMLElement,
  readers: Map<string, () => any>,
) {
  const title = document.documentElement.lang === 'en' ? spec.en : spec.fr;
  if (spec.type === 'asset') {
    const document = spec.key === 'url';
    const picker = mediaPicker({
      title,
      value: value || '',
      editionId: newEditionDraft ? '' : editionId,
      tournamentId: editorTournament || undefined,
      document,
      category: document
        ? 'document'
        : spec.key === 'poster'
          ? 'poster'
          : spec.key === 'logo'
            ? 'logo'
            : 'illustration',
      choices: media,
      canUpload: has('media.manage', editorTournament || undefined),
      onUpload: (asset) => {
        if (!media.some((m) => m.id === asset.id)) media.push(asset);
      },
    });
    parent.append(picker.element);
    readers.set(spec.key, picker.read);
    return;
  }
  if (spec.type === 'pair') {
    const group = el('fieldset');
    group.dataset.field = spec.key;
    group.append(el('legend', title));
    const fr = el('textarea'),
      en = el('textarea');
    fr.value = value?.fr || '';
    en.value = value?.en || '';
    fr.rows = en.rows = 3;
    group.append(inputLabel('FR', fr), inputLabel('EN', en));
    if (fr.value && !en.value)
      group.append(el('p', label('Traduction anglaise manquante', 'English translation missing')));
    parent.append(group);
    readers.set(spec.key, () => ({ fr: fr.value, en: en.value }));
    return;
  }
  if (['blocks', 'links', 'documents', 'ranking'].includes(spec.type)) {
    const box = el('fieldset');
    box.append(el('legend', title));
    const entries = el('div');
    box.append(entries);
    const data = Array.isArray(value) ? structuredClone(value) : [];
    const getters: (() => any)[] = [];
    function render() {
      entries.replaceChildren();
      getters.length = 0;
      data.forEach((item: any, index: number) => {
        const panel = el('div');
        panel.className = 'info-card cms-array-item';
        const nested = new Map<string, () => any>();
        const list: Field[] =
          spec.type === 'blocks'
            ? [
                { key: 'title', fr: 'Titre / question', en: 'Title / question', type: 'pair' },
                { key: 'text', fr: 'Texte / réponse', en: 'Text / answer', type: 'pair' },
              ]
            : spec.type === 'documents'
              ? [
                  { key: 'label', fr: 'Libellé', en: 'Label', type: 'pair' },
                  { key: 'url', fr: 'Document', en: 'Document', type: 'asset' },
                ]
              : spec.type === 'ranking'
                ? [
                    { key: 'place', fr: 'Place', en: 'Place', type: 'number' },
                    { key: 'name', fr: 'Nom public', en: 'Public name', type: 'text' },
                  ]
                : [
                    { key: 'label', fr: 'Libellé', en: 'Label', type: 'text' },
                    { key: 'url', fr: 'Lien HTTPS', en: 'HTTPS link', type: 'text' },
                  ];
        list.forEach((f) => editorField(f, item[f.key], panel, nested));
        const controls = el('div');
        controls.className = 'button-row';
        const snapshot = () => getters.forEach((get, i) => (data[i] = get()));
        controls.append(
          button(label('Monter', 'Move up'), () => {
            snapshot();
            if (index > 0) [data[index - 1], data[index]] = [data[index], data[index - 1]];
            render();
          }),
          button(label('Descendre', 'Move down'), () => {
            snapshot();
            if (index < data.length - 1)
              [data[index + 1], data[index]] = [data[index], data[index + 1]];
            render();
          }),
          button(label('Retirer', 'Remove'), () => {
            snapshot();
            data.splice(index, 1);
            render();
          }),
        );
        panel.append(controls);
        entries.append(panel);
        getters.push(() => ({
          ...item,
          ...Object.fromEntries([...nested].map(([k, get]) => [k, get()])),
        }));
      });
    }
    box.append(
      button(label('Ajouter un élément', 'Add item'), () => {
        getters.forEach((get, i) => (data[i] = get()));
        data.push(
          spec.type === 'blocks'
            ? { id: crypto.randomUUID(), title: { fr: '', en: '' }, text: { fr: '', en: '' } }
            : {},
        );
        render();
      }),
    );
    parent.append(box);
    render();
    readers.set(spec.key, () => getters.map((get) => get()));
    return;
  }

  if (spec.type === 'profile-fields' || spec.type === 'tournaments') {
    const box = el('fieldset');
    box.append(el('legend', title));
    const options =
      spec.type === 'profile-fields'
        ? [
            { value: 'nickname', label: label('Pseudo principal', 'Primary nickname') },
            { value: 'discord', label: 'Discord' },
            { value: 'phone', label: label('Téléphone', 'Phone') },
          ]
        : (context.compatibilityTournaments || [])
            .filter((t: any) => t.editionId === editionId)
            .map((t: any) => ({ value: t.id, label: t.name }));
    const checks = options.map((option: any) => {
      const check = textInput('', 'checkbox');
      check.checked = Array.isArray(value) && value.includes(option.value);
      box.append(inputLabel(option.label, check));
      return { check, value: option.value };
    });
    parent.append(box);
    readers.set(spec.key, () =>
      checks.filter((c: any) => c.check.checked).map((c: any) => c.value),
    );
    return;
  }
  let input: HTMLInputElement | HTMLSelectElement;
  if (spec.key === 'tierId')
    input = select(
      [
        { value: '', label: label('Aucun niveau', 'No tier') },
        ...tierChoices.map((t) => ({
          value: t.id,
          label: t.draft.title?.[document.documentElement.lang] || t.draft.title?.fr || t.key,
        })),
      ],
      value || '',
    );
  else if (spec.type === 'select')
    input = select(
      (spec.options || []).map((v) => ({
        value: v,
        label:
          (
            {
              player: label('Par joueur', 'Per player'),
              individual: label('Individuel', 'Individual'),
              duo: 'Duo',
              team: label('Équipe', 'Team'),
              automatic: label('Automatique', 'Automatic'),
              manual: label('Manuelle', 'Manual'),
              accepted: label('Acceptée', 'Accepted'),
              submitted: label(
                'Soumise (en attente ou acceptée)',
                'Submitted (pending or accepted)',
              ),
            } as Record<string, string>
          )[v] || v,
      })),
      value || spec.options?.[0],
    );
  else
    input = textInput(
      spec.type === 'date' ? localDate(value, zone()) : value,
      spec.type === 'checkbox'
        ? 'checkbox'
        : spec.type === 'number'
          ? 'number'
          : spec.type === 'date'
            ? 'datetime-local'
            : 'text',
    );
  if (input instanceof HTMLInputElement && spec.type === 'checkbox') input.checked = !!value;
  if (spec.key === 'registrationEnabled' && !has('edition.manage')) input.disabled = true;
  if (spec.key === 'feeApproved' && !has('edition.finance')) input.disabled = true;
  input.name = spec.key;
  parent.append(inputLabel(title + (spec.type === 'date' ? ` (${zone()})` : ''), input));
  readers.set(spec.key, () =>
    spec.type === 'checkbox'
      ? (input as HTMLInputElement).checked
      : spec.type === 'number'
        ? input.value === '' && spec.nullable
          ? null
          : Number(input.value)
        : spec.type === 'date'
          ? zonedDate(
              input.value,
              parent.querySelector<HTMLInputElement>('[name=timezone]')?.value || zone(),
            )
          : spec.key === 'tierId'
            ? input.value || null
            : input.value,
  );
}
let tierChoices: any[] = [];
let newEditionDraft = false;
async function loadMedia() {
  if (!has('media.manage', scopedTournament || undefined)) {
    media = [];
    return;
  }
  const result = await api('media', undefined, {
    editionId,
    page: String(section === 'media' ? page : 1),
    q: section === 'media' ? search : '',
    ...(mediaCategory ? { category: mediaCategory } : {}),
    ...(mediaVisibility ? { visibility: mediaVisibility } : {}),
    ...(scopedTournament ? { tournamentId: scopedTournament } : {}),
  });
  media = result.rows;
  mediaTotal = result.total;
  if (section !== 'media')
    for (let next = 2; media.length < result.total; next++) {
      const more = await api('media', undefined, {
        editionId,
        page: String(next),
        ...(scopedTournament ? { tournamentId: scopedTournament } : {}),
      });
      if (!more.rows.length) break;
      media.push(...more.rows);
    }
}

function blank(k: string) {
  if (k === 'edition')
    return {
      name: '',
      year: new Date().getFullYear() + 1,
      slug: '',
      description: { fr: '', en: '' },
      venue: { fr: '', en: '' },
      timezone: 'Europe/Brussels',
      priceCents: null,
      currency: 'EUR',
      registrationEnabled: false,
      registrationValidation: 'manual',
      requiredProfileFields: [],
      invitationTtlHours: 48,
    };
  if (k === 'tournament')
    return {
      name: '',
      slug: '',
      description: { fr: '', en: '' },
      minPlayers: 1,
      maxPlayers: 1,
      substitutes: 0,
      maxEntries: null,
      visible: true,
      confirmed: false,
      mode: 'individual',
      validation: 'manual',
      proposedFeeCents: null,
      feeMode: 'player',
      substituteFeeCents: null,
      freeAdmissionIncluded: false,
      paymentTerms: { fr: '', en: '' },
      registrationEnabled: false,
      eventRegistrationRequirement: 'accepted',
      incompatibleTournamentIds: [],
    };
  return { title: { fr: '', en: '' }, description: { fr: '', en: '' }, blocks: [] };
}
async function edit(row?: any, newKind = kind) {
  const target = root!.querySelector('[data-cms-editor]')!;
  if (!allowDiscard(target)) return;
  target.replaceChildren();
  newEditionDraft = newKind === 'edition' && !row;
  editorTournament =
    newKind === 'tournament' ? row?.id || '' : row?.tournamentId || scopedTournament;
  await loadMedia();
  const data = structuredClone({ ...blank(newKind), ...row?.draft });
  tierChoices = [];
  if (newKind === 'sponsor') {
    let next = 1,
      total = 1;
    while (tierChoices.length < total) {
      const result = await api('list', undefined, {
        editionId,
        kind: 'sponsor-tier',
        page: String(next++),
      });
      total = result.total;
      if (!result.rows.length) break;
      tierChoices.push(...result.rows);
    }
  }
  const form = el('form');
  form.className = 'admin-form cms-editor';
  form.append(
    el(
      'h2',
      row
        ? label('Modifier le brouillon', 'Edit draft')
        : label('Créer un contenu', 'Create content'),
    ),
  );
  if (row?.impact?.registrations)
    form.append(
      el(
        'p',
        label(
          'Attention : des inscriptions existent. Les quotas et compositions acceptées sont protégés ; toute publication significative notifie les personnes concernées.',
          'Existing registrations: quotas and accepted rosters are protected; significant publications notify affected participants.',
        ),
      ),
    );
  const readers = new Map<string, () => any>();
  let keyInput: HTMLInputElement | undefined;
  if (!row && !['edition', 'tournament'].includes(newKind)) {
    keyInput = textInput('');
    keyInput.required = true;
    keyInput.pattern = '[a-z0-9-]+';
    form.append(
      inputLabel(
        label('Identifiant de page ou de contenu (stable)', 'Page or content key (stable)'),
        keyInput,
      ),
    );
  }
  const order = textInput(row?.order || 0, 'number');
  form.append(inputLabel(label('Ordre d’affichage', 'Display order'), order));
  fieldsFor(newKind).forEach((spec) => editorField(spec, data[spec.key], form, readers));
  if (newKind === 'edition') {
    const colors = el('fieldset');
    colors.append(el('legend', label('Identité visuelle', 'Visual identity')));
    const primary = textInput(data.identity?.primary || '#42E1DD', 'color'),
      secondary = textInput(data.identity?.secondary || '#52DFAE', 'color');
    colors.append(
      inputLabel(label('Couleur primaire', 'Primary color'), primary),
      inputLabel(label('Couleur secondaire', 'Secondary color'), secondary),
    );
    form.append(colors);
    readers.set('identity', () => ({ primary: primary.value, secondary: secondary.value }));
  }
  const save = el('button', label('Enregistrer le brouillon', 'Save draft'));
  save.className = 'button';
  const actions = el('div');
  actions.className = 'form-actions';
  const saveStatus = el('p');
  saveStatus.dataset.saveStatus = '';
  saveStatus.setAttribute('role', 'status');
  const localFeedback = el('p');
  localFeedback.dataset.cmsEditorFeedback = '';
  localFeedback.setAttribute('role', 'status');
  actions.append(save, saveStatus, localFeedback);
  form.append(actions);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (save.disabled) return;
    if (Number(form.dataset.mediaBusy || 0)) {
      report(
        'error',
        label(
          'Attendez la fin du téléversement avant de sauvegarder.',
          'Wait for the upload to finish before saving.',
        ),
      );
      return;
    }
    form.inert = true;
    save.disabled = true;
    save.setAttribute('aria-busy', 'true');
    report('pending', label('Enregistrement en cours…', 'Saving…'));
    const unlock = lockFields(form);
    try {
      const value = { ...data, ...Object.fromEntries([...readers].map(([k, get]) => [k, get()])) };
      if (newKind === 'tournament' && value.proposedFeeCents !== data.proposedFeeCents)
        value.feeApproved = false;
      const result = await api(
        row ? 'save' : 'create',
        row
          ? { id: row.id, revision: row.revision, data: value, order: Number(order.value) }
          : {
              kind: newKind,
              ...(newKind !== 'edition' ? { editionId } : {}),
              ...(!['edition', 'tournament'].includes(newKind) && scopedTournament
                ? { tournamentId: scopedTournament }
                : {}),
              ...(keyInput ? { key: keyInput.value } : {}),
              data: value,
            },
      );
      markSaved(form);
      if (newKind === 'edition' && !row) location.assign(`?editionId=${result.id}&id=${result.id}`);
      else {
        await edit(result);
        await list();
        report('success', label('Brouillon enregistré.', 'Draft saved.'));
      }
    } catch (e) {
      notify(e);
    } finally {
      unlock();
      form.inert = false;
      save.disabled = false;
      save.removeAttribute('aria-busy');
    }
  });
  target.append(form);
  guardForm(form);
  if (row) {
    const controls = el('div');
    controls.className = 'button-row';
    for (const action of [
      'publish',
      'withdraw',
      ...(row.kind === 'edition' ? ['archive'] : []),
      ...(row.kind === 'edition' ? [] : ['delete']),
    ])
      controls.append(
        button(
          (
            {
              publish: label('Publier', 'Publish'),
              withdraw: label('Masquer', 'Hide'),
              archive: label('Archiver', 'Archive'),
              delete: label('Supprimer', 'Delete'),
            } as Record<string, string>
          )[action],
          async () => {
            if (
              action === 'delete' &&
              !confirm(label('Supprimer ce contenu ?', 'Delete this content?'))
            )
              return;
            if (!allowDiscard(target)) return;
            const r = await api('transition', { id: row.id, revision: row.revision, action });
            markSaved(form);
            if (action === 'delete') {
              target.replaceChildren();
              await list();
            } else {
              await edit(r);
              await list();
            }
          },
        ),
      );
    controls.append(
      link(
        label('Prévisualiser le brouillon', 'Preview draft'),
        `/${document.documentElement.lang}/preview/${row.id}/`,
      ),
    );
    if (row.kind === 'edition')
      controls.append(
        button(label('Mettre cette édition en avant', 'Feature this edition'), async () => {
          await api('feature', { id: row.id });
          if (feedback)
            feedback.textContent = label(
              'Édition mise en avant. Les emails conservent leur routage.',
              'Edition featured. Email routing is preserved.',
            );
        }),
      );
    target.prepend(controls);
    if (row.review?.length) {
      const review = el('fieldset');
      review.append(
        el(
          'legend',
          label('Révision obligatoire après duplication', 'Required review after duplication'),
        ),
      );
      const checks = row.review.map((key: string) => {
        const input = textInput('', 'checkbox');
        review.append(
          inputLabel(
            (
              {
                dates: label('Dates et heures', 'Dates and times'),
                prices: label('Tarifs', 'Pricing'),
                quotas: label('Quotas des tournois', 'Tournament quotas'),
                sponsors: label('Sponsors', 'Sponsors'),
                registration: label('Périodes d’inscription', 'Registration periods'),
                identity: label('Affiches et identité', 'Posters and identity'),
              } as Record<string, string>
            )[key] || key,
            input,
          ),
        );
        return input;
      });
      review.append(
        button(
          label(
            'Confirmer la révision de tous ces éléments',
            'Confirm review of all these settings',
          ),
          async () => {
            if (checks.some((c: HTMLInputElement) => !c.checked))
              throw Error(
                label('Cochez chaque élément après révision.', 'Review and check each item.'),
              );
            await edit(
              await api('transition', { id: row.id, revision: row.revision, action: 'review' }),
            );
          },
        ),
      );
      target.prepend(review);
    }
    if (row.kind === 'edition' && context.canCreate) duplicateEditor(row, target);
    if (row.kind === 'tournament') {
      target.append(
        button(label('Construire le formulaire d’inscription', 'Build registration form'), () =>
          formBuilder(row.id, target),
        ),
      );
      target.append(
        link(
          label('Attribuer les responsables dans Permissions', 'Assign organisers in Permissions'),
          `/${document.documentElement.lang}/admin/?editionId=${editionId}`,
        ),
      );
    }
  }
  target.scrollIntoView({ behavior: 'instant', block: 'start' });
}
function duplicateEditor(row: any, target: Element) {
  const details = el('details');
  details.append(el('summary', label('Dupliquer cette édition', 'Duplicate this edition')));
  const form = el('form');
  form.className = 'admin-form';
  const name = textInput(''),
    slug = textInput(''),
    year = textInput(new Date().getFullYear() + 1, 'number');
  form.append(
    inputLabel(label('Nouveau nom', 'New name'), name),
    inputLabel(label('Nouveau slug', 'New slug'), slug),
    inputLabel(label('Année', 'Year'), year),
  );
  const options = [
    'general',
    'identity',
    'tournaments',
    'forms',
    'rules',
    'practical',
    'faq',
    'schedule',
    'catering',
  ].map((v, i) => {
    const c = textInput('', 'checkbox');
    form.append(
      inputLabel(
        [
          label('Informations générales', 'General information'),
          label('Identité visuelle', 'Visual identity'),
          label('Tournois', 'Tournaments'),
          label('Formulaires', 'Forms'),
          label('Règlements', 'Rules'),
          label('Informations pratiques', 'Practical information'),
          'FAQ',
          label('Structure du programme', 'Schedule structure'),
          label(
            'Menu restauration (structure sans photos)',
            'Catering menu (structure without photos)',
          ),
        ][i],
        c,
      ),
    );
    return { v, c };
  });
  const b = el('button', label('Créer la copie en brouillon', 'Create draft copy'));
  b.className = 'button';
  form.append(b);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('duplicate', {
        sourceId: row.id,
        name: name.value,
        slug: slug.value,
        year: Number(year.value),
        include: options.filter((o) => o.c.checked).map((o) => o.v),
      });
      location.assign(`?editionId=${r.id}&id=${r.id}`);
    } catch (e) {
      notify(e);
    }
  });
  details.append(form);
  target.append(details);
}
async function list() {
  const box = root!.querySelector('[data-cms-list]')!;
  if (section === 'general') {
    box.replaceChildren();
    return;
  }
  if (section === 'media') {
    await mediaLibrary();
    return;
  }
  const editionRows =
    section === 'editions'
      ? (
          await Promise.all(
            context.editions.map((e: any) => api('resource', undefined, { id: e.id })),
          )
        ).filter(
          (row: any) =>
            (!state || row.state === state) &&
            (!search || JSON.stringify(row.draft).toLowerCase().includes(search.toLowerCase())),
        )
      : [];
  const result =
    section === 'editions'
      ? { rows: editionRows.slice((page - 1) * 20, page * 20), total: editionRows.length }
      : await api('list', undefined, {
          editionId,
          kind,
          page: String(page),
          q: search,
          ...(section === 'faq' ? { keys: 'faq,reglements' } : {}),
          ...(scopedTournament ? { tournamentId: scopedTournament } : {}),
          ...(state ? { state } : {}),
        });
  box.replaceChildren();
  if (!result.rows.length) {
    box.append(
      el('p', label('Aucun contenu pour ces filtres.', 'No content matches these filters.')),
    );
    return;
  }
  const wrap = el('div');
  wrap.className = 'table-wrap';
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', label('Contenus', 'Content'));
  const table = el('table'),
    thead = el('thead'),
    tr = el('tr');
  [
    label('Titre', 'Title'),
    label('État', 'Status'),
    label('Traductions', 'Translations'),
    label('Actions', 'Actions'),
  ].forEach((v) => tr.append(el('th', v)));
  thead.append(tr);
  table.append(thead);
  const body = el('tbody');
  for (const row of result.rows) {
    const tr = el('tr');
    tr.append(
      el(
        'td',
        row.draft.name ||
          row.draft.title?.[document.documentElement.lang] ||
          row.draft.title?.fr ||
          row.key,
      ),
      el(
        'td',
        (
          {
            draft: label('Brouillon', 'Draft'),
            published: label('Publié', 'Published'),
            archived: label('Archivé', 'Archived'),
          } as Record<string, string>
        )[row.state] || row.state,
      ),
      el(
        'td',
        row.missing?.length ? label('EN manquant', 'EN missing') : label('Complètes', 'Complete'),
      ),
    );
    const actions = el('td');
    actions.append(
      button(
        row.deletedAt ? label('Restaurer', 'Restore') : label('Modifier', 'Edit'),
        async () => {
          if (row.deletedAt) {
            await api('transition', { id: row.id, revision: row.revision, action: 'restore' });
            await list();
            return;
          }
          history.replaceState(null, '', `?editionId=${row.editionId}&id=${row.id}`);
          editionId = row.editionId;
          await edit(row);
        },
      ),
    );
    tr.append(actions);
    body.append(tr);
  }
  table.append(body);
  wrap.append(table);
  box.append(wrap);
  {
    const pager = el('div');
    pager.className = 'button-row';
    pager.append(
      button(label('Précédent', 'Previous'), () => {
        if (page > 1) {
          page--;
          return list();
        }
      }),
      el('span', `${page} / ${Math.max(1, Math.ceil(result.total / 20))}`),
      button(label('Suivant', 'Next'), () => {
        if (page * 20 < result.total) {
          page++;
          return list();
        }
      }),
    );
    box.append(pager);
  }
}
async function mediaLibrary() {
  const target = root!.querySelector('[data-cms-list]')!;
  target.replaceChildren();
  await loadMedia();
  const form = el('form');
  form.className = 'admin-form';
  const file = textInput('', 'file');
  file.accept = '.png,.jpg,.jpeg,.webp,.svg,.pdf';
  file.required = true;
  const fr = textInput(''),
    en = textInput(''),
    category = select(
      ['poster', 'logo', 'photo', 'illustration', 'document', 'rules', 'proof'].map((v) => ({
        value: v,
        label: (
          {
            poster: label('Affiche', 'Poster'),
            logo: 'Logo',
            photo: 'Photo',
            illustration: 'Illustration',
            document: 'PDF',
            rules: label('Règlement', 'Rules'),
            proof: label('Preuve d’autorisation privée', 'Private permission proof'),
          } as Record<string, string>
        )[v],
      })),
    );
  form.append(
    inputLabel(label('Fichier (10 Mo maximum)', 'File (maximum 10 MB)'), file),
    inputLabel(label('Texte alternatif FR', 'Alternative text FR'), fr),
    inputLabel(label('Texte alternatif EN', 'Alternative text EN'), en),
    inputLabel(label('Catégorie', 'Category'), category),
  );
  const submit = el('button', label('Téléverser en privé', 'Upload privately'));
  submit.className = 'button';
  form.append(submit);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const payload = new FormData();
      if (!file.files?.[0]) return;
      payload.set('file', file.files[0]);
      payload.set('altFr', fr.value);
      payload.set('altEn', en.value);
      payload.set('category', category.value);
      const r = await fetch(
        '/api/cms/media?' +
          new URLSearchParams({
            editionId,
            ...(scopedTournament ? { tournamentId: scopedTournament } : {}),
          }),
        { method: 'POST', body: payload },
      );
      const data = await r.json();
      if (!r.ok) throw Error(errors[data.code] || messages[data.code] || genericError());
      await mediaLibrary();
    } catch (e) {
      notify(e);
    } finally {
      submit.disabled = false;
    }
  });
  target.append(form);
  const grid = el('div');
  grid.className = 'info-grid';
  for (const m of media) {
    const panel = el('article');
    panel.className = 'info-card cms-media-card';
    const image = el('img');
    image.src = '/media/' + m.id + '?thumbnail=1';
    image.alt = m.alt.fr;
    image.width = 240;
    image.style.maxWidth = '100%';
    panel.append(
      image,
      el('p', m.alt.fr),
      el(
        'p',
        m.public
          ? label('Approuvé pour publication', 'Approved for publication')
          : label('Privé', 'Private'),
      ),
      link(label('Ouvrir le média', 'Open media'), '/media/' + m.id),
    );
    const rights = textInput(m.rightsReference || ''),
      publicCheck = textInput('', 'checkbox');
    publicCheck.checked = m.public;
    const altFr = textInput(m.alt.fr),
      altEn = textInput(m.alt.en || '');
    const proof = select(
      [
        { value: '', label: label('Aucune preuve jointe', 'No attached proof') },
        ...media
          .filter((p) => p.category === 'proof' && !p.public)
          .map((p) => ({ value: p.id, label: p.alt.fr })),
      ],
      m.proofId || '',
    );
    panel.append(
      inputLabel(label('Texte alternatif FR', 'Alternative text FR'), altFr),
      inputLabel(label('Texte alternatif EN', 'Alternative text EN'), altEn),
      inputLabel(
        label('Référence d’autorisation (privée)', 'Permission reference (private)'),
        rights,
      ),
      inputLabel(label('Preuve privée', 'Private proof'), proof),
      inputLabel(label('Autoriser la publication', 'Allow publication'), publicCheck),
      button(label('Enregistrer les autorisations', 'Save publication permissions'), async () => {
        await api('media-publish', {
          id: m.id,
          alt: { fr: altFr.value, en: altEn.value },
          public: publicCheck.checked,
          rightsReference: rights.value,
          proofId: proof.value || null,
        });
        await mediaLibrary();
      }),
      button(label('Supprimer', 'Delete'), async () => {
        if (
          confirm(label('Supprimer ce média non référencé ?', 'Delete this unreferenced media?'))
        ) {
          await api('media-delete', { id: m.id });
          await mediaLibrary();
        }
      }),
    );
    grid.append(panel);
  }
  target.append(grid);
  const pager = el('div');
  pager.className = 'button-row';
  pager.append(
    button(label('Précédent', 'Previous'), () => {
      if (page > 1) {
        page--;
        return mediaLibrary();
      }
    }),
    el('span', `${page} / ${Math.max(1, Math.ceil(mediaTotal / 20))}`),
    button(label('Suivant', 'Next'), () => {
      if (page * 20 < mediaTotal) {
        page++;
        return mediaLibrary();
      }
    }),
  );
  target.append(pager);
}
async function formBuilder(tournamentId: string, parent: Element) {
  parent.querySelector('[data-form-builder]')?.remove();
  const versions = await api('forms', undefined, { tournamentId });
  let fields: any[] = structuredClone(versions[0]?.definition.fields || []);
  const box = el('section');
  box.dataset.formBuilder = '';
  box.append(
    el(
      'h2',
      label(
        'Formulaire d’inscription — définition uniquement',
        'Registration form — definition only',
      ),
    ),
    el(
      'p',
      label(
        'Aucune inscription n’est enregistrée. Les versions publiées sont conservées. Les mots de passe, secrets et données personnelles inutiles sont interdits.',
        'No registration is recorded. Published versions are preserved. Passwords, secrets and unnecessary personal data are forbidden.',
      ),
    ),
  );
  const versionSelect = select([
    { value: 'latest', label: label('Version de travail', 'Working version') },
    ...versions.map((v: any) => ({
      value: v.id,
      label: `${label('Version', 'Version')} ${v.version} · ${v.state}`,
    })),
  ]);
  box.append(inputLabel(label('Version', 'Version'), versionSelect));
  versionSelect.addEventListener('change', () => {
    fields = structuredClone(
      (versions.find((v: any) => v.id === versionSelect.value) || versions[0])?.definition.fields ||
        [],
    );
    render();
  });
  const body = el('div'),
    preview = el('fieldset');
  preview.disabled = true;
  preview.append(
    el('legend', label('Prévisualisation — saisie désactivée', 'Preview — input disabled')),
  );
  const getters: (() => any)[] = [];
  const snapshot = () => getters.forEach((get, i) => (fields[i] = get()));
  function render() {
    body.replaceChildren();
    getters.length = 0;
    fields.forEach((field: any, index: number) => {
      const panel = el('fieldset');
      panel.append(
        el('legend', `${index + 1}. ${field.label.fr || label('Nouveau champ', 'New field')}`),
      );
      const readers = new Map<string, () => any>();
      editorField(
        { key: 'label', fr: 'Libellé', en: 'Label', type: 'pair' },
        field.label,
        panel,
        readers,
      );
      editorField(
        { key: 'description', fr: 'Description', en: 'Description', type: 'pair' },
        field.description,
        panel,
        readers,
      );
      const types = [
          'short-text',
          'long-text',
          'number',
          'url',
          'select',
          'multi-select',
          'checkbox',
        ],
        type = select(
          types.map((v, i) => ({
            value: v,
            label: [
              label('Texte court', 'Short text'),
              label('Texte long', 'Long text'),
              label('Nombre', 'Number'),
              'URL',
              label('Liste déroulante', 'Select'),
              label('Sélection multiple', 'Multiple selection'),
              label('Case à cocher', 'Checkbox'),
            ][i],
          })),
          field.type,
        ),
        scope = select(
          [
            { value: 'individual', label: label('Individuel', 'Individual') },
            { value: 'collective', label: label('Collectif', 'Collective') },
          ],
          field.scope,
        ),
        required = textInput('', 'checkbox');
      required.checked = field.required;
      const purposes = ['game-id', 'rank', 'role', 'game-profile', 'preference', 'eligibility'],
        purpose = select(
          purposes.map((v, i) => ({
            value: v,
            label: [
              label('Identifiant de jeu', 'Game ID'),
              label('Rang', 'Rank'),
              label('Rôle en jeu', 'Game role'),
              label('Profil de jeu', 'Game profile'),
              label('Préférence', 'Preference'),
              label('Éligibilité', 'Eligibility'),
            ][i],
          })),
          field.purpose,
        );
      panel.append(
        inputLabel(label('Type', 'Type'), type),
        inputLabel(label('Périmètre', 'Scope'), scope),
        inputLabel(label('Finalité', 'Purpose'), purpose),
        inputLabel(label('Obligatoire', 'Required'), required),
      );
      const min = textInput(field.min ?? '', 'number'),
        max = textInput(field.max ?? '', 'number'),
        minLength = textInput(field.minLength ?? '', 'number'),
        maxLength = textInput(field.maxLength ?? '', 'number');
      const options = el('div');
      const optionRows: { id: string; fr: HTMLInputElement; en: HTMLInputElement }[] = [];
      for (const option of field.options || []) addOption(option);
      function addOption(option: any = { id: crypto.randomUUID(), label: { fr: '', en: '' } }) {
        const fr = textInput(option.label.fr),
          en = textInput(option.label.en);
        const row = el('div');
        row.append(inputLabel('FR', fr), inputLabel('EN', en));
        const value = { id: option.id, fr, en };
        optionRows.push(value);
        row.append(
          button(label('Retirer l’option', 'Remove option'), () => {
            optionRows.splice(optionRows.indexOf(value), 1);
            row.remove();
          }),
        );
        options.append(row);
      }
      const optionsBox = el('fieldset');
      optionsBox.append(
        el('legend', label('Options traduites', 'Translated options')),
        options,
        button(label('Ajouter une option', 'Add option'), () => addOption()),
      );
      const numbers = el('div'),
        lengths = el('div');
      numbers.append(
        inputLabel(label('Minimum', 'Minimum'), min),
        inputLabel(label('Maximum', 'Maximum'), max),
      );
      lengths.append(
        inputLabel(label('Longueur minimale', 'Minimum length'), minLength),
        inputLabel(label('Longueur maximale', 'Maximum length'), maxLength),
      );
      panel.append(numbers, lengths, optionsBox);
      const adapt = () => {
        numbers.hidden = type.value !== 'number';
        lengths.hidden = !['short-text', 'long-text'].includes(type.value);
        optionsBox.hidden = !type.value.includes('select');
      };
      type.addEventListener('change', adapt);
      adapt();
      panel.append(
        button(label('Monter', 'Move up'), () => {
          snapshot();
          if (index > 0) [fields[index - 1], fields[index]] = [fields[index], fields[index - 1]];
          render();
        }),
        button(label('Descendre', 'Move down'), () => {
          snapshot();
          if (index < fields.length - 1)
            [fields[index + 1], fields[index]] = [fields[index], fields[index + 1]];
          render();
        }),
        button(label('Supprimer le champ', 'Delete field'), () => {
          snapshot();
          fields.splice(index, 1);
          render();
        }),
      );
      body.append(panel);
      getters.push(() => ({
        id: field.id,
        type: type.value,
        label: readers.get('label')!(),
        description: readers.get('description')!(),
        scope: scope.value,
        purpose: purpose.value,
        required: required.checked,
        order: index,
        ...(type.value === 'number'
          ? {
              ...(min.value !== '' ? { min: Number(min.value) } : {}),
              ...(max.value !== '' ? { max: Number(max.value) } : {}),
            }
          : {}),
        ...(['short-text', 'long-text'].includes(type.value)
          ? {
              ...(minLength.value !== '' ? { minLength: Number(minLength.value) } : {}),
              ...(maxLength.value !== '' ? { maxLength: Number(maxLength.value) } : {}),
            }
          : {}),
        options: type.value.includes('select')
          ? optionRows.map((o) => ({ id: o.id, label: { fr: o.fr.value, en: o.en.value } }))
          : [],
      }));
    });
  }
  box.append(
    body,
    button(label('Ajouter un champ', 'Add field'), () => {
      snapshot();
      fields.push({
        id: crypto.randomUUID(),
        type: 'short-text',
        label: { fr: '', en: '' },
        description: { fr: '', en: '' },
        required: false,
        scope: 'individual',
        purpose: 'game-id',
        order: fields.length,
        options: [],
      });
      render();
    }),
    button(label('Prévisualiser', 'Preview'), () => {
      snapshot();
      preview.replaceChildren(
        el('legend', label('Prévisualisation sans collecte', 'Preview without data collection')),
      );
      for (const f of fields) {
        let input: HTMLElement;
        if (f.type.includes('select')) {
          input = select(
            f.options.map((o: any) => ({
              value: o.id,
              label: o.label[document.documentElement.lang] || o.label.fr,
            })),
          );
          if (f.type === 'multi-select') (input as HTMLSelectElement).multiple = true;
        } else if (f.type === 'long-text') input = el('textarea');
        else
          input = textInput(
            '',
            f.type === 'short-text' ? 'text' : f.type === 'checkbox' ? 'checkbox' : f.type,
          );
        preview.append(inputLabel(f.label[document.documentElement.lang] || f.label.fr, input));
      }
    }),
    preview,
    button(label('Enregistrer une version brouillon', 'Save draft version'), async () => {
      snapshot();
      const r = await api('form-save', { tournamentId, definition: { fields }, publish: false });
      if (feedback)
        feedback.textContent =
          label('Version brouillon enregistrée : ', 'Draft version saved: ') + r.version;
    }),
    button(label('Publier cette définition', 'Publish definition'), async () => {
      snapshot();
      const r = await api('form-save', { tournamentId, definition: { fields }, publish: true });
      if (feedback)
        feedback.textContent = label('Version publiée : ', 'Published version: ') + r.version;
      await formBuilder(tournamentId, parent);
    }),
  );
  parent.append(box);
  render();
  box.scrollIntoView({ block: 'start' });
}
async function start() {
  if (!root) return;
  context = await api('workspace');
  const ownTournament = context.rights.find(
    (r: any) => r.editionId === editionId && r.tournamentId && r.permission === 'tournament.manage',
  );
  if (!has('edition.manage')) scopedTournament = ownTournament?.tournamentId || '';
  const toolbar = root.querySelector('[data-cms-toolbar]')!;
  if (['schedule', 'announcements', 'media'].includes(section)) {
    const choices = [
      ...(has('edition.manage')
        ? [{ value: '', label: label('Édition / tous les tournois', 'Edition / all tournaments') }]
        : []),
      ...(context.tournaments || [])
        .filter((t: any) => t.editionId === editionId)
        .map((t: any) => ({ value: t.id, label: t.name })),
    ];
    const tournament = select(choices, scopedTournament);
    toolbar.append(inputLabel(label('Tournoi associé', 'Associated tournament'), tournament));
    tournament.addEventListener('change', () => {
      scopedTournament = tournament.value;
      page = 1;
      void list().catch(notify);
    });
  }

  if (section === 'media') {
    const query = textInput('', 'search'),
      visibility = select([
        { value: '', label: label('Toutes les visibilités', 'All visibilities') },
        { value: 'private', label: label('Privé', 'Private') },
        { value: 'public', label: label('Approuvé pour publication', 'Approved for publication') },
      ]),
      category = select([
        { value: '', label: label('Toutes les catégories', 'All categories') },
        ...['poster', 'logo', 'photo', 'illustration', 'document', 'rules', 'proof'].map(
          (value) => ({
            value,
            label: (
              {
                poster: label('Affiche', 'Poster'),
                logo: 'Logo',
                photo: 'Photo',
                illustration: 'Illustration',
                document: 'PDF',
                rules: label('Règlement', 'Rules'),
                proof: label('Preuve privée', 'Private proof'),
              } as Record<string, string>
            )[value],
          }),
        ),
      ]);
    toolbar.append(
      inputLabel(label('Rechercher', 'Search'), query),
      inputLabel(label('Visibilité', 'Visibility'), visibility),
      inputLabel(label('Catégorie', 'Category'), category),
      button(label('Filtrer', 'Filter'), () => {
        search = query.value;
        mediaCategory = category.value;
        mediaVisibility = visibility.value;
        page = 1;
        return mediaLibrary();
      }),
    );
  }
  if (['sponsors', 'announcements'].includes(section)) {
    const choice = select(
      (section === 'sponsors' ? ['sponsor', 'sponsor-tier'] : ['announcement', 'result']).map(
        (v) => ({
          value: v,
          label: (
            {
              sponsor: label('Sponsors', 'Sponsors'),
              'sponsor-tier': label('Niveaux de sponsoring', 'Sponsorship tiers'),
              announcement: label('Annonces', 'Announcements'),
              result: label('Résultats', 'Results'),
            } as Record<string, string>
          )[v],
        }),
      ),
      kind,
    );
    toolbar.append(inputLabel(label('Type de contenu', 'Content type'), choice));
    choice.addEventListener('change', () => {
      kind = choice.value;
      page = 1;
      void list().catch(notify);
    });
  }
  if (!['general', 'media'].includes(section)) {
    const q = textInput('', 'search'),
      status = select([
        { value: '', label: label('Tous les états', 'All states') },
        { value: 'draft', label: label('Brouillons', 'Drafts') },
        { value: 'published', label: label('Publiés', 'Published') },
        { value: 'archived', label: label('Archivés', 'Archived') },
        { value: 'deleted', label: label('Supprimés', 'Deleted') },
      ]);
    toolbar.append(
      inputLabel(label('Rechercher', 'Search'), q),
      inputLabel(label('État', 'State'), status),
      button(label('Filtrer', 'Filter'), () => {
        search = q.value;
        state = status.value;
        page = 1;
        return list();
      }),
    );
    if (
      section === 'editions'
        ? context.canCreate
        : kind === 'tournament'
          ? has('edition.manage')
          : has('content.manage', scopedTournament)
    )
      toolbar.append(button(label('Créer', 'Create'), () => edit(undefined, kind), false));
  }
  if (section === 'general') await edit(await api('resource', undefined, { id: editionId }));
  else {
    await list();
    const id = new URLSearchParams(location.search).get('id');
    if (id) await edit(await api('resource', undefined, { id }));
  }
}
void start().catch(notify);
