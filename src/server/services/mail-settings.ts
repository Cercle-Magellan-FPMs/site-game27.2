import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { symmetricEncrypt, symmetricDecrypt } from 'better-auth/crypto';
import { getDb } from '../db';
import * as s from '../db/schema';
import { authorize } from './permissions';
import { requireRecent, AccessError, type Principal } from '../auth/context';
import { gmailTransport, smtpEncryptionKey } from '../notifications/transport';
import { limit } from './rate-limit';
const editionInput = z.uuid();
export const gmailInput = z
  .object({
    editionId: z.uuid(),
    accountEmail: z
      .email()
      .max(254)
      .transform((v) => v.toLowerCase()),
    senderName: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[^\r\n<>]+$/),
    appPassword: z
      .string()
      .transform((v) => v.replace(/\s/g, ''))
      .pipe(z.string().min(16).max(16)),
  })
  .strict();
async function permit(actor: Principal, editionId: string, sensitive = false) {
  editionInput.parse(editionId);
  await authorize(actor, 'mail.manage', { editionId });
  if (sensitive) requireRecent(actor);
  const [edition] = await getDb()
    .select({ id: s.edition.id })
    .from(s.edition)
    .where(eq(s.edition.id, editionId));
  if (!edition) throw new AccessError('NOT_FOUND', 404);
}
export async function mailSettings(actor: Principal, editionId: string) {
  await permit(actor, editionId);
  const [row] = await getDb()
    .select({
      editionId: s.mailConfiguration.editionId,
      accountEmail: s.mailConfiguration.accountEmail,
      senderName: s.mailConfiguration.senderName,
      updatedAt: s.mailConfiguration.updatedAt,
    })
    .from(s.mailConfiguration)
    .where(eq(s.mailConfiguration.editionId, editionId));
  const [routing] = await getDb()
    .select({ id: s.siteSettings.mailEditionId })
    .from(s.siteSettings)
    .where(eq(s.siteSettings.id, 1));
  return {
    active: routing?.id === editionId,
    configured: !!row,
    configuration: row || null,
    encryptionReady: (process.env.SMTP_SETTINGS_SECRET?.length || 0) >= 32,
  };
}
export async function saveMailSettings(actor: Principal, input: unknown) {
  const value = gmailInput.parse(input);
  await permit(actor, value.editionId, true);
  await limit('smtp-config:' + actor.user.id, 5);
  const key = smtpEncryptionKey();
  const transport = gmailTransport(value.accountEmail, value.appPassword);
  try {
    await transport.verify();
  } catch {
    throw new AccessError('SMTP_CONNECTION_FAILED', 400);
  } finally {
    transport.close();
  }
  const passwordCiphertext = await symmetricEncrypt({ key, data: value.appPassword });
  await getDb().transaction(async (tx) => {
    await tx
      .insert(s.mailConfiguration)
      .values({
        editionId: value.editionId,
        accountEmail: value.accountEmail,
        senderName: value.senderName,
        passwordCiphertext,
        updatedBy: actor.user.id,
      })
      .onConflictDoUpdate({
        target: s.mailConfiguration.editionId,
        set: {
          accountEmail: value.accountEmail,
          senderName: value.senderName,
          passwordCiphertext,
          updatedBy: actor.user.id,
          updatedAt: new Date(),
        },
      });
    await tx.insert(s.auditEvent).values({
      actorId: actor.user.id,
      action: 'mail.configured',
      resourceId: value.editionId,
      editionId: value.editionId,
    });
  });
}
export async function testMailSettings(actor: Principal, editionId: string) {
  await permit(actor, editionId, true);
  await limit('smtp-test:' + actor.user.id, 3);
  const [row] = await getDb()
    .select()
    .from(s.mailConfiguration)
    .where(eq(s.mailConfiguration.editionId, editionId));
  if (!row) throw new AccessError('SMTP_NOT_CONFIGURED', 400);
  const password = await symmetricDecrypt({
    key: smtpEncryptionKey(),
    data: row.passwordCiphertext,
  });
  const transport = gmailTransport(row.accountEmail, password);
  try {
    await transport.sendMail({
      from: { name: row.senderName, address: row.accountEmail },
      to: row.accountEmail,
      subject: actor.user.language === 'en' ? 'GAME — SMTP test' : 'GAME — Test SMTP',
      text:
        actor.user.language === 'en'
          ? 'The GAME SMTP connection is configured.'
          : 'La connexion SMTP du GAME est configurée.',
    });
  } catch {
    throw new AccessError('SMTP_CONNECTION_FAILED', 400);
  } finally {
    transport.close();
  }
  await getDb()
    .insert(s.auditEvent)
    .values({ actorId: actor.user.id, action: 'mail.tested', resourceId: editionId, editionId });
}

export async function activateMailSettings(actor: Principal, editionId: string) {
  await permit(actor, editionId, true);
  await authorize(actor, 'site.manage', { editionId });
  await limit('smtp-activate:' + actor.user.id, 3);
  const [row] = await getDb()
    .select()
    .from(s.mailConfiguration)
    .where(eq(s.mailConfiguration.editionId, editionId));
  if (!row) throw new AccessError('SMTP_NOT_CONFIGURED', 400);
  const transport = gmailTransport(
    row.accountEmail,
    await symmetricDecrypt({ key: smtpEncryptionKey(), data: row.passwordCiphertext }),
  );
  try {
    await transport.verify();
  } catch {
    throw new AccessError('SMTP_CONNECTION_FAILED', 400);
  } finally {
    transport.close();
  }
  await getDb().transaction(async (tx) => {
    await tx
      .update(s.siteSettings)
      .set({ mailEditionId: editionId })
      .where(eq(s.siteSettings.id, 1));
    await tx
      .insert(s.auditEvent)
      .values({
        actorId: actor.user.id,
        action: 'mail.routing-changed',
        resourceId: editionId,
        editionId,
      });
  });
}
