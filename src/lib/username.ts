/** Canonical public handle; never derived from email, legal name or Discord. */
const reserved = new Set([
  'admin',
  'administrator',
  'administrateur',
  'administration',
  'superadmin',
  'comitee',
  'committee',
  'staff',
  'magellan',
  'game',
  'support',
  'help',
  'contact',
  'security',
  'moderator',
  'moderateur',
  'system',
  'root',
  'api',
  'account',
  'anonymous',
  'deleted',
  'null',
  'undefined',
  'official',
  'officiel',
  'umons',
]);
export function canonicalUsername(input: string): string {
  const value = input.normalize('NFKC').trim().toLowerCase();
  if (
    !/^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$/.test(value) ||
    reserved.has(value) ||
    /^(game[0-9]+|(?:admin|magellan|staff|support|security)_[a-z0-9_]+)$/.test(value)
  )
    throw new Error('INVALID_USERNAME');
  return value;
}
