import { setFeedback } from './form-feedback';
import { genericError, messages, text } from './account';
type Media = {
  id: string;
  mime: string;
  category: string;
  public: boolean;
  alt: { fr: string; en: string };
  tournamentId?: string | null;
};
type Options = {
  title: string;
  uploadUrl?: string;
  value: string;
  editionId: string;
  tournamentId?: string;
  document: boolean;
  category: string;
  choices: Media[];
  canUpload: boolean;
  onUpload: (media: Media) => void;
};
const label = text;
let pendingUploads = 0;
window.addEventListener('beforeunload', (event) => {
  if (pendingUploads) event.preventDefault();
});
function element<K extends keyof HTMLElementTagNameMap>(tag: K, value?: string) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  return node;
}
function labelled(title: string, input: HTMLElement) {
  const node = element('label', title);
  node.append(input);
  return node;
}
/** An upload creates a private library asset. Selecting it only edits the enclosing draft. */
export function mediaPicker(options: Options) {
  const box = element('fieldset');
  box.className = 'cms-media-picker';
  box.dataset.mediaField = options.category;
  box.append(element('legend', options.title));
  const selection = element('select');
  selection.setAttribute('aria-label', options.title);
  const preview = element('img');
  preview.width = 240;
  preview.height = 160;
  preview.className = 'cms-media-preview';
  const status = element('p');
  status.setAttribute('role', 'status');
  const progress = element('progress');
  progress.max = 100;
  progress.hidden = true;
  progress.setAttribute('aria-label', label('Téléversement', 'Upload'));
  const remove = element('button', label('Retirer du brouillon', 'Remove from draft'));
  remove.type = 'button';
  remove.className = 'button small outline';
  let value = options.value,
    pending = false,
    selected: File | undefined;
  const allowed = (m: Media) =>
    m.category !== 'proof' &&
    (!m.tournamentId || m.tournamentId === options.tournamentId) &&
    (options.document ? m.mime === 'application/pdf' : m.mime.startsWith('image/'));
  const choices = options.choices.filter(allowed);
  function changed() {
    selection.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function render() {
    selection.replaceChildren();
    const empty = element('option', label('Aucun média', 'No media'));
    empty.value = '';
    selection.append(empty);
    for (const media of choices) {
      const option = element(
        'option',
        (media.alt[document.documentElement.lang as 'fr' | 'en'] || media.alt.fr) +
          (media.public ? '' : ' · ' + label('privé', 'private')),
      );
      option.value = '/media/' + media.id;
      selection.append(option);
    }
    if (value && !Array.from(selection.options).some((o) => o.value === value)) {
      const old = element('option', label('Média actuel', 'Current media'));
      old.value = value;
      selection.append(old);
    }
    selection.value = value;
    remove.disabled = !value || pending;
    const media = choices.find((m) => '/media/' + m.id === value);
    preview.hidden = !value;
    if (value) {
      preview.src = value + (value.startsWith('/media/') ? '?thumbnail=1' : '');
      preview.alt =
        media?.alt[document.documentElement.lang as 'fr' | 'en'] || media?.alt.fr || options.title;
    } else preview.removeAttribute('src');
  }
  selection.addEventListener('change', () => {
    value = selection.value;
    render();
    changed();
  });
  remove.addEventListener('click', () => {
    if (pending) return;
    value = '';
    render();
    changed();
  });
  box.append(
    labelled(label('Choisir dans la médiathèque', 'Choose from library'), selection),
    preview,
    remove,
  );
  if (options.canUpload && options.editionId) {
    const uploadBox = element('details'),
      summary = element(
        'summary',
        label('Ajouter ou remplacer un fichier', 'Add or replace a file'),
      );
    const drop = element('div');
    drop.className = 'cms-media-drop';
    drop.append(
      element(
        'p',
        label(
          'Déposez un fichier ici ou utilisez le sélecteur. 10 Mo maximum.',
          'Drop a file here or use the file picker. Maximum 10 MB.',
        ),
      ),
    );
    const file = element('input');
    file.type = 'file';
    file.accept = options.document ? '.pdf' : '.png,.jpg,.jpeg,.webp,.svg';
    const fr = element('input'),
      en = element('input');
    fr.maxLength = en.maxLength = 1000;
    const upload = element('button', label('Téléverser en privé', 'Upload privately'));
    upload.type = 'button';
    upload.className = 'button small';
    function choose(candidate?: File) {
      if (pending) return;
      if (candidate && (candidate.size > 10 * 1024 * 1024 || !candidate.size)) {
        selected = undefined;
        setFeedback(
          status,
          'error',
          label('Fichier vide ou supérieur à 10 Mo.', 'File is empty or larger than 10 MB.'),
        );
        return;
      }
      selected = candidate;
      if (selected)
        setFeedback(
          status,
          'success',
          label('Fichier sélectionné : ', 'Selected file: ') + selected.name,
        );
    }
    file.addEventListener('change', () => choose(file.files?.[0]));
    drop.addEventListener('dragover', (event) => {
      event.preventDefault();
      drop.dataset.dragging = 'true';
    });
    drop.addEventListener('dragleave', () => delete drop.dataset.dragging);
    drop.addEventListener('drop', (event) => {
      event.preventDefault();
      delete drop.dataset.dragging;
      choose(event.dataTransfer?.files[0]);
    });
    upload.addEventListener('click', async () => {
      const form = box.closest('form');
      if (
        pending ||
        form?.querySelector('[type=submit][aria-busy=true]') ||
        form?.querySelector('.form-actions [aria-busy=true]')
      )
        return;
      if (!selected || !fr.value.trim()) {
        setFeedback(
          status,
          'error',
          label(
            'Choisissez un fichier et renseignez son texte alternatif FR.',
            'Choose a file and enter its FR alternative text.',
          ),
        );
        return;
      }
      const payload = new FormData();
      payload.set('file', selected);
      payload.set('altFr', fr.value.trim());
      payload.set('altEn', en.value.trim());
      payload.set('category', options.category);
      pending = true;
      pendingUploads++;
      if (form) form.dataset.mediaBusy = String(Number(form.dataset.mediaBusy || 0) + 1);
      [file, fr, en, selection, remove, upload].forEach((input) => (input.disabled = true));
      upload.setAttribute('aria-busy', 'true');
      progress.hidden = false;
      progress.value = 0;
      setFeedback(status, 'pending', label('Téléversement en cours…', 'Uploading…'));
      try {
        const media: Media = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open(
            'POST',
            options.uploadUrl ||
              '/api/cms/media?' +
                new URLSearchParams({
                  editionId: options.editionId,
                  ...(options.tournamentId ? { tournamentId: options.tournamentId } : {}),
                }),
          );
          xhr.responseType = 'json';
          xhr.timeout = 60000;
          xhr.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
              progress.value = Math.round((event.loaded / event.total) * 100);
              if (event.loaded === event.total)
                setFeedback(
                  status,
                  'pending',
                  label(
                    'Fichier transmis, vérification et optimisation…',
                    'File transferred; validating and optimising…',
                  ),
                );
            }
          });
          xhr.onload = () =>
            xhr.status >= 200 && xhr.status < 300
              ? resolve(xhr.response)
              : reject(Error(messages[xhr.response?.code] || genericError()));
          xhr.onerror =
            xhr.ontimeout =
            xhr.onabort =
              () =>
                reject(
                  Error(
                    label(
                      'Téléversement interrompu. Réessayez ; le brouillon est conservé.',
                      'Upload interrupted. Retry; your draft is preserved.',
                    ),
                  ),
                );
          xhr.send(payload);
        });
        options.onUpload(media);
        if (!allowed(media))
          throw Error(
            label(
              'Le fichier ne correspond pas au type de ce champ. Il reste privé dans la médiathèque.',
              'The file does not match this field type. It remains private in the library.',
            ),
          );
        choices.push(media);
        value = '/media/' + media.id;
        render();
        changed();
        selected = undefined;
        file.value = '';
        fr.value = '';
        en.value = '';
        setFeedback(
          status,
          'success',
          label(
            'Fichier privé sélectionné. Enregistrez le brouillon ; la publication nécessite ses autorisations dans la médiathèque.',
            'Private file selected. Save the draft; publication requires approval in the media library.',
          ),
        );
      } catch (error) {
        setFeedback(status, 'error', error instanceof Error ? error.message : genericError());
      } finally {
        pending = false;
        pendingUploads--;
        if (form)
          form.dataset.mediaBusy = String(Math.max(0, Number(form.dataset.mediaBusy || 1) - 1));
        [file, fr, en, selection, upload].forEach((input) => (input.disabled = false));
        upload.removeAttribute('aria-busy');
        progress.hidden = true;
        render();
      }
    });
    drop.append(labelled(label('Fichier', 'File'), file));
    uploadBox.append(
      summary,
      drop,
      labelled(label('Texte alternatif FR', 'Alternative text FR'), fr),
      labelled(label('Texte alternatif EN', 'Alternative text EN'), en),
      upload,
    );
    box.append(uploadBox);
  } else if (!options.editionId)
    box.append(
      element(
        'p',
        label(
          'Enregistrez d’abord l’édition pour ajouter ses médias.',
          'Save the edition before uploading its media.',
        ),
      ),
    );
  box.append(progress, status);
  render();
  return { element: box, read: () => value };
}
