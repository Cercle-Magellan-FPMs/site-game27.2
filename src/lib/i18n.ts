export const languages = ['fr', 'en'] as const;
export type Language = (typeof languages)[number];
export const isLanguage = (value: string | undefined): value is Language =>
  value === 'fr' || value === 'en';
export const t = (lang: Language, fr: string, en: string) => (lang === 'fr' ? fr : en);
export const path = (lang: Language, suffix = '') => `/${lang}/${suffix}`;
export const ui = {
  fr: {
    home: 'Accueil',
    tournaments: 'Tournois',
    activities: 'Jeux & activités',
    schedule: 'Programme',
    practical: 'Infos pratiques',
    archives: 'Archives',
    soon: 'Inscriptions bientôt disponibles',
    discover: 'Découvrir les tournois',
    contact: 'Contact',
    unknown: 'À annoncer',
    demo: 'Maquette — aucune donnée enregistrée',
    skip: 'Aller au contenu',
    menu: 'Menu',
    language: 'English',
    back: 'Tous les tournois',
  },
  en: {
    home: 'Home',
    tournaments: 'Tournaments',
    activities: 'Games & activities',
    schedule: 'Schedule',
    practical: 'Practical info',
    archives: 'Archives',
    soon: 'Registration coming soon',
    discover: 'Explore tournaments',
    contact: 'Contact',
    unknown: 'To be announced',
    demo: 'Mockup — no data is saved',
    skip: 'Skip to content',
    menu: 'Menu',
    language: 'Français',
    back: 'All tournaments',
  },
};
