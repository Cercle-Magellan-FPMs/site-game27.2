import {
  foodRequest,
  foodError,
  text,
  el,
  label,
  input,
  pair,
  select,
  number,
} from './catering-common';
import { guardForm, markSaved, allowDiscard, setFeedback } from './form-feedback';
import { mediaPicker } from './cms-media-picker';
import {
  cateringConfig,
  foodCategory,
  foodProduct,
  foodSlot,
  type FoodProduct,
} from '../server/catering/model';
type Row = {
  id: string;
  revision: number;
  draft: any;
  published: any;
  archivedAt?: string | null;
  publishedVersion?: number;
};
const root = document.querySelector<HTMLElement>('[data-food-admin]');
if (root) {
  let seed = JSON.parse(root.dataset.seed || '{}'),
    section = 'configuration';
  const editor = root.querySelector<HTMLElement>('[data-food-editor]')!,
    tabs = root.querySelector<HTMLElement>('[data-food-tabs]')!,
    feedback = root.querySelector<HTMLElement>('[data-food-feedback]')!;
  const l = (value: { fr?: string; en?: string }) =>
    value[document.documentElement.lang === 'en' ? 'en' : 'fr'] ||
    value.fr ||
    text('Sans titre', 'Untitled');
  const notify = (form: HTMLFormElement) =>
    form.dispatchEvent(new Event('input', { bubbles: true }));
  const add = (container: HTMLElement, title: string, value: unknown, type = 'text') => {
    const control = input(value, type);
    container.append(label(title, control));
    return control;
  };
  const pick = (
    container: HTMLElement,
    title: string,
    value: string,
    values: [string, string][],
  ) => {
    const control = select(value, values);
    container.append(label(title, control));
    return control;
  };
  function canLeave() {
    const form = editor.querySelector<HTMLFormElement>('form');
    if (Number(form?.dataset.mediaBusy || 0) > 0) {
      setFeedback(
        feedback,
        'error',
        text('Attendez la fin du téléversement.', 'Wait for the upload to finish.'),
      );
      return false;
    }
    return allowDiscard(editor);
  }
  function redrawTabs() {
    tabs.replaceChildren();
    for (const [key, title] of [
      ['configuration', text('Paramètres', 'Settings')],
      ['categories', text('Catégories', 'Categories')],
      ['products', text('Produits', 'Products')],
      ['slots', text('Créneaux', 'Slots')],
    ]) {
      const b = el('button', title);
      b.type = 'button';
      b.className = 'button small outline';
      b.setAttribute('aria-pressed', String(section === key));
      b.addEventListener('click', () => {
        if (canLeave()) {
          section = key;
          redrawTabs();
          render();
        }
      });
      tabs.append(b);
    }
  }
  async function refresh() {
    const [catalogue, config] = await Promise.all([
      foodRequest('catalogue?editionId=' + seed.editionId),
      foodRequest('configuration?editionId=' + seed.editionId),
    ]);
    seed = { ...seed, ...catalogue, ...config };
  }
  function render(id?: string) {
    editor.replaceChildren();
    let old: Row | undefined;
    if (section !== 'configuration') {
      const rows = seed[section] as Row[],
        chooser = select(id || '', [
          ['', text('Créer un nouvel élément', 'Create a new item')],
          ...rows.map((r): [string, string] => [
            r.id,
            l(
              (section === 'slots' ? (r as any).data : r.draft).title ||
                (r as any).data?.label ||
                {},
            ) + (r.archivedAt ? text(' — archivé', ' — archived') : ''),
          ]),
        ]);
      chooser.setAttribute('aria-label', text('Élément à modifier', 'Item to edit'));
      chooser.addEventListener('change', () => {
        if (canLeave()) render(chooser.value);
        else chooser.value = id || '';
      });
      editor.append(label(text('Élément à modifier', 'Item to edit'), chooser));
      old = rows.find((r) => r.id === id);
    }
    const form = el('form');
    form.className = 'admin-form food-editor';
    const body = el('div');
    body.className = 'food-fields';
    form.append(body);
    editor.append(form);
    let read: () => unknown;
    if (section === 'configuration') {
      const d = seed.config.draft;
      body.append(
        el(
          'p',
          text('Verrous opérateur : ', 'Operator gates: ') +
            Object.entries(seed.gates)
              .map(([k, v]) => k + ' ' + (v ? text('actif', 'enabled') : text('fermé', 'closed')))
              .join(' · '),
        ),
      );
      const menu = add(body, text('Menu publié', 'Menu published'), d.menuPublished, 'checkbox'),
        reservations = add(
          body,
          text('Réservations autorisées par l’édition', 'Edition permits reservations'),
          d.reservationsEnabled,
          'checkbox',
        ),
        kitchen = add(
          body,
          text('Cuisine autorisée par l’édition', 'Edition permits kitchen'),
          d.kitchenEnabled,
          'checkbox',
        );
      const eligibility = pick(body, text('Éligibilité', 'Eligibility'), d.eligibility, [
        [
          'accepted-event-registration',
          text('Inscription GAME acceptée', 'Accepted GAME registration'),
        ],
        ['verified-account', text('Compte vérifié', 'Verified account')],
      ]);
      const currency = add(
          body,
          text('Devise des prix indicatifs', 'Indicative price currency'),
          d.currency,
        ),
        lead = add(
          body,
          text('Délai minimum (minutes)', 'Minimum lead time (minutes)'),
          d.minLeadMinutes,
          'number',
        ),
        modify = add(
          body,
          text('Délai de modification (minutes)', 'Change lead time (minutes)'),
          d.modifyLeadMinutes,
          'number',
        ),
        cancel = add(
          body,
          text('Délai d’annulation (minutes)', 'Cancellation lead time (minutes)'),
          d.cancelLeadMinutes,
          'number',
        ),
        cutoff = add(
          body,
          text('Date limite globale (date et fuseau ISO)', 'Global cutoff (ISO date and timezone)'),
          d.cutoffAt || '',
        );
      const terms = pair(
        body,
        text('Conditions de réservation', 'Reservation terms'),
        d.terms,
        true,
      );
      read = () =>
        cateringConfig.parse({
          menuPublished: menu.checked,
          reservationsEnabled: reservations.checked,
          kitchenEnabled: kitchen.checked,
          eligibility: eligibility.value,
          currency: currency.value.trim(),
          minLeadMinutes: number(lead),
          modifyLeadMinutes: number(modify),
          cancelLeadMinutes: number(cancel),
          cutoffAt: cutoff.value.trim() || null,
          terms: terms(),
        });
    } else if (section === 'categories') {
      const d = old?.draft || foodCategory.parse({ title: { fr: '', en: '' } }),
        title = pair(body, text('Titre', 'Title'), d.title),
        description = pair(body, text('Description', 'Description'), d.description, true),
        order = add(body, text('Ordre', 'Order'), d.order, 'number');
      read = () =>
        foodCategory.parse({ title: title(), description: description(), order: number(order) });
    } else if (section === 'slots') {
      const d = (old as any)?.data || {
        label: { fr: '', en: '' },
        startsAt: '',
        endsAt: '',
        status: 'draft',
        capacityMode: 'unconfigured',
        capacityOrders: null,
        capacityPortions: null,
        minLeadMinutes: 0,
        cutoffAt: null,
        room: { fr: '', en: '' },
        closedReason: { fr: '', en: '' },
      };
      const title = pair(body, text('Libellé du créneau', 'Slot label'), d.label),
        start = add(
          body,
          text('Début (date et fuseau ISO)', 'Start (ISO date and timezone)'),
          d.startsAt,
        ),
        end = add(body, text('Fin (date et fuseau ISO)', 'End (ISO date and timezone)'), d.endsAt),
        status = pick(body, text('État', 'Status'), d.status, [
          ['draft', text('Brouillon', 'Draft')],
          ['open', text('Ouvert', 'Open')],
          ['closed', text('Fermé', 'Closed')],
        ]),
        mode = pick(body, text('Capacité', 'Capacity'), d.capacityMode, [
          ['unconfigured', text('À configurer', 'Unconfigured')],
          ['limited', text('Limitée', 'Limited')],
          ['unlimited', text('Sans limite explicite', 'Explicitly unlimited')],
        ]),
        orders = add(
          body,
          text('Capacité commandes (vide : aucune limite)', 'Order capacity (empty: no limit)'),
          d.capacityOrders,
          'number',
        ),
        portions = add(
          body,
          text('Capacité portions (vide : aucune limite)', 'Portion capacity (empty: no limit)'),
          d.capacityPortions,
          'number',
        ),
        lead = add(
          body,
          text('Délai minimum (minutes)', 'Minimum lead time (minutes)'),
          d.minLeadMinutes,
          'number',
        ),
        cutoff = add(
          body,
          text('Date limite (date et fuseau ISO)', 'Cutoff (ISO date and timezone)'),
          d.cutoffAt || '',
        ),
        room = pair(body, text('Lieu', 'Location'), d.room),
        reason = pair(body, text('Raison de fermeture', 'Closure reason'), d.closedReason, true);
      read = () =>
        foodSlot.parse({
          label: title(),
          startsAt: start.value.trim(),
          endsAt: end.value.trim(),
          status: status.value,
          capacityMode: mode.value,
          capacityOrders: number(orders),
          capacityPortions: number(portions),
          minLeadMinutes: number(lead),
          cutoffAt: cutoff.value.trim() || null,
          room: room(),
          closedReason: reason(),
        });
    } else {
      const d: FoodProduct = old?.draft || foodProduct.parse({ title: { fr: '', en: '' } }),
        title = pair(body, text('Nom du produit', 'Product name'), d.title),
        description = pair(body, text('Description', 'Description'), d.description, true);
      const category = pick(body, text('Catégorie', 'Category'), d.categoryId || '', [
        ['', text('Sans catégorie', 'No category')],
        ...seed.categories
          .filter((c: Row) => !c.archivedAt)
          .map((c: Row): [string, string] => [c.id, l(c.draft.title)]),
      ]);
      let photoId = d.photoId;
      if (old) {
        const mediaBox = el('div');
        body.append(mediaBox);
        foodRequest('media?editionId=' + seed.editionId + '&productId=' + old.id)
          .then((choices) => {
            if (!mediaBox.isConnected) return;
            const picker = mediaPicker({
              title: text('Photo du produit', 'Product photo'),
              value: photoId ? '/media/' + photoId : '',
              editionId: seed.editionId,
              document: false,
              category: 'food',
              choices,
              canUpload: true,
              uploadUrl:
                '/api/catering/media?editionId=' + seed.editionId + '&productId=' + old!.id,
              onUpload: (media) => {
                choices.push(media);
              },
            });
            mediaBox.append(picker.element);
            const rights = add(
              mediaBox,
              text('Référence des droits de la photo', 'Photo rights reference'),
              '',
            );
            const approve = el(
              'button',
              text(
                'Approuver la photo sélectionnée pour publication',
                'Approve selected photo for publication',
              ),
            );
            approve.type = 'button';
            approve.className = 'button small outline';
            const photoStatus = el('p');
            photoStatus.setAttribute('role', 'status');
            mediaBox.append(approve, photoStatus);
            approve.addEventListener('click', async () => {
              const selected = choices.find((m: any) => '/media/' + m.id === picker.read());
              if (!selected) return;
              if (!rights.value.trim()) {
                setFeedback(
                  photoStatus,
                  'error',
                  text('Indiquez les droits de publication.', 'Enter publication rights.'),
                );
                return;
              }
              approve.disabled = true;
              setFeedback(photoStatus, 'pending', text('Approbation…', 'Approving…'));
              try {
                const response = await fetch('/api/cms/media-publish', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    id: selected.id,
                    alt: selected.alt,
                    public: true,
                    rightsReference: rights.value.trim(),
                  }),
                });
                const result = await response.json();
                if (!response.ok) throw Error(result.code);
                setFeedback(
                  photoStatus,
                  'success',
                  text(
                    'Photo approuvée. Le produit reste à publier.',
                    'Photo approved. The product still needs publication.',
                  ),
                );
              } catch (e) {
                setFeedback(photoStatus, 'error', foodError(e));
              } finally {
                approve.disabled = false;
              }
            });

            picker.element.addEventListener('input', () => {
              photoId = picker.read().match(/^\/media\/([0-9a-f-]{36})$/)?.[1] || null;
              notify(form);
            });
          })
          .catch((e) => mediaBox.append(el('p', foodError(e))));
      } else
        body.append(
          el(
            'p',
            text(
              'Enregistrez le brouillon pour ajouter une photo.',
              'Save the draft before adding a photo.',
            ),
          ),
        );
      const price = add(
          body,
          text(
            'Prix indicatif en centimes (vide : inconnu, 0 : gratuit)',
            'Indicative cents (empty: unknown, 0: free)',
          ),
          d.indicativePriceCents,
          'number',
        ),
        currency = add(body, text('Devise', 'Currency'), d.currency),
        stockMode = pick(body, text('Gestion du stock', 'Stock mode'), d.stockMode, [
          ['unconfigured', text('À configurer', 'Unconfigured')],
          ['limited', text('Limité', 'Limited')],
          ['unlimited', text('Sans limite explicite', 'Explicitly unlimited')],
        ]),
        stock = add(body, text('Stock total', 'Total stock'), d.stockTotal, 'number'),
        max = add(
          body,
          text('Maximum par personne (facultatif)', 'Per-person maximum (optional)'),
          d.maxPerUser,
          'number',
        ),
        portions = add(
          body,
          text('Portions par unité', 'Portions per unit'),
          d.portionsPerUnit,
          'number',
        ),
        available = add(
          body,
          text('Disponible à la réservation', 'Available for reservation'),
          d.available,
          'checkbox',
        ),
        allSlots = add(
          body,
          text(
            'Disponible sur tous les créneaux, y compris futurs',
            'Available in every slot, including future slots',
          ),
          d.allSlots,
          'checkbox',
        );
      const chosenSlots = el('fieldset');
      chosenSlots.append(el('legend', text('Créneaux autorisés', 'Allowed slots')));
      const slotFields = seed.slots.map((s: any) => {
        const checkbox = add(chosenSlots, l(s.data.label), d.slotIds.includes(s.id), 'checkbox');
        return { id: s.id, checkbox };
      });
      body.append(chosenSlots);
      const from = add(
          body,
          text('Disponible à partir de (ISO, facultatif)', 'Available from (ISO, optional)'),
          d.availableFrom || '',
        ),
        until = add(
          body,
          text('Disponible jusqu’à (ISO, facultatif)', 'Available until (ISO, optional)'),
          d.availableUntil || '',
        ),
        order = add(body, text('Ordre', 'Order'), d.order, 'number');
      const allergens = el('fieldset');
      allergens.append(el('legend', text('Allergènes vérifiés', 'Verified allergens')));
      const allergenReaders: (() => { fr: string; en: string })[] = [];
      const newAllergen = (value = { fr: '', en: '' }) => {
        allergenReaders.push(pair(allergens, text('Allergène', 'Allergen'), value));
        notify(form);
      };
      d.allergens.forEach(newAllergen);
      const addAllergen = el('button', text('Ajouter un allergène', 'Add an allergen'));
      addAllergen.type = 'button';
      addAllergen.addEventListener('click', () => newAllergen());
      allergens.append(addAllergen);
      body.append(allergens);
      const confirmed = add(
        body,
        text(
          'J’ai revérifié les allergènes de cette recette, de ses variantes et options',
          'I reviewed allergens for this recipe, variants and options',
        ),
        false,
        'checkbox',
      );
      const variantBox = el('fieldset');
      variantBox.append(el('legend', text('Variantes', 'Variants')));
      const variantReaders: (() => FoodProduct['variants'][number])[] = [];
      const addVariant = (v: FoodProduct['variants'][number]) => {
        const box = el('fieldset');
        box.append(el('legend', text('Variante', 'Variant')));
        const title = pair(box, text('Libellé de variante', 'Variant label'), v.title),
          archived = add(box, text('Archivée', 'Archived'), v.archived, 'checkbox'),
          stock = add(
            box,
            text('Stock variante (vide : pool commun)', 'Variant stock (empty: shared pool)'),
            v.stockTotal,
            'number',
          ),
          mode = pick(box, text('Prix de variante', 'Variant price'), v.price.mode, [
            ['inherit', text('Prix du produit', 'Product price')],
            ['specified', text('Prix spécifique', 'Specific price')],
            ['unknown', text('Inconnu', 'Unknown')],
          ]),
          value = add(
            box,
            text('Centimes indicatifs', 'Indicative cents'),
            v.price.cents,
            'number',
          );
        variantBox.append(box);
        variantReaders.push(() => ({
          id: v.id,
          title: title(),
          archived: archived.checked,
          stockTotal: number(stock),
          price: { mode: mode.value as typeof v.price.mode, cents: number(value) },
        }));
        notify(form);
      };
      d.variants.forEach(addVariant);
      const newVariant = el('button', text('Ajouter une variante', 'Add a variant'));
      newVariant.type = 'button';
      newVariant.addEventListener('click', () =>
        addVariant({
          id: crypto.randomUUID(),
          title: { fr: '', en: '' },
          archived: false,
          stockTotal: null,
          price: { mode: 'inherit', cents: null },
        }),
      );
      variantBox.append(newVariant);
      body.append(variantBox);
      const groupBox = el('fieldset');
      groupBox.append(el('legend', text('Groupes d’options', 'Option groups')));
      const groupReaders: (() => FoodProduct['optionGroups'][number])[] = [];
      const removedGroups = new Set<string>();
      function addGroup(g: FoodProduct['optionGroups'][number]) {
        const box = el('fieldset');
        box.append(el('legend', text('Groupe d’options', 'Option group')));
        const title = pair(box, text('Libellé du groupe', 'Group label'), g.title),
          min = add(box, text('Choix minimum', 'Minimum choices'), g.minChoices, 'number'),
          max = add(box, text('Choix maximum', 'Maximum choices'), g.maxChoices, 'number'),
          choices = el('div'),
          readers: (() => FoodProduct['optionGroups'][number]['choices'][number])[] = [];
        function addChoice(c: FoodProduct['optionGroups'][number]['choices'][number]) {
          const cb = el('fieldset');
          cb.append(el('legend', text('Choix', 'Choice')));
          const title = pair(cb, text('Libellé du choix', 'Choice label'), c.title),
            archived = add(cb, text('Archivé', 'Archived'), c.archived, 'checkbox'),
            extra = add(
              cb,
              text(
                'Supplément indicatif en centimes (vide : inconnu)',
                'Indicative extra cents (empty: unknown)',
              ),
              c.extraIndicativeCents,
              'number',
            );
          readers.push(() => ({
            id: c.id,
            title: title(),
            archived: archived.checked,
            extraIndicativeCents: number(extra),
          }));
          choices.append(cb);
          notify(form);
        }
        g.choices.forEach(addChoice);
        const addButton = el('button', text('Ajouter un choix', 'Add a choice'));
        addButton.type = 'button';
        addButton.addEventListener('click', () =>
          addChoice({
            id: crypto.randomUUID(),
            title: { fr: '', en: '' },
            archived: false,
            extraIndicativeCents: 0,
          }),
        );
        const removeGroup = el(
          'button',
          text('Retirer ce groupe du brouillon', 'Remove this group from draft'),
        );
        removeGroup.type = 'button';
        removeGroup.addEventListener('click', () => {
          removedGroups.add(g.id);
          box.remove();
          notify(form);
        });
        box.append(choices, addButton, removeGroup);
        groupBox.append(box);
        groupReaders.push(() => ({
          id: g.id,
          title: title(),
          minChoices: number(min)!,
          maxChoices: number(max)!,
          choices: readers.map((r) => r()),
        }));
        notify(form);
      }
      d.optionGroups.forEach(addGroup);
      const newGroup = el('button', text('Ajouter un groupe d’options', 'Add an option group'));
      newGroup.type = 'button';
      newGroup.addEventListener('click', () =>
        addGroup({
          id: crypto.randomUUID(),
          title: { fr: '', en: '' },
          minChoices: 0,
          maxChoices: 1,
          choices: [],
        }),
      );
      groupBox.append(newGroup);
      body.append(groupBox);
      read = () =>
        foodProduct.parse({
          title: title(),
          description: description(),
          categoryId: category.value || null,
          photoId,
          indicativePriceCents: number(price),
          currency: currency.value.trim(),
          stockMode: stockMode.value,
          stockTotal: number(stock),
          maxPerUser: number(max),
          portionsPerUnit: number(portions),
          available: available.checked,
          allSlots: allSlots.checked,
          slotIds: slotFields.filter((s: any) => s.checkbox.checked).map((s: any) => s.id),
          availableFrom: from.value.trim() || null,
          availableUntil: until.value.trim() || null,
          order: number(order),
          allergens: allergenReaders.map((r) => r()).filter((p) => p.fr || p.en),
          allergensConfirmed: confirmed.checked,
          variants: variantReaders.map((r) => r()),
          optionGroups: groupReaders.map((r) => r()).filter((g) => !removedGroups.has(g.id)),
        });
    }
    let archived: HTMLInputElement | undefined;
    if (section === 'products' || section === 'categories')
      archived = add(
        body,
        text(
          'Archiver (masquer du menu, conserver l’historique)',
          'Archive (hide from menu, retain history)',
        ),
        !!old?.archivedAt,
        'checkbox',
      );
    const status = el('p');
    status.setAttribute('role', 'status');
    const actions = el('div');
    actions.className = 'food-actions';
    const save = el(
      'button',
      section === 'slots'
        ? text('Enregistrer le créneau', 'Save slot')
        : text('Enregistrer le brouillon', 'Save draft'),
    );
    save.type = 'submit';
    save.value = 'draft';
    save.className = 'button';
    actions.append(save);
    if (section !== 'slots') {
      const publish = el('button', text('Enregistrer et publier', 'Save and publish'));
      publish.type = 'submit';
      publish.value = 'publish';
      publish.className = 'button outline';
      actions.append(publish);
    }
    const reload = el('button', text('Recharger depuis le serveur', 'Reload from server'));
    reload.type = 'button';
    reload.className = 'button outline';
    reload.addEventListener('click', async () => {
      if (!canLeave()) return;
      try {
        await refresh();
        render(id);
      } catch (e) {
        setFeedback(status, 'error', foodError(e));
      }
    });
    actions.append(reload);
    form.append(status, actions);
    guardForm(form);
    let pending = false;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (pending) return;
      if (form.dataset.mediaBusy && Number(form.dataset.mediaBusy) > 0) {
        setFeedback(
          status,
          'error',
          text('Attendez la fin du téléversement.', 'Wait for the upload to finish.'),
        );
        return;
      }
      try {
        const data = read(),
          publish = (event.submitter as HTMLButtonElement)?.value === 'publish';
        if (
          publish &&
          !window.confirm(
            text('Publier cette version du contenu ?', 'Publish this version of the content?'),
          )
        )
          return;
        const action =
          section === 'configuration'
            ? 'configuration'
            : section === 'categories'
              ? 'category'
              : section === 'slots'
                ? 'slot'
                : 'product';
        const payload =
          section === 'configuration'
            ? { editionId: seed.editionId, revision: seed.config.revision, data, publish }
            : {
                editionId: seed.editionId,
                ...(old ? { id: old.id, revision: old.revision } : {}),
                data,
                ...(section === 'slots' ? {} : { publish, archived: archived?.checked || false }),
              };
        pending = true;
        tabs.inert = true;
        for (const child of editor.children)
          if (child !== form) (child as HTMLElement).inert = true;
        body.inert = true;
        actions.inert = true;
        form.setAttribute('aria-busy', 'true');
        setFeedback(status, 'pending', text('Enregistrement…', 'Saving…'));
        const row = await foodRequest(action, payload);
        markSaved(form);
        setFeedback(feedback, 'success', text('Contenu enregistré.', 'Content saved.'));
        await refresh();
        render(row.id);
      } catch (error) {
        setFeedback(status, 'error', foodError(error));
      } finally {
        pending = false;
        tabs.inert = false;
        for (const child of editor.children)
          if (child !== form) (child as HTMLElement).inert = false;
        body.inert = false;
        actions.inert = false;
        form.removeAttribute('aria-busy');
      }
    });
  }
  redrawTabs();
  render();
}
