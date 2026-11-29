import { eventState } from './event-state.js';
const toggle = document.querySelector('.menu-toggle');
toggle?.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
});
document.querySelector('[data-language]')?.addEventListener('click', (event) => {
  const language = event.currentTarget.getAttribute('data-language');
  document.cookie = `game-language=${language}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
});
const root = document.querySelector('.countdown');
if (root) {
  const start = root.getAttribute('data-start');
  const end = root.getAttribute('data-end');
  const en = root.getAttribute('data-lang') === 'en';
  const update = () => {
    const now = Date.now();
    const state = eventState(now, start, end);
    const output = root.querySelector('[data-countdown]');
    if (!output) return;
    const diff = Math.max(0, Date.parse(start) - now);
    output.textContent =
      state === 'upcoming'
        ? `${Math.floor(diff / 86400000)} ${en ? 'DAYS' : 'JOURS'} · ${String(Math.floor(diff / 3600000) % 24).padStart(2, '0')} H`
        : state === 'ongoing'
          ? en
            ? 'GAME is on!'
            : 'Le GAME est en cours !'
          : en
            ? 'See you next edition'
            : 'À la prochaine édition';
  };
  update();
  setInterval(update, 60000);
}
