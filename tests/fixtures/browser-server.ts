import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { createServer } from 'node:http';
if (!new URL(process.env.TEST_DATABASE_URL || '').pathname.endsWith('/game_test'))
  throw new Error('Browser tests require an isolated game_test database');
const messages: { to: string; subject: string; text: string }[] = [];
const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ['AUTH', 'STARTTLS'],
  onData(stream, _session, callback) {
    simpleParser(stream)
      .then((m) => {
        messages.push({
          to: Array.isArray(m.to) ? m.to[0].text : m.to?.text || '',
          subject: m.subject || '',
          text: m.text || '',
        });
        callback();
      })
      .catch(callback);
  },
});
smtp.listen(2526, '127.0.0.1');
const inbox = createServer((_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(messages));
});
inbox.listen(18026, '127.0.0.1');
const mediaFolder = await mkdtemp(join(tmpdir(), 'game-browser-media-'));
const child = spawn(process.execPath, ['dist/server/entry.mjs'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    MEDIA_STORAGE_DIR: mediaFolder,
    BETTER_AUTH_SECRET: randomBytes(48).toString('base64url'),
    BETTER_AUTH_URL: 'http://127.0.0.1:4321',
    APP_ENV: 'test',
    PUBLIC_SIGNUP_ENABLED: 'true',
    REAL_DATA_COLLECTION_ENABLED: 'true',
    EVENT_REGISTRATIONS_ENABLED: 'true',
    PAYMENTS_ENABLED: 'true',
    TICKETING_ENABLED: 'true',
    CHECK_IN_ENABLED: 'true',
    FOOD_MENU_ENABLED: 'true',
    FOOD_RESERVATIONS_ENABLED: 'true',
    FOOD_KITCHEN_ENABLED: 'true',
    BADGE_EXPORTS_ENABLED: 'true', // Isolated fictional accounts only; deployment remains closed.
    NOTIFICATION_EMAILS_ENABLED: 'false',
    NOTIFICATION_WORKER_ENABLED: 'false',
    SMTP_DELIVERY_MODE: 'capture',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: '2526',
    HOST: '127.0.0.1',
    PORT: '4321',
  },
});
function stop() {
  child.kill();
  smtp.close();
  inbox.close();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
child.on('exit', async (code) => {
  await rm(mediaFolder, { recursive: true, force: true });
  smtp.close();
  inbox.close();
  process.exitCode = code || 0;
});
