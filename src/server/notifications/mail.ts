import { createMailTransport } from './transport';
import type { Language } from '../../lib/i18n';
const subjects = {
  verification: { fr: 'Vérifiez votre adresse email', en: 'Verify your email address' },
  reset: { fr: 'Réinitialisez votre mot de passe', en: 'Reset your password' },
  email: { fr: 'Confirmez votre nouvelle adresse', en: 'Confirm your new email address' },
  security: { fr: 'Modification de sécurité du compte GAME', en: 'GAME account security change' },
};
export type MailKind = keyof typeof subjects;
export async function sendMail(to: string, language: Language, kind: MailKind, url?: string) {
  const { transport, from } = await createMailTransport();
  const subject = subjects[kind][language];
  const message = url
    ? language === 'fr'
      ? 'Utilisez ce lien personnel. Si vous n’êtes pas à l’origine de cette demande, ignorez cet email.'
      : 'Use this personal link. If you did not request this, ignore this email.'
    : language === 'fr'
      ? 'Une modification sensible a été effectuée sur votre compte. Contactez le comité si vous ne la reconnaissez pas.'
      : 'A sensitive change was made to your account. Contact the committee if you do not recognise it.';
  const escapedUrl = url?.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  try {
    await transport.sendMail({
      from,
      to,
      subject,
      text: `GAME\n${subject}\n${message}${url ? '\n' + url : ''}`,
      html: `<!doctype html><html lang="${language}"><body style="background:#00040b;color:#fff4da;font-family:sans-serif;padding:32px"><h1 style="color:#42e1dd">GAME</h1><h2>${subject}</h2><p>${message}</p>${escapedUrl ? `<p><a style="color:#52dfae" href="${escapedUrl}">${language === 'fr' ? 'Continuer' : 'Continue'}</a></p>` : ''}</body></html>`,
    });
  } finally {
    transport.close();
  }
}
