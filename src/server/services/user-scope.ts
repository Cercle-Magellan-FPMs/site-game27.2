import { sql } from 'drizzle-orm';
import * as s from '../db/schema';
/** Retained relationships, including historical participation, never imply permissions. */
export function userScopeFilter(editionId: string, tournamentId?: string) {
  return tournamentId
    ? sql`(exists(select 1 from tournament_entry ue left join entry_player up on up.entry_id=ue.id where ue.tournament_id=${tournamentId} and (ue.individual_user_id=${s.user.id} or up.user_id=${s.user.id})) or exists(select 1 from role_assignment ua where ua.user_id=${s.user.id} and ua.tournament_id=${tournamentId}))`
    : sql`(exists(select 1 from event_registration ur where ur.user_id=${s.user.id} and ur.edition_id=${editionId}) or exists(select 1 from role_assignment ua where ua.user_id=${s.user.id} and ua.edition_id=${editionId}) or exists(select 1 from team_membership um join team ut on ut.id=um.team_id where um.user_id=${s.user.id} and ut.edition_id=${editionId}) or exists(select 1 from food_reservation uf where uf.user_id=${s.user.id} and uf.edition_id=${editionId}))`;
}
