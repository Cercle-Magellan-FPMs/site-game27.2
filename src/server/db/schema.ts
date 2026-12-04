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
    username: text('username').unique(),
    bio: text('bio'),
    avatarKey: text('avatar_key'),
    discoverable: boolean('discoverable').notNull().default(false),
    discord: text('discord'),
    phone: text('phone'),
    phoneCountry: text('phone_country').notNull().default('BE'),
  },
  (t) => [
    check('phone_e164', sql`${t.phone} is null or ${t.phone} ~ '^[+][1-9][0-9]{5,14}$'`),
    check(
      'profile_username_format',
      sql`${t.username} is null or ${t.username} ~ '^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$'`,
    ),
    check(
      'profile_avatar_key',
      sql`${t.avatarKey} is null or ${t.avatarKey} ~ '^[0-9a-f-]{36}[.]webp$'`,
    ),
    check('profile_bio_length', sql`${t.bio} is null or char_length(${t.bio}) <= 280`),
  ],
);
// Names stay reserved after renaming or deletion; identity references remain immutable UUIDs.
export const usernameClaim = pgTable(
  'username_claim',
  {
    username: text('username').primaryKey(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    claimedAt: date('claimed_at').notNull().defaultNow(),
  },
  (t) => [
    check('username_claim_format', sql`${t.username} ~ '^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$'`),
    index('username_claim_user').on(t.userId),
  ],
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
    reason: text('reason'),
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

export const cmsResource = pgTable(
  'cms_resource',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    tournamentId: uuid('tournament_id').references(() => tournament.id),
    kind: text('kind').notNull(),
    key: text('key').notNull(),
    draft: jsonb('draft').$type<Record<string, unknown>>().notNull(),
    published: jsonb('published').$type<Record<string, unknown>>(),
    state: text('state').notNull().default('draft'),
    revision: integer('revision').notNull().default(1),
    publishedRevision: integer('published_revision'),
    order: integer('sort_order').notNull().default(0),
    review: jsonb('review').$type<string[]>().notNull().default([]),
    aliases: jsonb('aliases').$type<string[]>().notNull().default([]),
    deletedAt: date('deleted_at'),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (t) => [
    unique('cms_resource_key').on(t.editionId, t.kind, t.key),
    index('cms_publication').on(t.editionId, t.kind, t.state),
    check('cms_state', sql`${t.state} in ('draft','published','archived')`),
    foreignKey({
      columns: [t.editionId, t.tournamentId],
      foreignColumns: [tournament.editionId, tournament.id],
    }),
  ],
);
export const cmsRoute = pgTable(
  'cms_route',
  {
    kind: text('kind').notNull(),
    scopeId: uuid('scope_id').notNull(),
    slug: text('slug').notNull(),
    resourceId: uuid('resource_id')
      .notNull()
      .references(() => cmsResource.id),
  },
  (t) => [primaryKey({ columns: [t.kind, t.scopeId, t.slug] })],
);
export const siteSettings = pgTable(
  'site_settings',
  {
    id: integer('id').primaryKey().default(1),
    featuredEditionId: uuid('featured_edition_id').references(() => edition.id),
    mailEditionId: uuid('mail_edition_id').references(() => edition.id),
  },
  (t) => [check('site_singleton', sql`${t.id}=1`)],
);
export const formVersion = pgTable(
  'form_version',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tournamentId: uuid('tournament_id')
      .notNull()
      .references(() => tournament.id),
    version: integer('version').notNull(),
    state: text('state').notNull().default('draft'),
    definition: jsonb('definition').$type<Record<string, unknown>>().notNull(),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('form_version_number').on(t.tournamentId, t.version),
    unique('form_version_tournament_id').on(t.tournamentId, t.id),
    check('form_state', sql`${t.state} in ('draft','published')`),
  ],
);
export const mediaAsset = pgTable(
  'media_asset',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    tournamentId: uuid('tournament_id').references(() => tournament.id),
    key: text('storage_key').notNull().unique(),
    thumbnailKey: text('thumbnail_key'),
    mime: text('mime').notNull(),
    size: integer('size').notNull(),
    width: integer('width'),
    height: integer('height'),
    alt: jsonb('alt').$type<{ fr: string; en?: string }>().notNull(),
    category: text('category').notNull(),
    public: boolean('public').notNull().default(false),
    approved: boolean('approved').notNull().default(false),
    rightsReference: text('rights_reference'),
    proofId: uuid('proof_id'),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('media_edition').on(t.editionId),
    unique('media_edition_id').on(t.editionId, t.id),
    foreignKey({
      columns: [t.editionId, t.tournamentId],
      foreignColumns: [tournament.editionId, tournament.id],
    }),
  ],
);
export const mediaReference = pgTable(
  'media_reference',
  {
    resourceId: uuid('resource_id')
      .notNull()
      .references(() => cmsResource.id, { onDelete: 'cascade' }),
    mediaId: uuid('media_id')
      .notNull()
      .references(() => mediaAsset.id),
  },
  (t) => [primaryKey({ columns: [t.resourceId, t.mediaId] })],
);
export const cmsImport = pgTable('cms_import', {
  key: text('key').primaryKey(),
  createdAt: date('created_at').notNull().defaultNow(),
});

