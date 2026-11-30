export const financeLabels: Record<string, [string, string]> = {
  '': ['Tous / à définir', 'All / not configured'],
  bank: ['Virement', 'Bank transfer'],
  cash: ['Espèces / sur place', 'Cash / on site'],
  correction: ['Correction', 'Correction'],
  discount: ['Réduction', 'Discount'],
  waiver: ['Gratuité', 'Waiver'],
  retain: ['Conserver les frais annulés', 'Retain cancelled charges'],
  release: ['Libérer les frais annulés', 'Release cancelled charges'],
  review: ['Revue manuelle', 'Manual review'],
  block: ['Bloquer', 'Block'],
  on_site: ['Billet avant paiement sur place', 'Ticket before on-site payment'],
  approve: ['Approuver', 'Approve'],
  reject: ['Refuser', 'Reject'],
  execute: ['Enregistrer le remboursement exécuté', 'Record executed refund'],
  undo: ['Corriger l’arrivée', 'Correct arrival'],
  exit: ['Enregistrer une sortie', 'Record exit'],
  reference: ['Référence', 'Reference'],
  firstName: ['Prénom', 'First name'],
  lastName: ['Nom', 'Last name'],
  nickname: ['Pseudo', 'Nickname'],
  state: ['Statut', 'Status'],
  dueCents: ['Dû (centimes)', 'Due (cents)'],
  paidCents: ['Affecté (centimes)', 'Allocated (cents)'],
  refundedCents: ['Remboursé (centimes)', 'Refunded (cents)'],
  balanceCents: ['Solde (centimes)', 'Balance (cents)'],
  overpaidCents: ['Trop-perçu (centimes)', 'Overpaid (cents)'],
  accepted: ['Inscription acceptée', 'Registration accepted'],
  financiallyEligible: ['En règle financièrement', 'Financially eligible'],
  arrived: ['Arrivé', 'Arrived'],
  INVALID_ORIGIN: ['Origine de requête refusée.', 'Request origin rejected.'],
  INVALID_CONTENT_TYPE: ['Format de requête invalide.', 'Invalid request format.'],
  PAYLOAD_TOO_LARGE: ['Requête trop volumineuse.', 'Request too large.'],
  REGISTRATION_CLOSED: ['Édition fermée ou non publiée.', 'Edition closed or unpublished.'],
  SERVICE_UNAVAILABLE: ['Service temporairement indisponible.', 'Service temporarily unavailable.'],

  DUPLICATE_FINANCIAL_RECORD: [
    'Cette référence ou cette opération existe déjà.',
    'This reference or operation already exists.',
  ],
  FINANCIAL_REVIEW_REQUIRED: [
    'Dossier financier en revue : consultez la trésorerie.',
    'Financial record under review: contact the treasurer.',
  ],
  dispute: ['Litige', 'Dispute'],
  none: ['Aucune exception', 'No exception'],
  PROFILE_INCOMPLETE: [
    'Le profil doit être complété avant l’entrée.',
    'Complete the required profile before admission.',
  ],
  unpriced: ['Tarif à confirmer', 'Price to be confirmed'],
  not_required: ['Aucun paiement requis', 'No payment required'],
  pending: ['En attente', 'Pending'],
  partially_paid: ['Partiellement payé', 'Partially paid'],
  paid: ['Payé', 'Paid'],
  overpaid: ['Trop-perçu', 'Overpaid'],
  partially_refunded: ['Partiellement remboursé', 'Partially refunded'],
  refunded: ['Remboursé', 'Refunded'],
  valid: ['Valide', 'Valid'],
  revoked: ['Révoqué', 'Revoked'],
  requested: ['Demandé', 'Requested'],
  approved: ['Approuvé', 'Approved'],
  rejected: ['Refusé', 'Declined'],
  executed: ['Exécuté', 'Executed'],
  PAYMENTS_DISABLED: ['Les paiements ne sont pas activés.', 'Payments are not enabled.'],
  ADMISSION_DISABLED: [
    'La billetterie ou l’accueil ne sont pas activés.',
    'Ticketing or check-in is not enabled.',
  ],
  PAYMENT_DUE: [
    'Paiement restant dû : consultez la trésorerie.',
    'Payment outstanding: contact the treasurer.',
  ],
  ON_SITE_PAYMENT_DUE: [
    'Paiement sur place restant dû ; ce billet ne confirme aucun encaissement.',
    'On-site payment outstanding; this ticket does not confirm payment.',
  ],
  PRICE_UNKNOWN: ['Un tarif reste à confirmer.', 'A price still needs confirmation.'],
  ADMISSION_ALLOWED: ['Entrée autorisée', 'Admission allowed'],
  REGISTRATION_NOT_ACCEPTED: ['Inscription GAME non acceptée.', 'GAME registration not accepted.'],
  REGULATION_ACCEPTANCE_REQUIRED: [
    'Règlement actuel non accepté.',
    'Current regulations not accepted.',
  ],
  ACCOUNT_UNAVAILABLE: ['Compte indisponible ou désactivé.', 'Account unavailable or disabled.'],
  TICKET_REVOKED: ['Billet révoqué.', 'Ticket revoked.'],
  UNKNOWN_TICKET: ['Billet inconnu.', 'Unknown ticket.'],
  WRONG_EDITION: ['Billet d’une autre édition.', 'Ticket belongs to another edition.'],
  PAYMENT_LATE: [
    'Échéance dépassée : intervention de la trésorerie requise.',
    'Payment overdue: treasurer review required.',
  ],
  BANK_CHANGE_CONFIRMATION_REQUIRED: [
    'Confirmez explicitement le changement de coordonnées bancaires.',
    'Explicitly confirm the bank details change.',
  ],
  REVISION_CONFLICT: [
    'Configuration modifiée ailleurs : rechargez la page.',
    'Settings changed elsewhere: reload the page.',
  ],
  MFA_REQUIRED: [
    'Une session authentifiée par MFA est requise.',
    'An MFA-authenticated session is required.',
  ],
  REAUTHENTICATE: [
    'Réauthentifiez-vous dans les paramètres de sécurité, puis réessayez.',
    'Reauthenticate in security settings, then retry.',
  ],
  FORBIDDEN: ['Accès refusé.', 'Access denied.'],
  NOT_FOUND: ['Ressource inaccessible.', 'Resource unavailable.'],
  INVALID_SCOPE: ['Périmètre invalide.', 'Invalid scope.'],
  IDEMPOTENCY_CONFLICT: [
    'Cette opération a déjà été utilisée avec un autre contenu.',
    'This operation was already used with different data.',
  ],
  PAYMENT_ALREADY_ALLOCATED: [
    'Montant déjà affecté ou insuffisant dans la transaction.',
    'Amount already allocated or insufficient funds in transaction.',
  ],
  PARTIAL_PAYMENTS_DISABLED: [
    'Les paiements partiels ne sont pas autorisés.',
    'Partial payments are not allowed.',
  ],
  COLLECTIVE_PAYMENTS_DISABLED: [
    'Les paiements collectifs ne sont pas autorisés.',
    'Collective payments are not allowed.',
  ],
  PAYMENT_METHOD_DISABLED: ['Moyen de paiement non autorisé.', 'Payment method not allowed.'],
  ADJUSTMENT_NOT_ALLOWED: [
    'Ajustement hors des limites autorisées.',
    'Adjustment exceeds the allowed limits.',
  ],
  REFUND_EXCEEDS_PAID: [
    'Le remboursement dépasse les fonds disponibles.',
    'Refund exceeds available received funds.',
  ],
  REFUND_APPROVAL_REQUIRED: [
    'Le remboursement doit être approuvé avant son exécution.',
    'Refund must be approved before execution.',
  ],
  REFUND_FINAL: ['Ce remboursement est déjà finalisé.', 'This refund is already final.'],
  REFUND_PREVENTS_REVERSAL: [
    'Un remboursement empêche cette correction : consultez la trésorerie.',
    'A refund prevents this reversal: contact the treasurer.',
  ],
  ALREADY_REVERSED: ['Transaction déjà compensée.', 'Transaction already reversed.'],
  RETURNS_DISABLED: [
    'Sorties et retours désactivés, ou état incompatible.',
    'Exits and returns disabled, or incompatible attendance state.',
  ],
  NO_ARRIVAL: ['Aucune arrivée à corriger.', 'No arrival to correct.'],
  CURRENCY_FROZEN: [
    'La devise d’obligations existantes ne peut pas être modifiée.',
    'Currency of existing obligations cannot change.',
  ],
  INVALID_AMOUNT: ['Montant invalide.', 'Invalid amount.'],
  INVALID_INPUT: [
    'Données invalides : vérifiez tous les champs et les règles de configuration.',
    'Invalid data: check all fields and configuration rules.',
  ],
  RATE_LIMITED: ['Trop de tentatives. Réessayez plus tard.', 'Too many attempts. Try again later.'],
};
export function financeLabel(lang: 'fr' | 'en', code: string) {
  return (
    financeLabels[code]?.[lang === 'fr' ? 0 : 1] ||
    (lang === 'fr'
      ? 'Action indisponible. Vérifiez les informations ou contactez l’organisation.'
      : 'Action unavailable. Check the information or contact the organizers.')
  );
}
