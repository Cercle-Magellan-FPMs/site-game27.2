import nodemailer from 'nodemailer';
import { backendConfig } from '../config';
export async function mailReady() {
  try {
    const c = backendConfig();
    if (!c.smtpHost) return false;
    const transport = nodemailer.createTransport({
      host: c.smtpHost,
      port: c.smtpPort,
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
      connectionTimeout: 3000,
      socketTimeout: 3000,
    });
    await transport.verify();
    transport.close();
    return true;
  } catch {
    return false;
  }
}
