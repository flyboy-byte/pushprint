// The profile README widget. SVG shown as an image runs no scripts and loads nothing, so everything is inline.
const months = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const themes = {
  dark: {bg: '#19171d', text: '#ffffff', muted: '#a9a3b5', accent: '#ddf681', bar: '#c8b7fa', vinyl: '#09080b', groove: '#2f2b37'},
  light: {bg: '#f8f7f2', text: '#19171d', muted: '#625c6e', accent: '#e85d2a', bar: '#9f87e8', vinyl: '#19171d', groove: '#3a3642'},
};
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const format = value => value.toLocaleString('en-US');
const clip = (value, length) => value.length > length ? value.slice(0, length - 1) + '…' : value;

export function summarize(days) {
  const monthly = Array(12).fill(0);
  let streak = 0;
  let run = 0;
  let prior = 0;
  const entries = Object.entries(days).sort(([a], [b]) => a.localeCompare(b));
  for (const [day, count] of entries) {
    monthly[Number(day.slice(5, 7)) - 1] += count;
    const time = Date.parse(day);
    run = time - prior === 86400000 ? run + 1 : 1;
    streak = Math.max(streak, run);
    prior = time;
  }
  return {monthly, streak, active: entries.length};
}

export function renderCard({login, year, figures}, {theme = 'dark', fonts} = {}) {
  const c = themes[theme];
  const {monthly, streak, active} = summarize(figures.days);
  const max = Math.max(...monthly, 1);
  const peak = monthly.indexOf(Math.max(...monthly));
  const top = figures.repositories[0];
  const face = fonts ? `@font-face{font-family:S;src:url(data:font/woff2;base64,${fonts.space}) format('woff2')}
    @font-face{font-family:M;src:url(data:font/woff2;base64,${fonts.mono}) format('woff2')}` : '';
  const grooves = [66, 59, 52, 45, 38].map(r => `<circle r="${r}" fill="none" stroke="${c.groove}"/>`).join('');
  const bars = monthly.map((amount, i) => {
    const height = Math.max(3, Math.round(amount / max * 46));
    const x = 202 + i * 23;
    return `<rect class="bar" style="animation-delay:${i * 60}ms" x="${x}" y="${150 - height}" width="15" height="${height}" rx="3" fill="${amount && i === peak ? c.accent : c.bar}"/>
    <text x="${x + 7.5}" y="164" text-anchor="middle" class="m" font-size="9" fill="${c.muted}">${months[i]}</text>`;
  }).join('');
  const stat = (x, value, label) => `<text x="${x}" y="78" class="s" font-size="26" fill="${c.text}">${format(value)}</text>
    <text x="${x}" y="93" class="m" font-size="9" fill="${c.muted}">${label}</text>`;
  const label = `@${login}'s ${year} on record: ${figures.total} contributions, ${active} active days, longest streak ${streak} days`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="195" viewBox="0 0 495 195" role="img" aria-label="${escape(label)}">
  <title>${escape(label)}</title>
  <style>${face}
    .s{font-family:S,system-ui,sans-serif;font-weight:700}.m{font-family:M,ui-monospace,monospace}
    .disc{animation:spin 6s linear infinite}.bar{transform-box:fill-box;transform-origin:bottom;animation:rise .7s ease-out backwards}
    @keyframes spin{to{transform:rotate(360deg)}}@keyframes rise{from{transform:scaleY(.25)}}
    @media (prefers-reduced-motion:reduce){.disc,.bar{animation:none}}
  </style>
  <rect width="495" height="195" rx="14" fill="${c.bg}"/>
  <g transform="translate(97 97.5)"><g class="disc">
    <circle r="74" fill="${c.vinyl}"/>${grooves}
    <path d="M-62 -20A65 65 0 0 1 -20 -62M62 20A65 65 0 0 1 20 62" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="7" stroke-linecap="round"/>
    <circle r="29" fill="${c.accent}"/>
    <text y="-8" text-anchor="middle" class="s" font-size="13" fill="${c.bg}">${year}</text>
    <circle r="3" fill="${c.bg}"/>
    <text y="17" text-anchor="middle" class="m" font-size="6" fill="${c.bg}">PUSHPRINT</text>
  </g></g>
  <text x="202" y="30" class="s" font-size="17" fill="${c.text}">@${escape(login)}</text>
  <text x="202" y="46" class="m" font-size="9" fill="${c.muted}">${year} ON RECORD</text>
  ${stat(202, figures.total, 'CONTRIBUTIONS')}${stat(318, active, 'ACTIVE DAYS')}${stat(406, streak, 'DAY STREAK')}
  ${bars}
  <text x="202" y="184" class="m" font-size="9" fill="${c.muted}">${top ? 'TOP TRACK  ' + escape(clip(top.name, 38)) : 'PRESS PLAY'}</text>
</svg>
`;
}
