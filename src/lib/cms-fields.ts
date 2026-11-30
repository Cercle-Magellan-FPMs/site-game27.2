export type Field = {
  key: string;
  fr: string;
  en: string;
  type:
    | 'text'
    | 'pair'
    | 'number'
    | 'date'
    | 'checkbox'
    | 'select'
    | 'asset'
    | 'blocks'
    | 'links'
    | 'documents'
    | 'mediaIds'
    | 'ranking'
    | 'profile-fields'
    | 'tournaments';
  options?: string[];
  nullable?: boolean;
};
const f = (
  key: string,
  fr: string,
  en: string,
  type: Field['type'] = 'text',
  options?: string[],
  nullable = false,
): Field => ({ key, fr, en, type, options, nullable });
export const editionFields = [
  f('name', 'Nom', 'Name'),
  f('year', 'Année', 'Year', 'number'),
  f('slug', 'Slug de l’édition', 'Edition slug'),
  f('description', 'Présentation', 'Description', 'pair'),
  f('start', 'Début', 'Start', 'date'),
  f('end', 'Fin', 'End', 'date'),
  f('timezone', 'Fuseau horaire', 'Timezone'),
  f('venue', 'Lieu', 'Venue', 'pair'),
  f('address', 'Adresse', 'Address'),
  f('poster', 'Affiche', 'Poster', 'asset'),
  f('logo', 'Logo', 'Logo', 'asset'),
  f('contactEmail', 'Email de contact', 'Contact email'),
  f('discord', 'Discord', 'Discord'),
  f('socials', 'Réseaux sociaux', 'Social links', 'links'),
  f(
    'priceCents',
    'Prix en centimes (vide : inconnu, 0 : gratuit)',
    'Price in cents (empty: unknown, 0: free)',
    'number',
    undefined,
    true,
  ),
  f('currency', 'Devise', 'Currency'),
  f(
    'registrationEnabled',
    'Autoriser explicitement les inscriptions (verrou exploitant également requis)',
    'Explicitly allow registration (operator gate also required)',
    'checkbox',
  ),
  f(
    'registrationValidation',
    'Validation des inscriptions au GAME',
    'GAME registration validation',
    'select',
    ['automatic', 'manual'],
  ),
  f(
    'requiredProfileFields',
    'Champs de profil obligatoires à l’inscription',
    'Required profile fields at registration',
    'profile-fields',
  ),
  f(
    'invitationTtlHours',
    'Durée des invitations (heures, 1 à 168)',
    'Invitation lifetime (hours, 1 to 168)',
    'number',
  ),

  f('registrationOpen', 'Ouverture des inscriptions', 'Registration opening', 'date'),
  f('registrationClose', 'Fermeture des inscriptions', 'Registration closing', 'date'),
  ...[
    'visitorConditions',
    'participationConditions',
    'minorsConditions',
    'reception',
    'food',
    'lodging',
    'equipment',
    'cancellation',
    'rules',
  ].map((key, i) =>
    f(
      key,
      [
        'Conditions visiteurs',
        'Conditions de participation',
        'Conditions mineurs',
        'Accueil',
        'Restauration',
        'Logement',
        'Matériel',
        'Annulation et remboursement',
        'Règlement général',
      ][i],
      [
        'Visitor conditions',
        'Participation conditions',
        'Minors conditions',
        'Reception',
        'Food',
        'Accommodation',
        'Equipment',
        'Cancellation and refund',
        'General rules',
      ][i],
      'pair',
    ),
  ),
  f('heroTitle', 'Titre de l’accueil', 'Homepage title', 'pair'),
  f('heroLead', 'Accroche de l’accueil', 'Homepage lead', 'pair'),
  f('heroDescription', 'Présentation sur l’accueil', 'Homepage description', 'pair'),
  f('freeplayTitle', 'Titre des activités libres', 'Free play title', 'pair'),
  f('freeplayText', 'Texte des activités libres', 'Free play text', 'pair'),
  f('communityTitle', 'Titre du Cercle', 'Community title', 'pair'),
  f('communityText', 'Présentation du Cercle', 'Community text', 'pair'),
  f('documents', 'Documents', 'Documents', 'documents'),
];
export const tournamentFields = [
  f('name', 'Nom', 'Name'),
  f('slug', 'Slug du tournoi', 'Tournament slug'),
  f('game', 'Jeu', 'Game'),
  f('logo', 'Logo', 'Logo', 'asset'),
  f('image', 'Illustration', 'Illustration', 'asset'),
  ...['description', 'format', 'rules', 'schedule', 'rewards', 'contacts'].map((key, i) =>
    f(
      key,
      ['Description', 'Format de compétition', 'Règlement', 'Horaires', 'Récompenses', 'Contacts'][
        i
      ],
      ['Description', 'Competition format', 'Rules', 'Schedule', 'Prizes', 'Contacts'][i],
      'pair',
    ),
  ),
  f('externalLinks', 'Liens externes', 'External links', 'links'),
  f('confirmed', 'Tournoi confirmé', 'Confirmed tournament', 'checkbox'),
  f(
    'visible',
    'Visible publiquement après publication',
    'Publicly visible after publication',
    'checkbox',
  ),
  f('mode', 'Mode de participation', 'Participation mode', 'select', ['individual', 'duo', 'team']),
  f(
    'registrationEnabled',
    'Activer les inscriptions de ce tournoi (comité)',
    'Enable tournament registration (committee)',
    'checkbox',
  ),
  f(
    'eventRegistrationRequirement',
    'Inscription au GAME nécessaire',
    'Required GAME registration',
    'select',
    ['accepted', 'submitted'],
  ),
  f(
    'incompatibleTournamentIds',
    'Tournois incompatibles',
    'Incompatible tournaments',
    'tournaments',
  ),

  f('minPlayers', 'Joueurs minimum', 'Minimum players', 'number'),
  f('maxPlayers', 'Joueurs maximum', 'Maximum players', 'number'),
  f('substitutes', 'Remplaçants maximum', 'Maximum substitutes', 'number'),
  f(
    'maxEntries',
    'Quota facultatif (vide : sans quota)',
    'Optional quota (empty: no quota)',
    'number',
    undefined,
    true,
  ),
  f(
    'registrationOpen',
    'Ouverture prévue des inscriptions',
    'Planned registration opening',
    'date',
  ),
  f(
    'registrationClose',
    'Fermeture prévue des inscriptions',
    'Planned registration closing',
    'date',
  ),
  f('rosterDeadline', 'Verrouillage des compositions', 'Roster deadline', 'date'),
  f('validation', 'Validation des inscriptions', 'Registration validation', 'select', [
    'automatic',
    'manual',
  ]),
  f('waitingList', 'Liste d’attente', 'Waiting list', 'checkbox'),
  f('eligibility', 'Éligibilité', 'Eligibility', 'pair'),
  f('replacementConditions', 'Conditions de remplacement', 'Replacement conditions', 'pair'),
  f('gameIdentifiers', 'Identifiants de jeu nécessaires', 'Required game identifiers', 'pair'),
  f(
    'proposedFeeCents',
    'Frais proposés en centimes (validation du comité)',
    'Proposed fee in cents (committee approval)',
    'number',
    undefined,
    true,
  ),
  f(
    'feeMode',
    'Tarification (par équipe : total partagé entre titulaires)',
    'Pricing (per team: total shared between starters)',
    'select',
    ['player', 'team'],
  ),
  f(
    'substituteFeeCents',
    'Prix par remplaçant en centimes (vide : inconnu)',
    'Price per substitute in cents (empty: unknown)',
    'number',
    undefined,
    true,
  ),
  f(
    'freeAdmissionIncluded',
    'Tournoi gratuit : entrée générale incluse',
    'Free tournament: general admission included',
    'checkbox',
  ),
  f('paymentTerms', 'Modalités particulières de paiement', 'Special payment terms', 'pair'),
  f('feeApproved', 'Frais approuvés par le comité', 'Fee approved by committee', 'checkbox'),
  f('documents', 'Documents', 'Documents', 'documents'),
];
export const itemFields = [
  f('title', 'Titre', 'Title', 'pair'),
  f('description', 'Description', 'Description', 'pair'),
  f(
    'blocks',
    'Blocs de contenu / questions-réponses',
    'Content blocks / questions and answers',
    'blocks',
  ),
  f('start', 'Début', 'Start', 'date'),
  f('end', 'Fin', 'End', 'date'),
  f('room', 'Salle ou lieu', 'Room or location'),
  f('category', 'Catégorie', 'Category'),
  f('url', 'Lien officiel HTTPS', 'Official HTTPS link'),
  f('logo', 'Logo', 'Logo', 'asset'),
  f('image', 'Illustration', 'Illustration', 'asset'),
  f('tierId', 'Niveau de sponsoring', 'Sponsorship tier'),
  f('historical', 'Partenaire historique', 'Historical partner', 'checkbox'),
  f('confirmed', 'Sponsor confirmé pour l’édition', 'Confirmed edition sponsor', 'checkbox'),
  f('ranking', 'Classement', 'Ranking', 'ranking'),
  f('documents', 'Documents', 'Documents', 'documents'),
];
export const fieldsFor = (kind: string) => {
  if (kind === 'edition') return editionFields;
  if (kind === 'tournament') return tournamentFields;
  const keys: Record<string, string[]> = {
    page: ['blocks', 'image', 'mediaIds', 'documents'],
    activity: ['blocks', 'image', 'documents'],
    schedule: ['start', 'end', 'room', 'category', 'documents'],
    sponsor: ['logo', 'url', 'tierId', 'historical', 'confirmed'],
    'sponsor-tier': [],
    announcement: ['blocks', 'image', 'documents'],
    result: ['ranking', 'documents'],
  };
  return itemFields.filter((f) => ['title', 'description', ...(keys[kind] || [])].includes(f.key));
};
export function localDate(iso: string | null | undefined, zone: string) {
  if (!iso) return '';
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const v = (key: string) => p.find((x) => x.type === key)!.value;
  return `${v('year')}-${v('month')}-${v('day')}T${v('hour')}:${v('minute')}`;
}
export function zonedDate(value: string, zone: string) {
  if (!value) return null;
  const target = Date.parse(value + 'Z');
  let guess = target;
  for (let i = 0; i < 4; i++) {
    const represented = Date.parse(localDate(new Date(guess).toISOString(), zone) + 'Z');
    const next = target - (represented - guess);
    if (next === guess) break;
    guess = next;
  }
  const result = new Date(guess).toISOString();
  if (localDate(result, zone) !== value) throw Error('INVALID_LOCAL_DATE');
  return result;
}
