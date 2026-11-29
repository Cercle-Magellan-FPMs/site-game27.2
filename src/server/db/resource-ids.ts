// Stable UUID mapping. Legacy content IDs remain unchanged until the phase 3 repository migration.
export const resourceIds = {
  'edition-game-27': '27000000-0000-4000-8000-000000000001',
  't-lol-27': '27000000-0000-4000-8000-000000000011',
  't-smash-27': '27000000-0000-4000-8000-000000000012',
  't-cs-27': '27000000-0000-4000-8000-000000000013',
} as const;
export const baseRoles = {
  user: '27000000-0000-4000-8000-000000000021',
  superadmin: '27000000-0000-4000-8000-000000000022',
  comitee: '27000000-0000-4000-8000-000000000023',
};
