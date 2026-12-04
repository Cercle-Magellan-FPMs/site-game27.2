import { text, messages, genericError } from './account';
export { text };
const errors: Record<string, [string, string]> = {
  FOOD_RESERVATIONS_CLOSED: [
    'Les réservations restauration sont fermées.',
    'Catering reservations are closed.',
  ],
  FOOD_KITCHEN_CLOSED: [
    'Les opérations de cuisine sont désactivées.',
    'Kitchen operations are disabled.',
  ],
  FOOD_TRANSLATIONS_REQUIRED: [
    'Complétez les libellés français et anglais.',
    'Complete French and English labels.',
  ],
  FOOD_REVIEW_REQUIRED: [
    'Vérifiez les traductions, les allergènes et le stock avant publication.',
    'Review translations, allergens and stock before publication.',
  ],
  FOOD_PRODUCT_UNAVAILABLE: [
    'Un produit a changé ou n’est plus disponible. Rechargez le menu avant de confirmer.',
    'A product changed or is unavailable. Reload the menu before confirming.',
  ],
  FOOD_OUT_OF_STOCK: [
    'La quantité demandée dépasse le stock disponible.',
    'The requested quantity exceeds available stock.',
  ],
  FOOD_USER_LIMIT: [
    'La limite par personne est atteinte.',
    'The per-person limit has been reached.',
  ],
  FOOD_SLOT_CLOSED: [
    'Ce créneau est fermé ou son délai est dépassé.',
    'This slot is closed or its deadline has passed.',
  ],
  FOOD_SLOT_FULL: [
    'Ce créneau est complet. Choisissez un autre créneau.',
    'This slot is full. Choose another slot.',
  ],
  FOOD_STOCK_BELOW_RESERVED: [
    'Le stock ne peut pas être inférieur aux réservations existantes.',
    'Stock cannot be lower than existing reservations.',
  ],
  FOOD_CAPACITY_BELOW_RESERVED: [
    'La capacité ne peut pas être inférieure aux réservations existantes.',
    'Capacity cannot be lower than existing reservations.',
  ],
  FOOD_SLOT_HAS_RESERVATIONS: [
    'Ce créneau contient des réservations ; ses horaires ne peuvent plus changer.',
    'This slot has reservations; its times cannot be changed.',
  ],
  FOOD_CHANGE_CLOSED: [
    'La préparation a commencé ou le délai de modification est dépassé.',
    'Preparation started or the change deadline passed.',
  ],
  FOOD_INVALID_TRANSITION: [
    'Ce changement d’état n’est pas autorisé. Actualisez la file.',
    'This state change is not allowed. Refresh the queue.',
  ],
  FOOD_ELIGIBILITY_REQUIRED: [
    'Une inscription GAME acceptée est nécessaire pour réserver. Aucun paiement n’est vérifié ici.',
    'An accepted GAME registration is required to reserve. No payment is checked here.',
  ],
  FOOD_SLOT_NOT_ENDED: ['Le créneau n’est pas encore terminé.', 'The slot has not ended yet.'],
  CONFLICT: [
    'Ce contenu a changé. Rechargez-le avant de réessayer ; votre saisie est conservée.',
    'This content changed. Reload before retrying; your input is retained.',
  ],
  IDEMPOTENCY_CONFLICT: [
    'Cette action a déjà été utilisée avec des informations différentes. Actualisez avant de réessayer.',
    'This action was already used with different details. Refresh before retrying.',
  ],
  MEDIA_NOT_APPROVED: [
    'La photo doit être approuvée avec ses droits avant publication du produit.',
    'The photo needs approval and rights before product publication.',
  ],
};
export function foodError(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  return errors[code] ? text(...errors[code]) : messages[code] || genericError();
}
export async function foodRequest(action: string, data?: unknown) {
  const response = await fetch('/api/catering/' + action, {
    method: data === undefined ? 'GET' : 'POST',
    headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(payload.code || 'SERVICE_UNAVAILABLE');
  return payload;
}
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, value?: string) {
  const e = document.createElement(tag);
  if (value) e.textContent = value;
  return e;
}
export function label(title: string, control: HTMLElement) {
  control.setAttribute('aria-label', title);
  const wrapper = el('label', title);
  wrapper.append(control);
  return wrapper;
}
export function input(value: unknown = '', type = 'text') {
  const e = el('input');
  e.type = type;
  if (type === 'checkbox') e.checked = !!value;
  else e.value = value === null ? '' : String(value);
  if (type === 'number') e.step = '1';
  return e;
}
export function pair(
  container: HTMLElement,
  title: string,
  value: { fr?: string; en?: string },
  long = false,
) {
  const field = el('fieldset');
  field.append(el('legend', title));
  const fr = long ? el('textarea') : el('input'),
    en = long ? el('textarea') : el('input');
  fr.value = value.fr || '';
  en.value = value.en || '';
  fr.maxLength = en.maxLength = long ? 4000 : 150;
  field.append(label(title + ' FR', fr), label(title + ' EN', en));
  container.append(field);
  return () => ({ fr: fr.value.trim(), en: en.value.trim() });
}
export function select(value: string, options: [string, string][]) {
  const e = el('select');
  for (const [v, title] of options) {
    const o = el('option', title);
    o.value = v;
    e.append(o);
  }
  e.value = value;
  return e;
}
export const number = (field: HTMLInputElement) =>
  field.value === '' ? null : Number(field.value);
export const foodState = (value: string) =>
  ({
    draft: text('Brouillon', 'Draft'),
    reserved: text('Réservée', 'Reserved'),
    preparing: text('En préparation', 'Preparing'),
    ready: text('Prête', 'Ready'),
    collected: text('Retirée', 'Collected'),
    cancelled: text('Annulée', 'Cancelled'),
    'no-show': text('Non retirée', 'Not collected'),
  })[value] || value;
export const localDate = (value: string) =>
  new Date(value).toLocaleString(document.documentElement.lang, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
