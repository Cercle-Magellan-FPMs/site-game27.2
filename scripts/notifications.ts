import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { getDb, closePool } from '../src/server/db';
import * as s from '../src/server/db/schema';
import { processNotificationBatch } from '../src/server/participation/notifications';
const mode = process.argv[2] || 'once';
try {
  if (mode === 'retry-dead') {
    const id = z.uuid().parse(process.argv[3]);
    await getDb().transaction(async (tx) => {
      const [row] = await tx
        .select({ outbox: s.notificationOutbox, notice: s.notification })
        .from(s.notificationOutbox)
        .innerJoin(s.notification, eq(s.notification.id, s.notificationOutbox.notificationId))
        .where(eq(s.notificationOutbox.id, id))
        .for('update');
      if (!row || row.outbox.state !== 'dead') throw Error('Only dead tasks can be retried');
      await tx
        .update(s.notificationOutbox)
        .set({
          state: 'pending',
          attempts: 0,
          nextAttemptAt: new Date(),
          leaseId: null,
          lockedAt: null,
          lastErrorCode: null,
        })
        .where(and(eq(s.notificationOutbox.id, id), eq(s.notificationOutbox.state, 'dead')));
      await tx
        .insert(s.auditEvent)
        .values({
          actorId: null,
          action: 'notification.retry-requested',
          resourceId: id,
          editionId: row.notice.editionId,
          tournamentId: row.notice.tournamentId,
        });
    });
    console.log('Failed task requeued. Delivery still follows the operator email gate.');
  } else if (mode === 'once') {
    if (process.env.NOTIFICATION_EMAILS_ENABLED !== 'true')
      console.log('Event email sending is paused; no task was claimed.');
    else console.log(JSON.stringify(await processNotificationBatch()));
  } else throw Error('Usage: npm run notifications -- once | retry-dead UUID');
} catch {
  console.error('Notification operation failed; inspect private operator diagnostics.');
  process.exitCode = 1;
} finally {
  await closePool();
}
