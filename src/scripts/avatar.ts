import { setFeedback, lockFields } from './form-feedback';
const root = document.querySelector<HTMLElement>('[data-avatar]');
if (root) {
  const en = document.documentElement.lang === 'en';
  const text = (fr: string, enText: string) => (en ? enText : fr);
  const form = root.querySelector('form')!;
  const file = form.querySelector<HTMLInputElement>('[name=file]')!;
  const current = root.querySelector<HTMLImageElement>('[data-avatar-current]')!;
  const canvas = root.querySelector('canvas')!;
  const crop = root.querySelector<HTMLElement>('[data-avatar-crop]')!;
  const remove = root.querySelector<HTMLButtonElement>('[data-avatar-delete]')!;
  const submit = form.querySelector('button')!;
  const feedback = root.querySelector<HTMLElement>('[data-avatar-feedback]')!;
  let preview: HTMLImageElement | undefined,
    busy = false;
  const value = (name: string) =>
    Number(form.querySelector<HTMLInputElement>(`[name=${name}]`)!.value);
  function draw() {
    if (!preview) return;
    const size = Math.floor(Math.min(preview.naturalWidth, preview.naturalHeight) / value('zoom'));
    canvas
      .getContext('2d')!
      .drawImage(
        preview,
        Math.floor((preview.naturalWidth - size) * value('x')),
        Math.floor((preview.naturalHeight - size) * value('y')),
        size,
        size,
        0,
        0,
        256,
        256,
      );
  }
  form.addEventListener('input', (event) => {
    if (event.target !== file) draw();
  });
  let selection = 0;
  file.addEventListener('change', () => {
    const chosen = file.files?.[0],
      generation = ++selection;
    preview = undefined;
    crop.hidden = true;
    if (!chosen) return;
    if (
      chosen.size > 5 * 1024 * 1024 ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(chosen.type)
    ) {
      file.value = '';
      setFeedback(
        feedback,
        'error',
        text(
          'Choisissez une image JPEG, PNG ou WebP de 5 Mo maximum.',
          'Choose a JPEG, PNG or WebP image up to 5 MB.',
        ),
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (generation !== selection) return;
      const image = new Image();
      image.onload = () => {
        if (generation !== selection) return;
        if (image.naturalWidth > 4096 || image.naturalHeight > 4096) {
          file.value = '';
          setFeedback(
            feedback,
            'error',
            text('Résolution maximale : 4096 × 4096.', 'Maximum resolution: 4096 × 4096.'),
          );
          return;
        }
        preview = image;
        crop.hidden = false;
        draw();
      };
      image.onerror = () => {
        if (generation !== selection) return;
        file.value = '';
        setFeedback(feedback, 'error', text('Image invalide.', 'Invalid image.'));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(chosen);
  });
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    submit.disabled = remove.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    setFeedback(feedback, 'pending', text('Traitement de l’avatar…', 'Processing avatar…'));
    try {
      await action();
      setFeedback(feedback, 'success', text('Avatar mis à jour.', 'Avatar updated.'));
    } catch {
      setFeedback(
        feedback,
        'error',
        text(
          'Impossible de confirmer la mise à jour. Vérifiez le fichier, puis rechargez ou réessayez.',
          'Unable to confirm the update. Check the file, then reload or retry.',
        ),
      );
    } finally {
      busy = false;
      submit.disabled = remove.disabled = false;
      submit.removeAttribute('aria-busy');
    }
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!file.files?.length) return;
    void perform(async () => {
      const data = new FormData(form),
        unlock = lockFields(form);
      try {
        const response = await fetch('/api/avatar', { method: 'POST', body: data });
        if (!response.ok) throw Error('UPLOAD_FAILED');
        const result = await response.json();
        current.src = result.url;
        remove.hidden = false;
        form.reset();
        crop.hidden = true;
        preview = undefined;
        selection++;
      } finally {
        unlock();
      }
    });
  });
  remove.addEventListener('click', () => {
    if (!confirm(text('Supprimer votre avatar ?', 'Delete your avatar?'))) return;
    void perform(async () => {
      const response = await fetch('/api/avatar', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) throw Error('DELETE_FAILED');
      current.src = '/images/avatar-default.svg';
      remove.hidden = true;
    });
  });
}