// Phase 4: accounts, event registrations and tournament entries remain distinct.
export const eventRegistration = pgTable(
  'event_registration',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    state: text('state').notNull().default('pending'),
    lookingForTeam: boolean('looking_for_team').notNull().default(false),
    submittedAt: date('submitted_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
    decidedBy: text('decided_by').references(() => user.id),
  },
  (t) => [
    unique('event_registration_user').on(t.editionId, t.userId),
    unique('event_registration_scope').on(t.editionId, t.id),
    index('event_registration_state').on(t.editionId, t.state),
    check(
      'event_registration_state_check',
      sql`${t.state} in ('pending','accepted','rejected','cancelled')`,
    ),
  ],
);
export const team = pgTable(
  'team',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    captainUserId: text('captain_user_id').references(() => user.id),
    state: text('state').notNull().default('active'),
    lookingForPlayers: boolean('looking_for_players').notNull().default(false),
    logoKey: text('logo_key'),
    logoThumbnailKey: text('logo_thumbnail_key'),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (t) => [
    unique('team_scope').on(t.editionId, t.id),
    uniqueIndex('team_active_name')
      .on(t.editionId, t.nameKey)
      .where(sql`${t.state}='active'`),
    index('team_captain').on(t.captainUserId),
    check('team_state_check', sql`${t.state} in ('active','dissolved')`),
    check('team_captain_required', sql`${t.state}<>'active' or ${t.captainUserId} is not null`),
  ],
);
export const teamMembership = pgTable(
  'team_membership',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    teamId: uuid('team_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    joinedAt: date('joined_at').notNull().defaultNow(),
    leftAt: date('left_at'),
  },
  (t) => [
    unique('team_membership_user').on(t.teamId, t.userId),
    unique('team_membership_scope').on(t.editionId, t.teamId, t.userId),
    foreignKey({ columns: [t.editionId, t.teamId], foreignColumns: [team.editionId, team.id] }),
    index('team_membership_user_index').on(t.userId),
  ],
);
export const teamInvitation = pgTable(
  'team_invitation',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    teamId: uuid('team_id').notNull(),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => user.id),
    targetUserId: text('target_user_id').references(() => user.id),
    targetEmailHash: text('target_email_hash'),
    state: text('state').notNull().default('pending'),
    expiresAt: date('expires_at').notNull(),
    createdAt: date('created_at').notNull().defaultNow(),
    answeredAt: date('answered_at'),
  },
  (t) => [
    unique('team_invitation_scope').on(t.editionId, t.id),
    foreignKey({ columns: [t.editionId, t.teamId], foreignColumns: [team.editionId, team.id] }),
    check('invitation_target', sql`(${t.targetUserId} is null) <> (${t.targetEmailHash} is null)`),
    check(
      'invitation_state',
      sql`${t.state} in ('pending','accepted','declined','revoked','expired')`,
    ),
    index('invitation_recipient').on(t.targetUserId, t.state),
    index('invitation_email_recipient').on(t.targetEmailHash, t.state),
    index('invitation_team').on(t.teamId, t.state),
  ],
);
export const tournamentEntry = pgTable(
  'tournament_entry',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    tournamentId: uuid('tournament_id').notNull(),
    individualUserId: text('individual_user_id').references(() => user.id),
    teamId: uuid('team_id'),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    mode: text('mode').notNull(),
    state: text('state').notNull().default('draft'),
    formVersionId: uuid('form_version_id'),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
    revision: integer('revision').notNull().default(1),
    createdAt: date('created_at').notNull().defaultNow(),
    submittedAt: date('submitted_at'),
    waitlistedAt: date('waitlisted_at'),
    updatedAt: date('updated_at').notNull().defaultNow(),
    decidedBy: text('decided_by').references(() => user.id),
  },
  (t) => [
    unique('entry_scope').on(t.editionId, t.tournamentId, t.id),
    unique('entry_edition_scope').on(t.editionId, t.id),
    unique('entry_tournament_scope').on(t.tournamentId, t.id),
    unique('entry_team_scope').on(t.id, t.teamId),
    foreignKey({
      columns: [t.editionId, t.tournamentId],
      foreignColumns: [tournament.editionId, tournament.id],
    }),
    foreignKey({ columns: [t.editionId, t.teamId], foreignColumns: [team.editionId, team.id] }),
    foreignKey({
      columns: [t.tournamentId, t.formVersionId],
      foreignColumns: [formVersion.tournamentId, formVersion.id],
    }),
    check(
      'entry_state',
      sql`${t.state} in ('draft','pending','accepted','waitlisted','rejected','cancelled','disqualified')`,
    ),
    check(
      'entry_owner',
      sql`(${t.mode}='individual' and ${t.individualUserId} is not null and ${t.teamId} is null) or (${t.mode} in ('duo','team') and ${t.individualUserId} is null and ${t.teamId} is not null)`,
    ),
    uniqueIndex('entry_active_individual')
      .on(t.tournamentId, t.individualUserId)
      .where(sql`${t.state} in ('draft','pending','accepted','waitlisted')`),
    uniqueIndex('entry_active_team')
      .on(t.tournamentId, t.teamId)
      .where(sql`${t.state} in ('draft','pending','accepted','waitlisted')`),
    index('entry_capacity').on(t.tournamentId, t.state, t.waitlistedAt, t.id),
  ],
);
export const entryPlayer = pgTable(
  'entry_player',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    tournamentId: uuid('tournament_id').notNull(),
    entryId: uuid('entry_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    teamId: uuid('team_id'),
    position: text('position').notNull(),
    active: boolean('active').notNull().default(false),
    confirmedAt: date('confirmed_at'),
    initialConfirmationAt: date('initial_confirmation_at'),
    eligibilityConfirmed: boolean('eligibility_confirmed').notNull().default(false),
    regulationHash: text('regulation_hash'),
    withdrawnAt: date('withdrawn_at'),
  },
  (t) => [
    unique('entry_player_user').on(t.entryId, t.userId),
    foreignKey({
      columns: [t.editionId, t.tournamentId, t.entryId],
      foreignColumns: [tournamentEntry.editionId, tournamentEntry.tournamentId, tournamentEntry.id],
    }),
    foreignKey({
      columns: [t.entryId, t.teamId],
      foreignColumns: [tournamentEntry.id, tournamentEntry.teamId],
    }),
    foreignKey({
      columns: [t.editionId, t.teamId, t.userId],
      foreignColumns: [teamMembership.editionId, teamMembership.teamId, teamMembership.userId],
    }),
    uniqueIndex('entry_player_active')
      .on(t.tournamentId, t.userId)
      .where(sql`${t.active}`),
    index('entry_player_personal').on(t.userId, t.entryId),
    check('entry_player_position', sql`${t.position} in ('starter','substitute')`),
    check(
      'entry_player_confirmation',
      sql`not ${t.active} or (${t.confirmedAt} is not null and ${t.eligibilityConfirmed} and ${t.regulationHash} is not null)`,
    ),
  ],
);
export const formResponse = pgTable(
  'form_response',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    tournamentId: uuid('tournament_id').notNull(),
    entryId: uuid('entry_id').notNull(),
    formVersionId: uuid('form_version_id').notNull(),
    userId: text('user_id'),
    scope: text('scope').notNull(),
    revision: integer('revision').notNull(),
    answers: jsonb('answers').$type<Record<string, unknown>>().notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.editionId, t.tournamentId, t.entryId],
      foreignColumns: [tournamentEntry.editionId, tournamentEntry.tournamentId, tournamentEntry.id],
    }),
    foreignKey({
      columns: [t.tournamentId, t.formVersionId],
      foreignColumns: [formVersion.tournamentId, formVersion.id],
    }),
    foreignKey({
      columns: [t.entryId, t.userId],
      foreignColumns: [entryPlayer.entryId, entryPlayer.userId],
    }),
    check(
      'form_response_scope',
      sql`(${t.scope}='individual' and ${t.userId} is not null) or (${t.scope}='collective' and ${t.userId} is null)`,
    ),
    uniqueIndex('form_response_revision').on(
      t.entryId,
      t.formVersionId,
      t.scope,
      sql`coalesce(${t.userId},'')`,
      t.revision,
    ),
  ],
);
export const regulationAcceptance = pgTable(
  'regulation_acceptance',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    tournamentId: uuid('tournament_id'),
    hash: text('hash').notNull(),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
    language: text('language').notNull(),
    acceptedAt: date('accepted_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.editionId, t.tournamentId],
      foreignColumns: [tournament.editionId, tournament.id],
    }),
    uniqueIndex('regulation_acceptance_version').on(
      t.userId,
      t.editionId,
      sql`coalesce(${t.tournamentId},'00000000-0000-0000-0000-000000000000'::uuid)`,
      t.hash,
    ),
    check('regulation_language', sql`${t.language} in ('fr','en')`),
  ],
);
export const registrationHistory = pgTable(
  'registration_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    tournamentId: uuid('tournament_id'),
    eventRegistrationId: uuid('event_registration_id'),
    teamId: uuid('team_id'),
    entryId: uuid('entry_id'),
    invitationId: uuid('invitation_id'),
    actorId: text('actor_id').references(() => user.id),
    action: text('action').notNull(),
    reason: text('reason'),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.editionId, t.tournamentId],
      foreignColumns: [tournament.editionId, tournament.id],
    }),
    foreignKey({
      columns: [t.editionId, t.eventRegistrationId],
      foreignColumns: [eventRegistration.editionId, eventRegistration.id],
    }),
    foreignKey({ columns: [t.editionId, t.teamId], foreignColumns: [team.editionId, team.id] }),
    foreignKey({
      columns: [t.editionId, t.entryId],
      foreignColumns: [tournamentEntry.editionId, tournamentEntry.id],
    }),
    foreignKey({
      columns: [t.editionId, t.invitationId],
      foreignColumns: [teamInvitation.editionId, teamInvitation.id],
    }),
    index('registration_history_scope').on(t.editionId, t.createdAt),
  ],
);
export const notification = pgTable(
  'notification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    tournamentId: uuid('tournament_id'),
    teamId: uuid('team_id'),
    entryId: uuid('entry_id'),
    kind: text('kind').notNull(),
    dedupKey: text('dedup_key').notNull(),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: date('created_at').notNull().defaultNow(),
    readAt: date('read_at'),
  },
  (t) => [
    unique('notification_dedup').on(t.userId, t.dedupKey),
    foreignKey({
      columns: [t.editionId, t.tournamentId],
      foreignColumns: [tournament.editionId, tournament.id],
    }),
    foreignKey({ columns: [t.editionId, t.teamId], foreignColumns: [team.editionId, team.id] }),
    foreignKey({
      columns: [t.editionId, t.entryId],
      foreignColumns: [tournamentEntry.editionId, tournamentEntry.id],
    }),
    index('notification_inbox').on(t.userId, t.createdAt),
  ],
);
export const notificationOutbox = pgTable(
  'notification_outbox',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    notificationId: uuid('notification_id')
      .notNull()
      .unique()
      .references(() => notification.id),
    state: text('state').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: date('next_attempt_at').notNull().defaultNow(),
    lockedAt: date('locked_at'),
    leaseId: uuid('lease_id'),
    sentAt: date('sent_at'),
    lastErrorCode: text('last_error_code'),
  },
  (t) => [
    check('outbox_state', sql`${t.state} in ('pending','sending','sent','dead','discarded')`),
    index('outbox_dispatch').on(t.state, t.nextAttemptAt),
  ],
);

