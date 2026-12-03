import type { Language } from './i18n';
export interface PlayerIdentity {
  nickname?: string | null;
  username?: string | null;
  userId?: string;
  id?: string;
  avatar?: string;
}
export function playerLabel(person: PlayerIdentity, language: Language) {
  const name = person.nickname || person.username || (language === 'fr' ? 'Joueur' : 'Player');
  return person.username && name !== person.username
    ? name + ' · @' + person.username
    : person.username
      ? '@' + person.username
      : name;
}
