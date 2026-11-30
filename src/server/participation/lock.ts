import { sql } from 'drizzle-orm';
import type { DbTransaction } from '../db';
export async function lockEdition(tx: DbTransaction, editionId: string) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${'game-participation:' + editionId}, 0))`,
  );
}