// Phase 5: financial ledger, admission credentials and append-only attendance.
export const paymentConfiguration = pgTable('payment_configuration', {
  editionId: uuid('edition_id')
    .primaryKey()
    .references(() => edition.id),
  revision: integer('revision').notNull().default(1),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedBy: text('updated_by').references(() => user.id),
  updatedAt: date('updated_at').notNull().defaultNow(),
});
export const financialOrder = pgTable(
  'financial_order',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    reference: text('reference').notNull().unique(),
    currency: text('currency').notNull(),
    pricingComplete: boolean('pricing_complete').notNull().default(false),
    exceptionState: text('exception_state').notNull().default('none'),
    exceptionReason: text('exception_reason'),
    deadline: date('deadline'),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('order_person').on(t.editionId, t.userId),
    unique('order_scope').on(t.editionId, t.id),
    check('order_currency', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  ],
);
export const tournamentPriceSnapshot = pgTable(
  'tournament_price_snapshot',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    tournamentId: uuid('tournament_id').notNull(),
    entryId: uuid('entry_id').notNull().unique(),
    data: jsonb('data').$type<Record<string, any>>().notNull(),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.editionId, t.tournamentId, t.entryId],
      foreignColumns: [tournamentEntry.editionId, tournamentEntry.tournamentId, tournamentEntry.id],
    }),
  ],
);
export const orderItem = pgTable(
  'order_item',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    orderId: uuid('order_id').notNull(),
    sourceKey: text('source_key').notNull(),
    tournamentId: uuid('tournament_id'),
    amountCents: integer('amount_cents').notNull(),
    snapshot: jsonb('snapshot').$type<Record<string, any>>().notNull(),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('item_source').on(t.orderId, t.sourceKey),
    unique('item_scope').on(t.editionId, t.id),
    foreignKey({
      columns: [t.editionId, t.orderId],
      foreignColumns: [financialOrder.editionId, financialOrder.id],
    }),
    foreignKey({
      columns: [t.editionId, t.tournamentId],
      foreignColumns: [tournament.editionId, tournament.id],
    }),
    check('item_nonnegative', sql`${t.amountCents} >= 0`),
  ],
);
export const paymentTransaction = pgTable(
  'payment_transaction',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull(),
    method: text('method').notNull(),
    reference: text('reference').notNull(),
    idempotencyKey: uuid('idempotency_key').notNull(),
    reversesId: uuid('reverses_id'),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    reason: text('reason').notNull(),
    receivedAt: date('received_at').notNull(),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('transaction_idempotency').on(t.editionId, t.idempotencyKey),
    unique('transaction_scope').on(t.editionId, t.id),
    unique('transaction_reversal').on(t.reversesId),
    uniqueIndex('receipt_unique_reference')
      .on(t.editionId, t.method, t.reference)
      .where(sql`${t.reversesId} is null`),
    foreignKey({ columns: [t.editionId, t.reversesId], foreignColumns: [t.editionId, t.id] }),
    check(
      'transaction_amount',
      sql`(${t.amountCents}>0 and ${t.reversesId} is null) or (${t.amountCents}<0 and ${t.reversesId} is not null)`,
    ),
    check('transaction_method', sql`${t.method} in ('bank','cash','correction')`),
    index('transaction_reference').on(t.editionId, t.reference),
  ],
);
export const paymentAllocation = pgTable(
  'payment_allocation',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    transactionId: uuid('transaction_id').notNull(),
    orderId: uuid('order_id').notNull(),
    amountCents: integer('amount_cents').notNull(),
    idempotencyKey: uuid('idempotency_key').notNull(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('allocation_idempotency').on(t.editionId, t.idempotencyKey),
    foreignKey({
      columns: [t.editionId, t.orderId],
      foreignColumns: [financialOrder.editionId, financialOrder.id],
    }),
    foreignKey({
      columns: [t.editionId, t.transactionId],
      foreignColumns: [paymentTransaction.editionId, paymentTransaction.id],
    }),
    check('allocation_nonzero', sql`${t.amountCents}<>0`),
    index('allocation_order').on(t.orderId),
  ],
);
export const financialAdjustment = pgTable(
  'financial_adjustment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    orderId: uuid('order_id').notNull(),
    itemId: uuid('item_id'),
    amountCents: integer('amount_cents').notNull(),
    kind: text('kind').notNull(),
    idempotencyKey: uuid('idempotency_key').notNull(),
    reason: text('reason').notNull(),
    actorId: text('actor_id').references(() => user.id),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('adjustment_idempotency').on(t.editionId, t.idempotencyKey),
    foreignKey({
      columns: [t.editionId, t.orderId],
      foreignColumns: [financialOrder.editionId, financialOrder.id],
    }),
    foreignKey({
      columns: [t.editionId, t.itemId],
      foreignColumns: [orderItem.editionId, orderItem.id],
    }),
    check('adjustment_kind', sql`${t.kind} in ('tariff','discount','waiver','correction')`),
    index('adjustment_order').on(t.orderId),
  ],
);
export const refund = pgTable(
  'refund',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    orderId: uuid('order_id').notNull(),
    amountCents: integer('amount_cents').notNull(),
    state: text('state').notNull().default('requested'),
    requestKey: uuid('request_key').notNull(),
    executionKey: uuid('execution_key').unique(),
    reason: text('reason').notNull(),
    requestedBy: text('requested_by')
      .notNull()
      .references(() => user.id),
    decidedBy: text('decided_by').references(() => user.id),
    executedBy: text('executed_by').references(() => user.id),
    createdAt: date('created_at').notNull().defaultNow(),
    executedAt: date('executed_at'),
  },
  (t) => [
    unique('refund_idempotency').on(t.editionId, t.requestKey),
    foreignKey({
      columns: [t.editionId, t.orderId],
      foreignColumns: [financialOrder.editionId, financialOrder.id],
    }),
    check('refund_amount', sql`${t.amountCents}>0`),
    check('refund_state', sql`${t.state} in ('requested','approved','rejected','executed')`),
    check(
      'refund_execution',
      sql`(${t.state}='executed')=(${t.executedAt} is not null and ${t.executionKey} is not null and ${t.executedBy} is not null)`,
    ),
    index('refund_order').on(t.orderId),
  ],
);
export const ticket = pgTable(
  'ticket',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    userId: text('user_id').notNull(),
    reference: text('reference').notNull().unique(),
    tokenHash: text('token_hash').notNull().unique(),
    tokenCiphertext: text('token_ciphertext').notNull(),
    state: text('state').notNull().default('valid'),
    generation: integer('generation').notNull().default(1),
    issuedAt: date('issued_at').notNull().defaultNow(),
    revokedAt: date('revoked_at'),
  },
  (t) => [
    unique('ticket_person').on(t.editionId, t.userId),
    unique('ticket_scope').on(t.editionId, t.id),
    foreignKey({
      columns: [t.editionId, t.userId],
      foreignColumns: [eventRegistration.editionId, eventRegistration.userId],
    }),
    check('ticket_state', sql`${t.state} in ('valid','revoked')`),
  ],
);
export const checkInEvent = pgTable(
  'check_in_event',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    ticketId: uuid('ticket_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    action: text('action').notNull(),
    method: text('method').notNull(),
    idempotencyKey: uuid('idempotency_key').notNull(),
    reason: text('reason').notNull(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('checkin_idempotency').on(t.editionId, t.idempotencyKey),
    foreignKey({
      columns: [t.editionId, t.ticketId],
      foreignColumns: [ticket.editionId, ticket.id],
    }),
    check('checkin_action', sql`${t.action} in ('arrive','exit','undo')`),
    check('checkin_method', sql`${t.method} in ('qr','reference','search','correction')`),
    index('checkin_person').on(t.editionId, t.userId, t.createdAt),
  ],
);

/** Visual badge categories confer no role or admission rights. */
export const badgeTemplate = pgTable(
  'badge_template',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    name: text('name').notNull(),
    logoMediaId: uuid('logo_media_id').references(() => mediaAsset.id),
    enabled: boolean('enabled').notNull().default(false),
    revision: integer('revision').notNull().default(0),
    config: jsonb('config').$type<import('../badges/model').BadgeConfig>().notNull(),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('badge_template_edition').on(table.editionId),
    check('badge_template_revision', sql`${table.revision} >= 0`),
    check('badge_template_name', sql`char_length(${table.name}) between 1 and 100`),
    check(
      'badge_template_logo_matches',
      sql`(${table.config}->>'logoMediaId') is not distinct from ${table.logoMediaId}::text`,
    ),
  ],
);

