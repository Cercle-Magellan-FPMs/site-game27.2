import QRCode from 'qrcode';
const lang = document.documentElement.lang === 'en' ? 'en' : 'fr';
export const text = (fr: string, en: string) => (lang === 'fr' ? fr : en);
export const messages: Record<string, string> = {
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
    'Création de compte réservée aux invitations de test.',
    'Account creation is restricted to test invitations.',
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
  STAGING_TEST_ONLY: text(
    'Utilisez uniquement des données fictives de test.',
    'Use fictional test data only.',
  ),
};
export const genericError = () =>
  text(
    'La demande n’a pas abouti. Vérifiez les informations et réessayez.',
    'The request could not be completed. Check the information and try again.',
  );
let fragmentToken: string | null = null;
function readPrivateLink() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (fragment.has('token')) {
    fragmentToken = fragment.get('token');
    const confirmation = document.querySelector<HTMLFormElement>('[data-kind=confirm-email]');
    if (confirmation) confirmation.hidden = false;
  }
  const invite = fragment.get('invite');
  if (invite) {
    const input = document.querySelector<HTMLInputElement>('[name=invitationCode]');
    if (input) input.value = invite;
  }
  if (fragment.has('token') || invite) history.replaceState(null, '', location.pathname);
}
readPrivateLink();
window.addEventListener('hashchange', readPrivateLink);
for (const form of document.querySelectorAll<HTMLFormElement>('.account-form'))
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const feedback = form.querySelector<HTMLElement>('[data-feedback]')!;
    const button = form.querySelector<HTMLButtonElement>('button[type=submit],button')!;
    button.disabled = true;
    feedback.textContent = '';
    try {
      const data = Object.fromEntries(new FormData(form));
      const kind = form.dataset.kind;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (data.confirmPassword && data.confirmPassword !== (data.password || data.newPassword))
        throw new Error(text('Les mots de passe ne correspondent pas.', 'Passwords do not match.'));
      if (data.invitationCode) {
        headers['x-game-invite'] = String(data.invitationCode);
        delete data.invitationCode;
      }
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
      if ('confirm' in data) payload.confirm = data.confirm === 'on';
      if (endpoint.endsWith('change-password')) payload.revokeOtherSessions = true;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(messages[result.code] || genericError());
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
      feedback.textContent = ['forgot', 'verify'].includes(kind || '')
        ? text(
            'Si ce compte existe et est éligible, un email a été préparé.',
            'If the account exists and is eligible, an email has been prepared.',
          )
        : text('Demande effectuée.', 'Request completed.');
      form
        .querySelectorAll<HTMLInputElement>('input[type=password]')
        .forEach((i) => (i.value = ''));
      if (form.dataset.success) location.assign(form.dataset.success);
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : genericError();
    } finally {
      button.disabled = false;
    }
  });
