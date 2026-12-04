import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getDb, type DbTransaction as Tx } from '../db';
import * as s from '../db/schema';
import { createMailTransport } from '../notifications/transport';
import { backendConfig } from '../config';
export const notificationCopy = {
  'food-reserved': ['Réservation restauration confirmée', 'Catering reservation confirmed'],
  'food-changed': ['Réservation restauration modifiée', 'Catering reservation updated'],
  'food-cancelled': ['Réservation restauration annulée', 'Catering reservation cancelled'],
  'food-preparing': ['Votre commande est en préparation', 'Your order is being prepared'],
  'food-ready': ['Votre commande est prête', 'Your order is ready'],
  'food-collected': ['Retrait de votre commande confirmé', 'Your collection was confirmed'],
  'food-no-show': ['Commande non retirée', 'Order not collected'],
  'amount-due': [
    'Votre récapitulatif financier est disponible',
    'Your financial summary is available',
  ],
  'payment-confirmed': ['Paiement reçu ou partiel enregistré', 'Full or partial payment recorded'],
  'financial-adjustment': ['Votre montant dû a été ajusté', 'Your balance has been adjusted'],
  'waiver-granted': ['Gratuité accordée', 'Fee waiver granted'],
  'refund-approved': ['Remboursement approuvé', 'Refund approved'],
  'refund-executed': ['Remboursement exécuté', 'Refund completed'],
  'ticket-available': ['Votre billet est disponible', 'Your ticket is available'],
  'ticket-revoked': ['Votre billet a été révoqué', 'Your ticket was revoked'],
  'ticket-replaced': ['Votre billet a été remplacé', 'Your ticket was replaced'],
  'payment-reminder': ['Échéance de paiement à venir', 'Payment deadline approaching'],
  'team-invitation': ['Invitation à rejoindre une équipe', 'Invitation to join a team'],
  'invitation-accepted': ['Invitation acceptée', 'Invitation accepted'],
  'invitation-declined': ['Invitation refusée', 'Invitation declined'],
  'captain-transferred': ['Nouveau capitaine', 'New team captain'],
  'team-changed': ['Votre équipe a changé', 'Your team has changed'],
  'participation-requested': [
    'Confirmez votre participation au tournoi',
    'Confirm your tournament participation',
  ],
  'registration-submitted': ['Inscription soumise', 'Registration submitted'],
  'registration-accepted': ['Inscription acceptée', 'Registration accepted'],
  'registration-rejected': ['Inscription refusée', 'Registration declined'],
  'registration-waitlisted': ['Inscription sur liste d’attente', 'Registration waitlisted'],
  'registration-promoted': ['Une place est disponible', 'A place is available'],
  'registration-cancelled': ['Inscription annulée', 'Registration cancelled'],
  'registration-disqualified': ['Inscription disqualifiée', 'Entry disqualified'],
  'tournament-changed': ['Les modalités du tournoi ont changé', 'Tournament settings have changed'],
  'actions-required': ['Des actions restent à effectuer', 'You have pending actions'],
  'organizer-message': ['Message de l’organisation', 'Message from the organizers'],
  'contact-request': ['Demande de contact pour une équipe', 'Team contact request'],
} as const;
export type NotificationKind = keyof typeof notificationCopy;
type Scope = {
  editionId: string;
  tournamentId?: string | null;
  teamId?: string | null;
  entryId?: string;
};
export async function notify(
  tx: Tx,
  userId: string,
  kind: NotificationKind,
  dedupKey: string,
  scope: Scope,
  data: Record<string, unknown> = {},
) {
  const [n] = await tx
    .insert(s.notification)
    .values({ userId, kind, dedupKey, ...scope, data })
    .onConflictDoNothing()
    .returning({ id: s.notification.id });
  if (n)
    await tx.insert(s.notificationOutbox).values({ notificationId: n.id }).onConflictDoNothing();
}
export async function notifyMembers(
  tx: Tx,
  teamId: string,
  kind: NotificationKind,
  key: string,
  data: Record<string, unknown> = {},
) {
  const [t] = await tx.select().from(s.team).where(eq(s.team.id, teamId));
  if (!t) return;
  const members = await tx
    .select({ id: s.teamMembership.userId })
    .from(s.teamMembership)
    .where(and(eq(s.teamMembership.teamId, teamId), isNull(s.teamMembership.leftAt)));
  for (const m of members)
    await notify(tx, m.id, kind, key, { editionId: t.editionId, teamId }, data);
}
export function renderNotification(
  n: Pick<typeof s.notification.$inferSelect, 'kind' | 'data'>,
  language: 'fr' | 'en',
) {
  const copy = notificationCopy[n.kind as NotificationKind] || notificationCopy['actions-required'];
  const subject = copy[language === 'fr' ? 0 : 1];
  const message = n.data.message as { fr?: string; en?: string } | undefined;
  const text =
    message?.[language] ||
    (language === 'fr'
      ? 'Consultez votre espace participant pour les détails et les actions à effectuer.'
      : 'Open your participant dashboard for details and required actions.');
  return { subject, text };
}
export async function processNotificationBatch(
  options: {
    limit?: number;
    deliver?: (
      to: string,
      language: 'fr' | 'en',
      n: typeof s.notification.$inferSelect,
    ) => Promise<void>;
    now?: Date;
  } = {},
) {
  const now = options.now || new Date(),
    lease = randomUUID();
  const claimed = await getDb().transaction(async (tx) => {
    const r = await tx.execute(
      sql`select id from notification_outbox where (state='pending' and next_attempt_at<=${now}) or (state='sending' and locked_at<${new Date(now.getTime() - 300000)}) order by next_attempt_at,id for update skip locked limit ${Math.max(1, Math.min(options.limit || 10, 50))}`,
    );
    const ids = (r.rows as { id: string }[]).map((r) => r.id);
    if (!ids.length) return [];
    return tx
      .update(s.notificationOutbox)
      .set({
        state: 'sending',
        leaseId: lease,
        lockedAt: now,
        attempts: sql`${s.notificationOutbox.attempts}+1`,
      })
      .where(inArray(s.notificationOutbox.id, ids))
      .returning();
  });
  for (const task of claimed) {
    const [target] = await getDb()
      .select({ n: s.notification, u: s.user })
      .from(s.notification)
      .innerJoin(s.user, eq(s.notification.userId, s.user.id))
      .where(eq(s.notification.id, task.notificationId));
    const where = and(
      eq(s.notificationOutbox.id, task.id),
      eq(s.notificationOutbox.leaseId, lease),
    );
    if (!target || target.u.disabledAt || target.u.deletionRequestedAt || !target.u.emailVerified) {
      await getDb()
        .update(s.notificationOutbox)
        .set({ state: 'discarded', leaseId: null, lockedAt: null })
        .where(where);
      continue;
    }
    try {
      const language = target.u.language === 'en' ? 'en' : 'fr';
      if (options.deliver) await options.deliver(target.u.email, language, target.n);
      else {
        if (process.env.NOTIFICATION_EMAILS_ENABLED !== 'true') throw Error('DELIVERY_DISABLED');
        const { transport, from } = await createMailTransport();
        const { subject, text } = renderNotification(target.n, language),
          url = new URL(`/${language}/account/play/notifications/`, backendConfig().baseUrl).href;
        const escape = (v: string) =>
          v.replace(
            /[&<>"']/g,
            (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
          );
        try {
          await transport.sendMail({
            from,
            to: target.u.email,
            subject: 'GAME — ' + subject,
            messageId: `<game-notification-${target.n.id}@${new URL(backendConfig().baseUrl).hostname}>`,
            text: subject + '\n' + text + '\n' + url,
            html: `<html lang="${language}"><body style="background:#00040b;color:#fff4da;padding:32px;font-family:sans-serif"><h1 style="color:#42e1dd">GAME</h1><h2>${escape(subject)}</h2><p>${escape(text)}</p><p><a style="color:#52dfae" href="${escape(url)}">${language === 'fr' ? 'Mon espace participant' : 'My participant dashboard'}</a></p></body></html>`,
          });
        } finally {
          transport.close();
        }
      }
      await getDb()
        .update(s.notificationOutbox)
        .set({
          state: 'sent',
          sentAt: new Date(),
          leaseId: null,
          lockedAt: null,
          lastErrorCode: null,
        })
        .where(where);
    } catch {
      await getDb()
        .update(s.notificationOutbox)
        .set({
          state: task.attempts >= 8 ? 'dead' : 'pending',
          nextAttemptAt: new Date(
            now.getTime() + Math.min(3600000, 15000 * 2 ** (task.attempts - 1)),
          ),
          leaseId: null,
          lockedAt: null,
          lastErrorCode: 'SMTP_FAILED',
        })
        .where(where);
    }
  }
  return { claimed: claimed.length };
}
let timer: ReturnType<typeof setInterval> | undefined;
export function ensureNotificationWorker() {
  if (
    timer ||
    process.env.APP_ENV === 'test' ||
    process.env.NOTIFICATION_WORKER_ENABLED !== 'true' ||
    process.env.NOTIFICATION_EMAILS_ENABLED !== 'true' ||
    !process.env.DATABASE_URL
  )
    return;
  let running = false;
  timer = setInterval(() => {
    if (running) return;
    running = true;
    void processNotificationBatch()
      .catch(() => console.error('Notification dispatch unavailable'))
      .finally(() => {
        running = false;
      });
  }, 15000);
  timer.unref();
}
