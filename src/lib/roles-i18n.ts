import { t, type Language } from './i18n';
export function roleLabel(lang: Language, name: string) {
  const labels: Record<string, [string, string]> = {
    user: ['Compte standard', 'Standard account'],
    superadmin: ['Superadministrateur', 'Superadministrator'],
    comitee: ['Comité', 'Committee'],
    treasurer: ['Trésorerie', 'Treasury'],
    catering: ['Restauration', 'Catering'],
    'check-in': ['Accueil', 'Admission'],
    'edition-creator': ['Création d’éditions', 'Edition creator'],
  };
  if (labels[name]) return t(lang, ...labels[name]);
  if (name.startsWith('resp-tournament-'))
    return t(lang, 'Responsable de tournoi', 'Tournament organiser');
  return t(lang, 'Rôle spécialisé', 'Specialised role') + ' · ' + name;
}