// Catering is a reservation domain, with no reference to financial orders or tickets.
export const foodConfiguration = pgTable(
  'food_configuration',
  {
    editionId: uuid('edition_id')
      .primaryKey()
      .references(() => edition.id),
    draft: jsonb('draft').$type<import('../catering/model').CateringConfig>().notNull(),
    published: jsonb('published').$type<import('../catering/model').CateringConfig>(),
    revision: integer('revision').notNull().default(0),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (t) => [check('food_configuration_revision', sql`${t.revision}>=0`)],
);
export const foodCategory = pgTable(
  'food_category',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    draft: jsonb('draft').$type<import('../catering/model').FoodCategory>().notNull(),
    published: jsonb('published').$type<import('../catering/model').FoodCategory>(),
    revision: integer('revision').notNull().default(0),
    archivedAt: date('archived_at'),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (t) => [
    unique('food_category_scope').on(t.editionId, t.id),
    index('food_category_edition').on(t.editionId),
    check('food_category_revision', sql`${t.revision}>=0`),
  ],
);
export const foodProduct = pgTable(
  'food_product',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    draft: jsonb('draft').$type<import('../catering/model').FoodProduct>().notNull(),
    published: jsonb('published').$type<import('../catering/model').FoodProduct>(),
    draftCategoryId: uuid('draft_category_id'),
    publishedCategoryId: uuid('published_category_id'),
    draftPhotoId: uuid('draft_photo_id'),
    publishedPhotoId: uuid('published_photo_id'),
    stockTotal: integer('stock_total'),
    revision: integer('revision').notNull().default(0),
    publishedVersion: integer('published_version').notNull().default(0),
    archivedAt: date('archived_at'),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (t) => [
    unique('food_product_scope').on(t.editionId, t.id),
    index('food_product_edition').on(t.editionId),
    foreignKey({
      columns: [t.editionId, t.draftCategoryId],
      foreignColumns: [foodCategory.editionId, foodCategory.id],
    }),
    foreignKey({
      columns: [t.editionId, t.publishedCategoryId],
      foreignColumns: [foodCategory.editionId, foodCategory.id],
    }),
    foreignKey({
      columns: [t.editionId, t.draftPhotoId],
      foreignColumns: [mediaAsset.editionId, mediaAsset.id],
    }),
    foreignKey({
      columns: [t.editionId, t.publishedPhotoId],
      foreignColumns: [mediaAsset.editionId, mediaAsset.id],
    }),
    check('food_product_revision', sql`${t.revision}>=0 and ${t.publishedVersion}>=0`),
    check('food_product_stock', sql`${t.stockTotal} is null or ${t.stockTotal}>=0`),
    check(
      'food_product_draft_category',
      sql`(${t.draft}->>'categoryId') is not distinct from ${t.draftCategoryId}::text`,
    ),
    check(
      'food_product_published_category',
      sql`(${t.published}->>'categoryId') is not distinct from ${t.publishedCategoryId}::text`,
    ),
    check(
      'food_product_draft_photo',
      sql`(${t.draft}->>'photoId') is not distinct from ${t.draftPhotoId}::text`,
    ),
    check(
      'food_product_published_photo',
      sql`(${t.published}->>'photoId') is not distinct from ${t.publishedPhotoId}::text`,
    ),
  ],
);
export const foodMedia = pgTable(
  'food_media',
  {
    mediaId: uuid('media_id')
      .primaryKey()
      .references(() => mediaAsset.id, { onDelete: 'cascade' }),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    productId: uuid('product_id').notNull(),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.editionId, t.productId],
      foreignColumns: [foodProduct.editionId, foodProduct.id],
    }),
    foreignKey({
      columns: [t.editionId, t.mediaId],
      foreignColumns: [mediaAsset.editionId, mediaAsset.id],
    }),
    index('food_media_edition').on(t.editionId),
  ],
);

