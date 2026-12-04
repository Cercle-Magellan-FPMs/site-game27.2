import { configuredFoodPrice } from '../server/catering/model';
import {
  foodRequest,
  foodError,
  text,
  el,
  label,
  input,
  select,
  number,
  foodState,
  localDate,
} from './catering-common';
import { setFeedback, guardForm, markSaved, allowDiscard } from './form-feedback';
type Line = {
  productId: string;
  productVersion: number;
  variantId: string | null;
  optionIds: string[];
  quantity: number;
  title: string;
};
const root = document.querySelector<HTMLElement>('[data-food-public]');
if (root) {
  const account = root.dataset.account === 'true',
    lang = document.documentElement.lang === 'en' ? 'en' : 'fr',
    name = (p: { fr: string; en: string }) => p[lang] || p.fr,
    feedback = root.querySelector<HTMLElement>('[data-food-feedback]')!,
    menu = root.querySelector<HTMLElement>('[data-food-menu]')!,
    cartBox = root.querySelector<HTMLElement>('[data-food-cart]')!,
    own = root.querySelector<HTMLElement>('[data-food-own]'),
    edition = root.querySelector<HTMLSelectElement>('[data-food-edition]')!,
    reload = root.querySelector<HTMLButtonElement>('[data-food-reload]')!;
  let editionId = root.dataset.editionId || '',
    data: any,
    cart: Line[] = [],
    editing: any,
    pending = false,
    idempotencyKey = crypto.randomUUID(),
    lastCommandKey = crypto.randomUUID();
  const price = (cents: number | null, currency: string) =>
    cents === null
      ? text('Prix indicatif à confirmer', 'Indicative price to confirm')
      : new Intl.NumberFormat(lang, { style: 'currency', currency }).format(cents / 100) +
        text(' indicatifs', ' indicative');
  function busy(value: boolean) {
    pending = value;
    menu.inert = value;
    cartBox.inert = value;
    if (own) own.inert = value;
    edition.disabled = value;
    reload.disabled = value;
    root!.setAttribute('aria-busy', String(value));
  }
  async function load() {
    if (pending || !editionId) return;
    busy(true);
    setFeedback(feedback, 'pending', text('Chargement du menu…', 'Loading menu…'));
    try {
      data = await foodRequest('menu?editionId=' + editionId);
      renderMenu();
      renderCart();
      await loadOrders();
      setFeedback(feedback, 'success', text('Informations actualisées.', 'Information refreshed.'));
    } catch (e) {
      setFeedback(feedback, 'error', foodError(e));
    } finally {
      busy(false);
    }
  }
  edition.addEventListener('change', () => {
    if (!allowDiscard(cartBox)) {
      edition.value = editionId;
      return;
    }
    editionId = edition.value;
    cartBox.replaceChildren();
    cart = [];
    editing = undefined;
    idempotencyKey = crypto.randomUUID();
    void load();
  });
  reload.addEventListener('click', () => {
    if (allowDiscard(cartBox)) void load();
  });
  function renderMenu() {
    menu.replaceChildren(el('h2', text('Menu', 'Menu')));
    if (data.closed) {
      menu.append(
        el(
          'p',
          text(
            'Le menu n’est pas encore publié. Aucune réservation n’est ouverte.',
            'The menu is not published yet. Reservations are closed.',
          ),
        ),
      );
      return;
    }
    if (data.config?.terms?.[lang]) menu.append(el('p', data.config.terms[lang]));
    if (!data.reservationsOpen)
      menu.append(
        el(
          'p',
          text(
            'Le menu est consultable ; les réservations sont fermées.',
            'You can browse the menu; reservations are closed.',
          ),
        ),
      );
    if (!data.products.length)
      menu.append(
        el(
          'p',
          text(
            'Aucun produit publié pour cette édition.',
            'No published product for this edition.',
          ),
        ),
      );
    for (const product of data.products) {
      const card = el('article');
      card.className = 'card food-product';
      card.append(el('h3', name(product.title)));
      const category = data.categories.find((c: any) => c.id === product.categoryId);
      if (category) card.append(el('p', name(category.title)));
      if (product.photoId) {
        const image = el('img');
        image.src = '/media/' + product.photoId + '?thumbnail=1';
        image.alt = name(product.title);
        image.width = 320;
        image.height = 220;
        image.loading = 'lazy';
        card.append(image);
      }
      if (name(product.description)) card.append(el('p', name(product.description)));
      card.append(
        el('p', price(product.indicativePriceCents, product.currency)),
        el(
          'p',
          text('Allergènes : ', 'Allergens: ') +
            (product.allergens.length
              ? product.allergens.map(name).join(', ')
              : text('aucun déclaré après vérification', 'none declared after review')),
        ),
      );
      if (!account || !data.reservationsOpen || !product.available) {
        if (!product.available)
          card.append(
            el('p', text('Indisponible à la réservation.', 'Unavailable for reservation.')),
          );
        menu.append(card);
        continue;
      }
      const form = el('form');
      form.className = 'admin-form';
      const variants = product.variants.filter((v: any) => !v.archived && v.available !== false),
        variant = select('', [
          ['', text('Choisir une variante', 'Choose a variant')],
          ...variants.map((v: any): [string, string] => [v.id, name(v.title)]),
        ]);
      if (variants.length) form.append(label(text('Variante', 'Variant'), variant));
      const options: { id: string; input: HTMLInputElement }[] = [];
      for (const g of product.optionGroups) {
        const group = el('fieldset');
        group.append(el('legend', name(g.title) + ' (' + g.minChoices + '–' + g.maxChoices + ')'));
        for (const option of g.choices.filter((c: any) => !c.archived)) {
          const checkbox = input(false, 'checkbox');
          group.append(label(name(option.title), checkbox));
          options.push({ id: option.id, input: checkbox });
        }
        form.append(group);
      }
      const quantity = input(1, 'number');
      quantity.min = '1';
      quantity.max = String(Math.min(product.maxPerUser || 100, 100));
      quantity.required = true;
      const add = el('button', text('Ajouter au panier', 'Add to cart'));
      add.className = 'button small';
      const status = el('p');
      status.setAttribute('role', 'status');
      form.append(label(text('Quantité', 'Quantity'), quantity), add, status);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (pending) return;
        if (variants.length && !variant.value) {
          setFeedback(status, 'error', text('Choisissez une variante.', 'Choose a variant.'));
          return;
        }
        for (const g of product.optionGroups) {
          const chosen = options.filter(
            (c) => c.input.checked && g.choices.some((o: any) => o.id === c.id),
          ).length;
          if (chosen < g.minChoices || chosen > g.maxChoices) {
            setFeedback(
              status,
              'error',
              text(
                'Vérifiez le nombre d’options sélectionnées.',
                'Check the number of selected options.',
              ),
            );
            return;
          }
        }
        const q = number(quantity);
        if (!q || !Number.isInteger(q) || q < 1 || q > 100) return;
        if (cart.length >= 20) {
          setFeedback(
            status,
            'error',
            text('Le panier contient déjà 20 lignes.', 'The cart already has 20 lines.'),
          );
          return;
        }
        cart.push({
          productId: product.id,
          productVersion: product.version,
          variantId: variant.value || null,
          optionIds: options.filter((c) => c.input.checked).map((c) => c.id),
          quantity: q,
          title:
            name(product.title) +
            (variant.value
              ? ' · ' + name(product.variants.find((v: any) => v.id === variant.value).title)
              : '') +
            (options.some((c) => c.input.checked)
              ? ' · ' +
                product.optionGroups
                  .flatMap((g: any) =>
                    g.choices
                      .filter((c: any) => options.some((o) => o.id === c.id && o.input.checked))
                      .map((c: any) => name(c.title)),
                  )
                  .join(', ')
              : '') +
            ' — ' +
            price(
              configuredFoodPrice(
                product,
                variant.value || null,
                options.filter((c) => c.input.checked).map((c) => c.id),
              ),
              product.currency,
            ) +
            text(' / unité', ' / unit'),
        });
        renderCart();
        setFeedback(
          status,
          'success',
          text(
            'Ajouté au panier ; la réservation reste à confirmer.',
            'Added to cart; the reservation still needs confirmation.',
          ),
        );
      });
      card.append(form);
      menu.append(card);
    }
  }
  function renderCart(preserve = true) {
    const previous = preserve
        ? cartBox.querySelector<HTMLSelectElement>('[data-cart-slot]')?.value
        : undefined,
      previousNote = preserve
        ? cartBox.querySelector<HTMLTextAreaElement>('[data-cart-note]')?.value
        : undefined;
    cartBox.replaceChildren();
    if (!account || (!data.reservationsOpen && !editing)) return;
    const form = el('form');
    form.className = 'admin-form';
    guardForm(form);
    form.append(
      el(
        'h2',
        editing
          ? text('Modifier la réservation', 'Edit reservation')
          : text('Mon panier', 'My cart'),
      ),
    );
    cart.forEach((line, index) => {
      const box = el('div'),
        q = input(line.quantity, 'number');
      q.min = '1';
      q.max = '100';
      q.required = true;
      q.addEventListener('input', () => {
        line.quantity = Number(q.value);
      });
      const remove = el('button', text('Retirer', 'Remove'));
      remove.type = 'button';
      remove.className = 'button small outline';
      remove.addEventListener('click', () => {
        cart.splice(index, 1);
        renderCart();
      });
      box.append(label(line.title, q), remove);
      form.append(box);
    });
    if (!cart.length)
      form.append(
        el(
          'p',
          text('Panier vide. Ajoutez un produit du menu.', 'Your cart is empty. Add a menu item.'),
        ),
      );
    const available = data.slots.filter((slot: any) => {
      const products = cart.map((line) => data.products.find((p: any) => p.id === line.productId));
      if (products.some((p: any) => !p || (!p.allSlots && !p.slotIds.includes(slot.id))))
        return false;
      const portions = cart.reduce(
        (sum, line, index) => sum + line.quantity * (products[index]?.portionsPerUnit || 0),
        0,
      );
      return (
        slot.remainingPortions === null ||
        slot.remainingPortions === undefined ||
        portions <= slot.remainingPortions
      );
    });
    if (editing && !available.some((s: any) => s.id === editing.slot.id))
      available.push(editing.slot);
    const slot = select(previous || editing?.slotId || '', [
      ['', text('Choisir un créneau', 'Choose a slot')],
      ...available.map((s: any): [string, string] => [
        s.id,
        name(s.label) + ' · ' + localDate(s.startsAt),
      ]),
    ]);
    slot.dataset.cartSlot = '';
    slot.required = true;
    const note = el('textarea');
    note.dataset.cartNote = '';
    note.maxLength = 300;
    note.value = previousNote ?? editing?.note ?? '';
    const status = el('p');
    status.setAttribute('role', 'status');
    form.append(
      label(text('Créneau de retrait obligatoire', 'Required collection slot'), slot),
      label(
        text(
          'Remarque facultative (300 caractères, aucune donnée médicale)',
          'Optional note (300 characters, no medical information)',
        ),
        note,
      ),
    );
    const confirm = el(
      'button',
      editing
        ? text('Confirmer la modification', 'Confirm change')
        : text('Confirmer ma réservation', 'Confirm reservation'),
    );
    confirm.type = 'submit';
    confirm.className = 'button';
    confirm.disabled = !cart.length || (!data.reservationsOpen && !editing);
    const draft = el(
      'button',
      text('Enregistrer un brouillon sans réserver de stock', 'Save draft without holding stock'),
    );
    draft.type = 'submit';
    draft.value = 'draft';
    draft.className = 'button outline';
    draft.disabled = !!editing || !cart.length;
    const clear = el('button', text('Vider et quitter la modification', 'Clear and stop editing'));
    clear.type = 'button';
    clear.className = 'button outline';
    clear.addEventListener('click', () => {
      if (!allowDiscard(cartBox)) return;
      cart = [];
      editing = undefined;
      idempotencyKey = crypto.randomUUID();
      renderCart(false);
    });
    form.append(status, confirm, draft, clear);
    cartBox.append(form);
    if (!cart.length) markSaved(form);
    if (cart.length) form.dispatchEvent(new Event('input', { bubbles: true }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (pending || !cart.length) return;
      const lines = cart.map(({ title: _title, ...line }) => line),
        isDraft = (e.submitter as HTMLButtonElement)?.value === 'draft',
        payload = { editionId, slotId: slot.value, lines, note: note.value.trim() };
      busy(true);
      setFeedback(
        status,
        'pending',
        text('Vérification du stock et du créneau…', 'Checking stock and slot…'),
      );
      try {
        const action = editing ? 'modify' : isDraft ? 'draft' : 'reserve',
          result = await foodRequest(
            action,
            editing
              ? {
                  ...payload,
                  id: editing.id,
                  revision: editing.revision,
                  commandKey: lastCommandKey,
                  confirm: true,
                }
              : { ...payload, idempotencyKey },
          );
        markSaved(form);
        cart = [];
        editing = undefined;
        idempotencyKey = crypto.randomUUID();
        lastCommandKey = crypto.randomUUID();
        setFeedback(
          feedback,
          'success',
          (isDraft
            ? text('Brouillon enregistré : ', 'Draft saved: ')
            : text('Réservation confirmée : ', 'Reservation confirmed: ')) + result.reference,
        );
        renderCart(false);
        await loadOrders();
      } catch (error) {
        setFeedback(status, 'error', foodError(error));
      } finally {
        busy(false);
      }
    });
  }
  async function loadOrders() {
    if (!own) return;
    const rows = await foodRequest('orders?editionId=' + editionId);
    own.replaceChildren();
    if (!rows.length)
      own.append(
        el('p', text('Aucune commande pour cette édition.', 'No orders for this edition.')),
      );
    for (const order of rows) {
      const card = el('article');
      card.className = 'card food-order';
      card.append(
        el('h3', order.reference),
        el(
          'p',
          foodState(order.state) +
            ' · ' +
            name(order.slot.label) +
            ' · ' +
            localDate(order.slot.startsAt),
        ),
      );
      const lines = el('ul');
      for (const line of order.lines)
        lines.append(
          el(
            'li',
            line.quantity +
              ' × ' +
              name(line.snapshot.title) +
              (line.snapshot.variantTitle ? ' · ' + name(line.snapshot.variantTitle) : '') +
              ' — ' +
              price(line.snapshot.indicativeUnitPriceCents, line.snapshot.currency) +
              text(' / unité', ' / unit') +
              (line.snapshot.options.length
                ? ' · ' + line.snapshot.options.map((o: any) => name(o.title)).join(', ')
                : ''),
          ),
        );
      card.append(lines);
      if (order.note) card.append(el('p', order.note));
      const history = el('details');
      history.append(el('summary', text('Historique', 'History')));
      for (const event of order.events)
        history.append(el('p', foodState(event.toState) + ' · ' + localDate(event.createdAt)));
      card.append(history);
      if (['draft', 'reserved'].includes(order.state)) {
        const edit = el('button', text('Modifier / confirmer', 'Edit / confirm'));
        edit.className = 'button small outline';
        edit.type = 'button';
        edit.addEventListener('click', () => {
          if (!data.reservationsOpen) {
            setFeedback(
              feedback,
              'error',
              text('Les modifications sont fermées.', 'Changes are closed.'),
            );
            return;
          }
          if (!allowDiscard(cartBox)) return;
          editing = order;
          lastCommandKey = crypto.randomUUID();
          cart = order.lines.map((l: any) => ({
            productId: l.productId,
            productVersion: l.snapshot.productVersion,
            variantId: l.variantId,
            optionIds: l.optionIds,
            quantity: l.quantity,
            title:
              name(l.snapshot.title) +
              (l.snapshot.variantTitle ? ' · ' + name(l.snapshot.variantTitle) : '') +
              (l.snapshot.options.length
                ? ' · ' + l.snapshot.options.map((o: any) => name(o.title)).join(', ')
                : '') +
              ' — ' +
              price(l.snapshot.indicativeUnitPriceCents, l.snapshot.currency) +
              text(' / unité', ' / unit'),
          }));
          renderCart(false);
          cartBox.scrollIntoView({
            block: 'start',
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          });
        });
        const cancel = el('button', text('Annuler la réservation', 'Cancel reservation'));
        cancel.className = 'button small outline';
        cancel.type = 'button';
        const cancelKey = crypto.randomUUID();
        cancel.addEventListener('click', async () => {
          if (
            pending ||
            !window.confirm(text('Annuler cette réservation ?', 'Cancel this reservation?'))
          )
            return;
          busy(true);
          try {
            await foodRequest('cancel', {
              editionId,
              id: order.id,
              revision: order.revision,
              commandKey: cancelKey,
            });
            setFeedback(
              feedback,
              'success',
              text('Réservation annulée.', 'Reservation cancelled.'),
            );
            await loadOrders();
          } catch (e) {
            setFeedback(feedback, 'error', foodError(e));
          } finally {
            busy(false);
          }
        });
        card.append(edit, cancel);
      }
      own.append(card);
    }
  }
  void load();
}
