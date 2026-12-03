/** Memory-only form state: never persist personal fields or secrets in browser storage. */
const english = document.documentElement.lang === 'en';
const saved = new WeakMap<HTMLFormElement, string>();
function snapshot(form: HTMLFormElement) {
  return JSON.stringify(
    Array.from(form.elements).flatMap((element) => {
      if (!(
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        element instanceof HTMLSelectElement
      ))
        return [];
      if (
        element instanceof HTMLInputElement &&
        ['password', 'hidden', 'file'].includes(element.type)
      )
        return [];
      return [
        element instanceof HTMLInputElement && ['checkbox', 'radio'].includes(element.type)
          ? element.checked
          : element instanceof HTMLSelectElement && element.multiple
            ? Array.from(element.selectedOptions, (option) => option.value)
            : element.value,
      ];
    }),
  );
}
export function isDirty(form: HTMLFormElement) {
  return saved.has(form) && saved.get(form) !== snapshot(form);
}
function refresh(form: HTMLFormElement) {
  form.dataset.dirty = String(isDirty(form));
  const status = form.querySelector<HTMLElement>('[data-save-status]');
  if (status)
    status.textContent = isDirty(form)
      ? english
        ? 'Unsaved changes'
        : 'Modifications non enregistrées'
      : '';
}
export function markSaved(form: HTMLFormElement) {
  saved.set(form, snapshot(form));
  refresh(form);
}
export function guardForm(form: HTMLFormElement) {
  if (saved.has(form)) return;
  form.dataset.dirtyGuard = '';
  if (!form.querySelector('[data-save-status]')) {
    const status = document.createElement('p');
    status.dataset.saveStatus = '';
    status.setAttribute('role', 'status');
    form.append(status);
  }
  markSaved(form);
  form.addEventListener('input', () => refresh(form));
  form.addEventListener('change', () => refresh(form));
}
export function allowDiscard(container: ParentNode) {
  return (
    !Array.from(container.querySelectorAll<HTMLFormElement>('form[data-dirty-guard]')).some(
      isDirty,
    ) ||
    window.confirm(
      english ? 'Discard unsaved changes?' : 'Abandonner les modifications non enregistrées ?',
    )
  );
}
export function setFeedback(
  target: HTMLElement | null | undefined,
  state: 'pending' | 'success' | 'error',
  message: string,
) {
  if (!target) return;
  target.setAttribute('role', 'status');
  target.setAttribute('aria-live', 'polite');
  target.dataset.state = state;
  target.textContent = message;
}
window.addEventListener('beforeunload', (event) => {
  if (
    Array.from(document.querySelectorAll<HTMLFormElement>('form[data-dirty-guard]')).some(isDirty)
  ) {
    event.preventDefault();
  }
});

/** Freeze editable controls after reading the payload, so in-flight edits cannot be lost. */
export function lockFields(form: HTMLFormElement) {
  const fields = Array.from(
    form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input, textarea, select',
    ),
  );
  const previous = fields.map((field) => field.disabled);
  fields.forEach((field) => {
    field.disabled = true;
  });
  return () =>
    fields.forEach((field, index) => {
      field.disabled = previous[index];
    });
}
