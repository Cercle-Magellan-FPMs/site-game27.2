import { guardForm, markSaved, setFeedback, lockFields } from './form-feedback';
import QRCode from 'qrcode';
const lang = document.documentElement.lang === 'en' ? 'en' : 'fr';
export const text = (fr: string, en: string) => (lang === 'fr' ? fr : en);
export const messages: Record<string, string> = {
  INVALID_USERNAME: text(
    'Choisissez un identifiant de 3 à 24 caractères : lettres non accentuées, chiffres et underscores ; les noms officiels sont réservés.',
    'Choose a 3–24 character username: ASCII letters, digits and underscores; official names are reserved.',
  ),
  USERNAME_TAKEN: text(
    'Cet identifiant est indisponible. Choisissez-en un autre.',
    'This username is unavailable. Choose another.',
  ),
  SMTP_CONNECTION_FAILED: text(
    'Connexion Gmail impossible. Vérifiez l’adresse et le mot de passe d’application.',
    'Gmail connection failed. Check the email address and app password.',
  ),
  SMTP_NOT_CONFIGURED: text('Configurez Gmail avant le test.', 'Configure Gmail before testing.'),
  INVALID_TOKEN: text(
    'Ce lien est invalide, expiré ou déjà utilisé. Demandez un nouveau lien.',
    'This link is invalid, expired or already used. Request a new link.',
  ),
  INVALID_INPUT: text('Vérifiez les champs du formulaire.', 'Check the form fields.'),
  INVALID_PHONE: text('Numéro de téléphone invalide.', 'Invalid phone number.'),
  INVALID_CREDENTIALS: text(
    'Connexion impossible. Vérifiez vos identifiants et votre email.',
    'Unable to sign in. Check your credentials and verified email.',
  ),
  INVALID_EMAIL_OR_PASSWORD: text(
    'Email ou mot de passe incorrect.',
    'Incorrect email or password.',
  ),
  EMAIL_NOT_VERIFIED: text(
    'Vérifiez votre adresse email avant de vous connecter.',
    'Verify your email address before signing in.',
  ),
  MFA_REQUIRED: text(
    'Vérifiez un second facteur dans les paramètres de sécurité.',
    'Verify a second factor in security settings.',
  ),
  REAUTHENTICATE: text(
    'Confirmez votre mot de passe dans les paramètres de sécurité.',
    'Confirm your password in security settings.',
  ),
  SIGNUP_RESTRICTED: text(
    'La création de comptes est momentanément fermée.',
    'Account creation is currently closed.',
  ),
  FORBIDDEN: text('Vous ne disposez pas de cette permission.', 'You do not have this permission.'),
  RATE_LIMITED: text(
    'Trop de tentatives. Réessayez plus tard.',
    'Too many attempts. Try again later.',
  ),
  LAST_SUPERADMIN: text(
    'Le dernier superadministrateur doit conserver son accès.',
    'The last superadministrator must retain access.',
  ),
  TRANSFER_REQUIRED: text(
    'Transférez vos accès administratifs avant cette demande.',
    'Transfer your administrative access before this request.',
  ),
  SELF_ADMIN_ACTION: text(
    'Cette opération sur votre propre compte est interdite.',
    'This operation on your own account is not allowed.',
  ),
};
export const genericError = () =>
  text(
    'La demande n’a pas abouti. Vérifiez les informations et réessayez.',
    'The request could not be completed. Check the information and try again.',
  );
let fragmentToken: string | null = null;
const automaticallySubmittedTokens = new Set<string>();
function readPrivateLink() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (fragment.has('token')) {
    fragmentToken = fragment.get('token');
    const confirmation = document.querySelector<HTMLFormElement>('[data-kind=confirm-email]');
    if (confirmation) confirmation.hidden = false;
  }
  if (fragment.has('token')) history.replaceState(null, '', location.pathname);
  const confirmation = document.querySelector<HTMLFormElement>('[data-kind=confirm-email]');
  if (
    fragment.has('token') &&
    fragmentToken &&
    confirmation &&
    !automaticallySubmittedTokens.has(fragmentToken)
  ) {
    automaticallySubmittedTokens.add(fragmentToken);
    confirmation.requestSubmit();
  }
}