export const foodSlot = pgTable(
  'food_slot',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    data: jsonb('data').$type<import('../catering/model').FoodSlot>().notNull(),
    startsAt: date('starts_at').notNull(),
    endsAt: date('ends_at').notNull(),
    status: text('status').notNull().default('draft'),
    capacityOrders: integer('capacity_orders'),
    capacityPortions: integer('capacity_portions'),
    revision: integer('revision').notNull().default(0),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
  },
  (t) => [
    unique('food_slot_scope').on(t.editionId, t.id),
    index('food_slot_schedule').on(t.editionId, t.status, t.startsAt),
    check('food_slot_dates', sql`${t.endsAt}>${t.startsAt}`),
    check('food_slot_status', sql`${t.status} in ('draft','open','closed')`),
    check(
      'food_slot_capacity',
      sql`(${t.capacityOrders} is null or ${t.capacityOrders}>0) and (${t.capacityPortions} is null or ${t.capacityPortions}>0)`,
    ),
    check('food_slot_revision', sql`${t.revision}>=0`),
    check('food_slot_data_status', sql`${t.data}->>'status'=${t.status}`),
    check(
      'food_slot_data_dates',
      sql`(${t.data}->>'startsAt')::timestamptz=${t.startsAt} and (${t.data}->>'endsAt')::timestamptz=${t.endsAt}`,
    ),
    check(
      'food_slot_data_capacity',
      sql`(${t.data}->>'capacityOrders')::integer is not distinct from ${t.capacityOrders} and (${t.data}->>'capacityPortions')::integer is not distinct from ${t.capacityPortions}`,
    ),
  ],
);
export const foodReservation = pgTable(
  'food_reservation',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id')
      .notNull()
      .references(() => edition.id),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    slotId: uuid('slot_id').notNull(),
    reference: text('reference').notNull().unique(),
    state: text('state').notNull().default('draft'),
    note: text('note').notNull().default(''),
    idempotencyKey: uuid('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    inventoryReleased: boolean('inventory_released').notNull().default(false),
    capacityReleased: boolean('capacity_released').notNull().default(false),
    revision: integer('revision').notNull().default(0),
    createdAt: date('created_at').notNull().defaultNow(),
    updatedAt: date('updated_at').notNull().defaultNow(),
    confirmedAt: date('confirmed_at'),
    preparedAt: date('prepared_at'),
    readyAt: date('ready_at'),
    collectedAt: date('collected_at'),
    collectedBy: text('collected_by'),
    cancelledAt: date('cancelled_at'),
  },
  (t) => [
    unique('food_reservation_scope').on(t.editionId, t.id),
    unique('food_reservation_idempotency').on(t.editionId, t.userId, t.idempotencyKey),
    foreignKey({
      columns: [t.editionId, t.slotId],
      foreignColumns: [foodSlot.editionId, foodSlot.id],
    }),
    index('food_reservation_kitchen').on(t.editionId, t.slotId, t.state),
    index('food_reservation_owner').on(t.userId, t.editionId, t.createdAt),
    check(
      'food_reservation_state',
      sql`${t.state} in ('draft','reserved','preparing','ready','collected','cancelled','no-show')`,
    ),
    check(
      'food_reservation_reference',
      sql`${t.reference} ~ '^R-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$'`,
    ),
    check('food_reservation_hash', sql`${t.requestHash} ~ '^[a-f0-9]{64}$'`),
    check('food_reservation_note', sql`char_length(${t.note})<=300`),
    check('food_reservation_revision', sql`${t.revision}>=0`),
  ],
);
export const foodReservationLine = pgTable(
  'food_reservation_line',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    reservationId: uuid('reservation_id').notNull(),
    productId: uuid('product_id').notNull(),
    variantId: uuid('variant_id'),
    optionIds: jsonb('option_ids').$type<string[]>().notNull().default([]),
    quantity: integer('quantity').notNull(),
    portions: integer('portions').notNull(),
    snapshot: jsonb('snapshot').$type<import('../catering/model').FoodLineSnapshot>().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.editionId, t.reservationId],
      foreignColumns: [foodReservation.editionId, foodReservation.id],
    }),
    foreignKey({
      columns: [t.editionId, t.productId],
      foreignColumns: [foodProduct.editionId, foodProduct.id],
    }),
    index('food_line_stock').on(t.productId, t.variantId),
    index('food_line_reservation').on(t.reservationId),
    check('food_line_quantities', sql`${t.quantity} between 1 and 100 and ${t.portions}>0`),
  ],
);
export const foodReservationEvent = pgTable(
  'food_reservation_event',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    editionId: uuid('edition_id').notNull(),
    reservationId: uuid('reservation_id').notNull(),
    actorId: text('actor_id').notNull(),
    action: text('action').notNull(),
    fromState: text('from_state'),
    toState: text('to_state').notNull(),
    commandKey: uuid('command_key').notNull(),
    requestHash: text('request_hash').notNull(),
    reason: text('reason'),
    details: jsonb('details')
      .$type<import('../catering/model').FoodEventDetails>()
      .notNull()
      .default({}),
    createdAt: date('created_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.editionId, t.reservationId],
      foreignColumns: [foodReservation.editionId, foodReservation.id],
    }),
    unique('food_event_command').on(t.reservationId, t.commandKey),
    index('food_event_history').on(t.reservationId, t.createdAt),
    check('food_event_reason', sql`${t.reason} is null or char_length(${t.reason})<=500`),
    check('food_event_hash', sql`${t.requestHash} ~ '^[a-f0-9]{64}$'`),
  ],
);
