// Profile README widgets: the record card and the small badge.
// The card. SVG shown as an image runs no scripts and loads nothing, so everything is inline.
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

// figures null draws the record without numbers, for unknown accounts or when GitHub is unavailable.
export function renderCard({login, year, figures}, {theme = 'dark', fonts} = {}) {
  const c = themes[theme] || themes.dark;
  const {monthly, streak, active} = summarize(figures?.days || {});
  const max = Math.max(...monthly, 1);
  const peak = monthly.indexOf(Math.max(...monthly));
  const top = figures?.repositories[0];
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
  const label = figures ? `@${login}'s ${year} on record: ${figures.total} contributions, ${active} active days, longest streak ${streak} days`
    : `Play @${login}'s ${year} mix on Pushprint`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="195" viewBox="0 0 495 195" role="img" aria-label="${escape(label)}">
  <title>${escape(label)}</title>
  <style>${face}
    .s{font-family:S,system-ui,sans-serif;font-weight:700}.m{font-family:M,ui-monospace,monospace}
    .disc{animation:spin 6s linear infinite}.bar{transform-box:fill-box;transform-origin:bottom;animation:rise .7s ease-out backwards}
    @keyframes spin{to{transform:rotate(360deg)}}@keyframes rise{from{transform:scaleY(.25)}}
    .hum{transform-box:fill-box;transform-origin:bottom;animation:hum 1.8s ease-in-out infinite alternate}@keyframes hum{to{transform:scaleY(.4)}}
    @media (prefers-reduced-motion:reduce){.disc,.bar,.hum{animation:none}}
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
  ${figures ? stat(202, figures.total, 'CONTRIBUTIONS') + stat(318, active, 'ACTIVE DAYS') + stat(406, streak, 'DAY STREAK') + bars
    : `<text x="202" y="90" class="s" font-size="30" fill="${c.text}">Unreleased.</text>
  <text x="202" y="108" class="m" font-size="9" fill="${c.muted}">NO PUBLIC FIGURES ON THE RECORD YET</text>
  ${months.map((month, i) => `<rect class="hum" style="animation-delay:${i * 110}ms" x="${202 + i * 23}" y="138" width="15" height="12" rx="3" fill="${c.bar}" opacity=".35"/>
  <text x="${209.5 + i * 23}" y="164" text-anchor="middle" class="m" font-size="9" fill="${c.muted}">${month}</text>`).join('')}`}
  <text x="202" y="184" class="m" font-size="9" fill="${c.muted}">${top ? 'TOP TRACK  ' + escape(clip(top.name, 38)) : figures ? 'PRESS PLAY' : 'PRESS PLAY AT PUSHPRINT'}</text>
</svg>
`;
}

// The small badge. total null shows a generic label.
export function renderBadge({login, year, total}) {
  const label = total == null ? 'PUSHPRINT / PUBLIC MIX' : year + ' / ' + format(total) + ' CONTRIBUTIONS';
  const width = Math.max(215, 100 + login.length * 7, 60 + label.length * 6);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="40" role="img" aria-label="Play @${escape(login)}'s Pushprint mix">
  <title>Play @${escape(login)}'s Pushprint mix</title>
  <rect width="${width}" height="40" rx="8" fill="#19171d"/>
  <rect x="1" y="1" width="38" height="38" rx="7" fill="#ddf681"/>
  <circle cx="20" cy="20" r="11" fill="none" stroke="#19171d" stroke-width="2"/>
  <circle cx="20" cy="20" r="3" fill="#19171d"/>
  <text x="50" y="16" fill="#c8b7fa" font-family="monospace" font-size="9" font-weight="bold">${label}</text>
  <text x="50" y="30" fill="#fff" font-family="sans-serif" font-size="13" font-weight="bold">@${escape(login)}</text>
</svg>
`;
}
