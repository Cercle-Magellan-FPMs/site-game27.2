import {
  pgTable,
  text,
  unique,
  bigint,
  boolean,
  timestamp,
  uuid,
  integer,
  pgEnum,
  index,
  uniqueIndex,
  check,
  foreignKey,
  primaryKey,
  jsonb,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
const date = (name: string) => timestamp(name, { withTimezone: true });
export const scopeType = pgEnum('scope_type', ['platform', 'edition', 'tournament']);
export const user = pgTable(
  'app_user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    language: text('language').notNull().default('fr'),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    disabledAt: date('disabled_at'),
    deletionRequestedAt: date('deletion_requested_at'),
  },
  (t) => [
    check('user_language', sql`${t.language} in ('fr','en')`),
    index('user_search').on(t.lastName, t.firstName),
  ],
);
export const profile = pgTable(
  'profile',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    nickname: text('nickname'),
    discord: text('discord'),
    phone: text('phone'),
    phoneCountry: text('phone_country').notNull().default('BE'),
  },
  (t) => [check('phone_e164', sql`${t.phone} is null or ${t.phone} ~ '^[+][1-9][0-9]{5,14}$'`)],
);
export const session = pgTable(
  'auth_session',
  {
    id: text('id').primaryKey(),
    expiresAt: date('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    mfaVerifiedAt: date('mfa_verified_at'),
    stepUpAt: date('step_up_at'),
  },
  (t) => [index('session_user').on(t.userId)],
);
export const account = pgTable(
  'auth_account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: date('access_token_expires_at'),
    refreshTokenExpiresAt: date('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('account_user').on(t.userId),
    uniqueIndex('account_provider').on(t.providerId, t.accountId),
  ],
);
export const verification = pgTable(
  'auth_verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: date('expires_at').notNull(),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (t) => [index('verification_identifier').on(t.identifier)],
);
export const twoFactor = pgTable('auth_two_factor', {
  id: text('id').primaryKey(),
  secret: text('secret').notNull(),
  backupCodes: text('backup_codes').notNull(),
  userId: text('user_id')
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: 'cascade' }),
  verified: boolean('verified').default(true),
  failedVerificationCount: integer('failed_verification_count').default(0),
  lockedUntil: date('locked_until'),
});
export const rateLimit = pgTable('auth_rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});
export const edition = pgTable(
  'edition',
  {
    id: uuid('id').primaryKey(),
    legacyId: text('legacy_id').notNull().unique(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    year: integer('year').notNull(),
    startsAt: date('starts_at').notNull(),
    endsAt: date('ends_at').notNull(),
    timezone: text('timezone').notNull(),
    venue: jsonb('venue').$type<{ fr: string; en: string }>().notNull(),
    address: text('address').notNull(),
    status: text('status').notNull(),
  },
  (t) => [check('edition_dates', sql`${t.endsAt}>${t.startsAt}`)],
);
export const tournament = pgTable(
  'tournament',
  {
    id: uuid('id').primaryKey(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    legacyId: text('legacy_id').notNull().unique(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    confirmed: boolean('confirmed').notNull(),
    maxEntries: integer('max_entries'),
  },
  (t) => [
    uniqueIndex('tournament_slug').on(t.editionId, t.slug),
    unique('tournament_edition_id').on(t.editionId, t.id),
    check('tournament_capacity', sql`${t.maxEntries} is null or ${t.maxEntries}>0`),
  ],
);
export const roleDefinition = pgTable(
  'role_definition',
  {
    id: uuid('id').primaryKey(),
    name: text('name').notNull().unique(),
    scope: scopeType('scope').notNull(),
    administrative: boolean('administrative').notNull(),
    tournamentId: uuid('tournament_id').references(() => tournament.id),
  },
  (t) => [
    uniqueIndex('role_tournament').on(t.tournamentId),
    unique('role_id_scope').on(t.id, t.scope),
    unique('role_id_tournament').on(t.id, t.tournamentId),
    check(
      'role_scope_shape',
      sql`(${t.scope}='tournament' and ${t.tournamentId} is not null) or (${t.scope} in ('platform','edition') and ${t.tournamentId} is null)`,
    ),
  ],
);
export const permission = pgTable('permission', {
  id: text('id').primaryKey(),
  description: text('description').notNull(),
});
export const rolePermission = pgTable(
  'role_permission',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roleDefinition.id, { onDelete: 'cascade' }),
    permissionId: text('permission_id')
      .notNull()
      .references(() => permission.id),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionId] })],
);
export const roleAssignment = pgTable(
  'role_assignment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roleDefinition.id),
    scope: scopeType('scope').notNull(),
    editionId: uuid('edition_id').references(() => edition.id),
    tournamentId: uuid('tournament_id').references(() => tournament.id),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('assignment_user').on(t.userId),
    foreignKey({
      columns: [t.roleId, t.scope],
      foreignColumns: [roleDefinition.id, roleDefinition.scope],
    }),
    foreignKey({
      columns: [t.roleId, t.tournamentId],
      foreignColumns: [roleDefinition.id, roleDefinition.tournamentId],
    }),
    foreignKey({
      columns: [t.editionId, t.tournamentId],
      foreignColumns: [tournament.editionId, tournament.id],
    }),
    check(
      'assignment_shape',
      sql`(${t.scope}='platform' and ${t.editionId} is null and ${t.tournamentId} is null) or (${t.scope}='edition' and ${t.editionId} is not null and ${t.tournamentId} is null) or (${t.scope}='tournament' and ${t.editionId} is not null and ${t.tournamentId} is not null)`,
    ),
    uniqueIndex('assignment_unique').on(
      t.userId,
      t.roleId,
      t.scope,
      sql`coalesce(${t.editionId},'00000000-0000-0000-0000-000000000000'::uuid)`,
      sql`coalesce(${t.tournamentId},'00000000-0000-0000-0000-000000000000'::uuid)`,
    ),
  ],
);
export const auditEvent = pgTable(
  'audit_event',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: text('actor_id'),
    targetUserId: text('target_user_id'),
    action: text('action').notNull(),
    resourceId: text('resource_id'),
    editionId: uuid('edition_id'),
    tournamentId: uuid('tournament_id'),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [index('audit_date').on(t.createdAt), index('audit_edition').on(t.editionId)],
);

export const mailConfiguration = pgTable('mail_configuration', {
  editionId: uuid('edition_id')
    .primaryKey()
    .references(() => edition.id, { onDelete: 'cascade' }),
  accountEmail: text('account_email').notNull(),
  senderName: text('sender_name').notNull(),
  passwordCiphertext: text('password_ciphertext').notNull(),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: date('updated_at').notNull().defaultNow(),
});