for (const form of document.querySelectorAll<HTMLFormElement>('.account-form')) {
  if (form.dataset.endpoint === '/api/account/profile') guardForm(form);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const feedback = form.querySelector<HTMLElement>('[data-feedback]')!;
    const button = form.querySelector<HTMLButtonElement>('button[type=submit],button')!;
    if (button.disabled) return;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    setFeedback(feedback, 'pending', text('Enregistrement en cours…', 'Processing request…'));
    let unlock = () => {};
    try {
      const data = Object.fromEntries(new FormData(form));
      unlock = lockFields(form);
      const kind = form.dataset.kind;
      if (kind === 'confirm-email')
        feedback.textContent = text('Vérification en cours…', 'Verifying your email…');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (data.confirmPassword && data.confirmPassword !== (data.password || data.newPassword))
        throw new Error(text('Les mots de passe ne correspondent pas.', 'Passwords do not match.'));
      if (kind === 'signup') data.name = String(data.firstName) + ' ' + String(data.lastName);
      let endpoint = form.dataset.endpoint!;
      if (kind === 'challenge' && data.recovery) {
        endpoint = '/api/auth/two-factor/verify-backup-code';
        delete data.recovery;
      }
      if (kind === 'forgot') data.redirectTo = `${location.origin}/${lang}/account/reset/`;
      if (kind === 'verify' || kind === 'signup' || endpoint.endsWith('change-email'))
        data.callbackURL = `${location.origin}/${lang}/account/login/`;
      if (kind === 'confirm-email') data.token = fragmentToken || '';
      if (kind === 'reset')
        data.token = fragmentToken || new URLSearchParams(location.search).get('token') || '';
      const payload: Record<string, unknown> = { ...data };
      const discovery = form.querySelector<HTMLInputElement>('[name=discoverable]');
      if (discovery) payload.discoverable = discovery.checked;
      if ('confirm' in data) payload.confirm = data.confirm === 'on';
      if (endpoint.endsWith('change-password')) payload.revokeOtherSessions = true;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(messages[result.code] || genericError());
      markSaved(form);
      if (result.twoFactorRedirect) {
        location.assign(`/${lang}/account/challenge/`);
        return;
      }
      if (kind === 'enable-mfa' || kind === 'backup-codes') {
        const target = form.querySelector<HTMLElement>('[data-enrollment]')!;
        target.replaceChildren();
        if (result.totpURI) {
          const image = document.createElement('img');
          image.src = await QRCode.toDataURL(result.totpURI, { width: 240, margin: 2 });
          image.alt = text('QR code de configuration TOTP', 'TOTP setup QR code');
          target.append(image);
          const uri = document.createElement('p');
          uri.className = 'secret-text';
          uri.textContent = result.totpURI;
          target.append(uri);
        }
        const note = document.createElement('p');
        note.textContent = text(
          'Conservez ces codes dans un endroit sûr. Ils sont personnels et à usage unique.',
          'Store these personal, single-use recovery codes somewhere safe.',
        );
        target.append(note);
        const codes = document.createElement('pre');
        codes.className = 'secret-text';
        codes.textContent = (result.backupCodes || []).join('\n');
        target.append(codes);
      }
      setFeedback(
        feedback,
        'success',
        ['forgot', 'verify'].includes(kind || '')
          ? text(
              'Si ce compte existe et est éligible, un email a été préparé.',
              'If the account exists and is eligible, an email has been prepared.',
            )
          : text('Demande effectuée.', 'Request completed.'),
      );
      form
        .querySelectorAll<HTMLInputElement>('input[type=password]')
        .forEach((i) => (i.value = ''));
      if (form.dataset.success) location.assign(form.dataset.success);
    } catch (error) {
      setFeedback(feedback, 'error', error instanceof Error ? error.message : genericError());
    } finally {
      unlock();
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
}

// Register submit handlers before consuming a link, including same-page hash navigation.
readPrivateLink();
window.addEventListener('hashchange', readPrivateLink);
