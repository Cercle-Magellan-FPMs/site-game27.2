import nodemailer from 'nodemailer';
import { symmetricDecrypt } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import { backendConfig } from '../config';
import { getDb } from '../db';
import { mailConfiguration } from '../db/schema';
import { resourceIds } from '../db/resource-ids';
import { contentRepository } from '../../lib/content-repository';
export function smtpEncryptionKey() {
  const key = process.env.SMTP_SETTINGS_SECRET;
  if (!key || key.length < 32) throw new Error('SMTP settings encryption unavailable');
  return key;
}
export function gmailTransport(accountEmail: string, password: string) {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: accountEmail, pass: password },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    logger: false,
    debug: false,
  });
}
export async function activeMailEditionId() {
  const edition = await contentRepository.getFeaturedEdition();
  return edition ? resourceIds[edition.id as keyof typeof resourceIds] : undefined;
}
async function activeSettings() {
  if (!process.env.SMTP_SETTINGS_SECRET) return undefined;
  const editionId = await activeMailEditionId();
  if (!editionId) return undefined;
  const [row] = await getDb()
    .select()
    .from(mailConfiguration)
    .where(eq(mailConfiguration.editionId, editionId));
  return row;
}
export async function mailStatus() {
  try {
    if (await activeSettings()) return { configured: true, capture: false };
    const c = backendConfig();
    return { configured: !!c.smtpHost, capture: c.mailCapture };
  } catch {
    return { configured: false, capture: false };
  }
}
export async function createMailTransport() {
  const row = await activeSettings();
  if (row) {
    const password = await symmetricDecrypt({
      key: smtpEncryptionKey(),
      data: row.passwordCiphertext,
    });
    return {
      transport: gmailTransport(row.accountEmail, password),
      from: { name: row.senderName, address: row.accountEmail },
    };
  }
  const c = backendConfig();
  if (!c.smtpHost) throw new Error('SMTP not configured');
  return {
    from: c.smtpFrom,
    transport: nodemailer.createTransport({
      host: c.smtpHost,
      port: c.smtpPort,
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
      requireTLS: process.env.SMTP_REQUIRE_TLS === 'true',
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      logger: false,
      debug: false,
    }),
  };
}
