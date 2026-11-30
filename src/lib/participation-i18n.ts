import type { Language } from './i18n';
const labels: Record<string, [string, string]> = {
  disabled: ['Inscriptions désactivées', 'Registration disabled'],
  closed: ['Inscriptions fermées', 'Registration closed'],
  scheduled: ['Ouverture à venir', 'Opening soon'],
  open: ['Inscriptions ouvertes', 'Registration open'],
  full: ['Complet', 'Full'],
  waitlist: ['Liste d’attente ouverte', 'Waiting list open'],
  unconfirmed: ['Tournoi non confirmé', 'Tournament unconfirmed'],
  draft: ['Brouillon', 'Draft'],
  pending: ['En attente de validation', 'Awaiting approval'],
  accepted: ['Acceptée', 'Accepted'],
  rejected: ['Refusée', 'Declined'],
  cancelled: ['Annulée', 'Cancelled'],
  waitlisted: ['Sur liste d’attente', 'Waitlisted'],
  disqualified: ['Disqualifiée', 'Disqualified'],
  active: ['Active', 'Active'],
  dissolved: ['Dissoute', 'Dissolved'],
  declined: ['Refusée', 'Declined'],
  revoked: ['Révoquée', 'Revoked'],
  expired: ['Expirée', 'Expired'],
  starter: ['Titulaire', 'Starter'],
  substitute: ['Remplaçant', 'Substitute'],
  individual: ['Individuel', 'Individual'],
  duo: ['Duo', 'Duo'],
  team: ['Équipe', 'Team'],
  EVENT_REGISTRATIONS_DISABLED: [
    'Les inscriptions événementielles ne sont pas activées. La création de comptes reste disponible.',
    'Event registration is not enabled. Account creation remains available.',
  ],
  REGISTRATION_CLOSED: [
    'La période d’inscription est fermée ou le contenu n’est pas publié et confirmé.',
    'Registration is closed or the content is not published and confirmed.',
  ],
  PROFILE_INCOMPLETE: [
    'Complétez les champs de profil demandés avant de poursuivre.',
    'Complete the required profile fields before continuing.',
  ],
  REGULATION_ACCEPTANCE_REQUIRED: [
    'Acceptez personnellement le règlement actuel.',
    'Personally accept the current regulations.',
  ],
  EVENT_RULES_CHANGED: [
    'Le règlement du GAME a changé. Acceptez sa nouvelle version dans Mes inscriptions.',
    'GAME regulations changed. Accept the new version in My registrations.',
  ],
  EVENT_REGISTRATION_REQUIRED: [
    'Une inscription au GAME conforme aux conditions est nécessaire.',
    'An eligible GAME registration is required.',
  ],
  ACCOUNT_UNAVAILABLE: [
    'Ce compte est indisponible ou son email n’est pas vérifié.',
    'This account is unavailable or its email is unverified.',
  ],
  TEAM_CAPTAIN_REQUIRED: [
    'Cette action est réservée au capitaine actuel.',
    'Only the current captain can perform this action.',
  ],
  TEAM_MEMBERSHIP_REQUIRED: [
    'Ce joueur doit être un membre confirmé de l’équipe.',
    'This player must be a confirmed team member.',
  ],
  CAPTAIN_TRANSFER_REQUIRED: [
    'Transférez le rôle de capitaine avant de quitter l’équipe.',
    'Transfer captaincy before leaving the team.',
  ],
  TEAM_NAME_TAKEN: [
    'Ce nom d’équipe est déjà utilisé dans cette édition.',
    'This team name is already used in this edition.',
  ],
  TEAM_CLOSED: ['Cette équipe est dissoute.', 'This team has been dissolved.'],
  INVITATION_USED: [
    'Cette invitation a déjà été utilisée ou révoquée.',
    'This invitation has already been used or revoked.',
  ],
  INVITATION_EXPIRED: ['Cette invitation a expiré.', 'This invitation has expired.'],
  ALREADY_TEAM_MEMBER: [
    'Vous êtes déjà membre confirmé de cette équipe.',
    'You are already a confirmed member of this team.',
  ],
  ALREADY_ENTERED: [
    'Une inscription ou une confirmation incompatible existe déjà pour ce tournoi.',
    'An incompatible entry or confirmation already exists for this tournament.',
  ],
  INCOMPATIBLE_TOURNAMENT: [
    'Les modalités configurées rendent ces participations incompatibles.',
    'Configured rules make these participations incompatible.',
  ],
  INVALID_ROSTER: [
    'Vérifiez les titulaires, remplaçants et tailles d’équipe.',
    'Check starters, substitutes and team sizes.',
  ],
  PLAYER_CONFIRMATION_REQUIRED: [
    'Chaque joueur doit confirmer personnellement sa participation et les règlements actuels.',
    'Every player must personally confirm participation and current regulations.',
  ],
  ELIGIBILITY_CONFIRMATION_REQUIRED: [
    'Confirmez que vous remplissez les conditions d’éligibilité.',
    'Confirm that you satisfy the eligibility conditions.',
  ],
  FORM_INCOMPLETE: [
    'Complétez tous les champs obligatoires du formulaire.',
    'Complete every required form field.',
  ],
  INVALID_FORM_ANSWERS: [
    'Certaines réponses ne correspondent pas à ce formulaire.',
    'Some answers do not match this form.',
  ],
  INVALID_FORM_VERSION: [
    'La version du formulaire est indisponible.',
    'The form version is unavailable.',
  ],
  ROSTER_LOCKED: [
    'La composition est verrouillée. Contactez le responsable pour un changement exceptionnel.',
    'The roster is locked. Contact the organizer for an exceptional change.',
  ],
  TOURNAMENT_FULL: [
    'Le quota de ce tournoi est atteint.',
    'This tournament has reached its quota.',
  ],
  QUOTA_BELOW_ACCEPTED: [
    'Le quota ne peut pas être inférieur aux places déjà attribuées.',
    'The quota cannot be lower than allocated places.',
  ],
  EXISTING_COMPATIBILITY_CONFLICT: [
    'Cette incompatibilité contredirait des participations déjà confirmées.',
    'This incompatibility would contradict confirmed participations.',
  ],
  EXISTING_ROSTERS_CONFLICT: [
    'Ces paramètres invalideraient une composition déjà acceptée.',
    'These settings would invalidate an accepted roster.',
  ],
  WAITLIST_FIFO_REQUIRED: [
    'Une autre inscription éligible précède celle-ci dans la liste d’attente.',
    'Another eligible entry comes first on the waiting list.',
  ],
  PLACE_RELEASE_ACKNOWLEDGEMENT_REQUIRED: [
    'Confirmez que ce changement peut libérer la place déjà acceptée.',
    'Confirm that this change may release the accepted place.',
  ],
  CANCEL_ENTRIES_ACKNOWLEDGEMENT_REQUIRED: [
    'Confirmez l’annulation des inscriptions liées avant de dissoudre l’équipe.',
    'Confirm cancellation of linked entries before dissolving the team.',
  ],
  INVALID_ENTRY_STATE: [
    'Cette action n’est pas possible dans l’état actuel de l’inscription.',
    'This action is not available in the current entry state.',
  ],
  ENTRY_OWNER_REQUIRED: [
    'Cette action est réservée au joueur inscrit ou au capitaine.',
    'Only the entrant or team captain can perform this action.',
  ],
  EXPORT_TOO_LARGE: ['Réduisez le périmètre de cet export.', 'Narrow the scope of this export.'],
  INVALID_INPUT: [
    'Vérifiez les valeurs et les champs obligatoires.',
    'Check the values and required fields.',
  ],
  NOT_FOUND: [
    'Cette ressource est introuvable ou inaccessible.',
    'This resource is missing or inaccessible.',
  ],
  INVALID_FILE: [
    'Ce fichier n’est pas une image autorisée ou dépasse les limites.',
    'This file is not an allowed image or exceeds the limits.',
  ],
  RATE_LIMITED: ['Trop de tentatives. Réessayez plus tard.', 'Too many attempts. Try again later.'],
};
const historyLabels: Record<string, [string, string]> = {
  'event.pending': ['Inscription au GAME soumise', 'GAME registration submitted'],
  'event.accepted': ['Inscription au GAME acceptée', 'GAME registration accepted'],
  'event.rejected': ['Inscription au GAME refusée', 'GAME registration declined'],
  'event.cancelled': ['Inscription au GAME annulée', 'GAME registration cancelled'],
  'event.rules-accepted': ['Règlement du GAME accepté', 'GAME regulations accepted'],
  'event.account-unavailable': ['Compte indisponible', 'Account unavailable'],
  'team.created': ['Équipe créée', 'Team created'],
  'team.renamed': ['Équipe renommée', 'Team renamed'],
  'team.member-excluded': ['Membre exclu', 'Member removed'],
  'team.member-left': ['Départ de l’équipe', 'Team departure'],
  'team.captain-transferred': ['Capitaine transféré', 'Captaincy transferred'],
  'team.captain-unavailable': [
    'Capitaine indisponible, accès transmis',
    'Unavailable captain replaced',
  ],
  'team.dissolved': ['Équipe dissoute', 'Team dissolved'],
  'team.logo-updated': ['Logo modifié', 'Logo updated'],
  'invitation.created': ['Invitation envoyée', 'Invitation sent'],
  'invitation.accepted': ['Invitation acceptée', 'Invitation accepted'],
  'invitation.declined': ['Invitation refusée', 'Invitation declined'],
  'invitation.revoked': ['Invitation révoquée', 'Invitation revoked'],
  'entry.actions-reminded': ['Rappel des actions manquantes', 'Pending actions reminder'],
  'entry.created': ['Inscription préparée', 'Entry prepared'],
  'entry.roster-updated': ['Composition modifiée', 'Roster updated'],
  'entry.roster-exception': ['Exception de composition motivée', 'Justified roster exception'],
  'entry.player-confirmed': [
    'Participation confirmée personnellement',
    'Participation personally confirmed',
  ],
  'entry.collective-response': ['Réponses collectives enregistrées', 'Collective answers saved'],
  'entry.pending': ['Inscription soumise', 'Entry submitted'],
  'entry.accepted': ['Inscription acceptée', 'Entry accepted'],
  'entry.waitlisted': ['Inscription en liste d’attente', 'Entry waitlisted'],
  'entry.rejected': ['Inscription refusée', 'Entry declined'],
  'entry.cancelled': ['Inscription annulée', 'Entry cancelled'],
  'entry.disqualified': ['Inscription disqualifiée', 'Entry disqualified'],
  'entry.promoted': ['Promotion de liste d’attente', 'Waiting-list promotion'],
  'entry.player-withdrawn': ['Participation retirée', 'Participation withdrawn'],
  'entry.form-update-requested': [
    'Nouvelle version de formulaire demandée',
    'New form version requested',
  ],
  'tournament.communicated': ['Message de l’organisation', 'Organizer message'],
};
Object.assign(labels, historyLabels);
export const participationLabel = (lang: Language, key: string) =>
  labels[key]?.[lang === 'fr' ? 0 : 1] || key;
export const participationError = (lang: Language, key: string) =>
  labels[key]?.[lang === 'fr' ? 0 : 1];
