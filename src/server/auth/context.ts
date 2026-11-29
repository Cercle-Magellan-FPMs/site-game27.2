import { and, eq, gt } from 'drizzle-orm';
import { getAuth } from './index';
import { getDb } from '../db';
import * as s from '../db/schema';
export class AccessError extends Error {
  constructor(
    public code: string,
    public status = 403,
  ) {
    super(code);
  }
}
export type Principal = {
  user: typeof s.user.$inferSelect;
  session: typeof s.session.$inferSelect;
};
export async function requireUser(headers: Headers): Promise<Principal> {
  const current = await getAuth().api.getSession({ headers });
  if (!current) throw new AccessError('UNAUTHENTICATED', 401);
  const db = getDb();
  const [row] = await db
    .select({ user: s.user, session: s.session })
    .from(s.session)
    .innerJoin(s.user, eq(s.session.userId, s.user.id))
    .where(and(eq(s.session.id, current.session.id), gt(s.session.expiresAt, new Date())));
  if (!row || row.user.disabledAt) throw new AccessError('UNAUTHENTICATED', 401);
  if (!row.user.emailVerified) throw new AccessError('EMAIL_NOT_VERIFIED');
  return row;
}
export function requireRecent(principal: Principal) {
  if (principal.user.twoFactorEnabled && !principal.session.mfaVerifiedAt)
    throw new AccessError('MFA_REQUIRED');
  if (
    !principal.session.stepUpAt ||
    Date.now() - principal.session.stepUpAt.getTime() > 10 * 60 * 1000
  )
    throw new AccessError('REAUTHENTICATE');
}
