/** @param {number} now @param {string} start @param {string} end */
export function eventState(now, start, end) {
  return now < Date.parse(start) ? 'upcoming' : now < Date.parse(end) ? 'ongoing' : 'finished';
}
