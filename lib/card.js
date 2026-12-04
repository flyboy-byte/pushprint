import { publicPullRequestCount } from '../public/github-recap.js';

const themes = {
  dark: {bg: '#19171d', text: '#ffffff', muted: '#c8bfd9', accent: '#ddf681', line: '#4b425b'},
  light: {bg: '#f8f7f2', text: '#19171d', muted: '#514662', accent: '#57408a', line: '#d0c4e2'},
};
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const format = value => value.toLocaleString('en-US');

// Only visibility-filtered REST counts belong on the public widgets. Profile
// aggregates can reflect the credential's access or the user's visibility settings.
export async function publicWidgetFigures(github, login, year, token) {
  if (!token) return null;
  const range = year + '-01-01..' + year + '-12-31';
  const base = 'author:' + login + ' is:public ';
  const count = async (endpoint, qualifiers) => {
    try {
      const query = new URLSearchParams({q: base + qualifiers, per_page: '1'});
      const result = await github('/search/' + endpoint + '?' + query, token);
      return !result.incomplete_results && Number.isSafeInteger(result.total_count) && result.total_count >= 0
        ? result.total_count : null;
    } catch {
      return null;
    }
  };
  const [commitMatches, prs] = await Promise.all([
    count('commits', 'author-date:' + range),
    publicPullRequestCount(github, login, year, token),
  ]);
  return commitMatches == null && prs == null ? null : {commitMatches, prs};
}

export function renderCard({login, year, figures}, {theme = 'dark', fonts, cover} = {}) {
  const c = theme === 'light' ? themes.light : themes.dark;
  const handle = login.length > 34 ? login.slice(0, 33) + '…' : login;
  const face = fonts ? `@font-face{font-family:S;src:url(data:font/woff2;base64,${fonts.space}) format('woff2')}
    @font-face{font-family:M;src:url(data:font/woff2;base64,${fonts.mono}) format('woff2')}` : '';
  const stats = [
    [figures?.commitMatches, 'PUBLIC COMMIT MATCHES'],
    [figures?.prs, 'PUBLIC PRS OPENED'],
  ].filter(([value]) => value != null);
  const label = [`@${login}'s ${year} on record`, ...stats.map(([value, name]) => `${format(value)} ${name.toLowerCase()}`)].join(' · ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="264" viewBox="0 0 495 264" role="img" aria-label="${escape(label)}">
  <title>${escape(label)}</title>
  <style>${face}.title{font-family:S,system-ui,sans-serif;font-weight:700}.label{font-family:M,ui-monospace,monospace}</style>
  <defs><clipPath id="sleeve"><rect x="305" y="19" width="170" height="170" rx="9"/></clipPath></defs>
  <rect x=".5" y=".5" width="494" height="263" rx="14" fill="${c.bg}" stroke="${c.line}"/>
  <rect x="305" y="19" width="170" height="170" rx="9" fill="#c6b6fb"/>
  ${cover ? `<image x="305" y="19" width="170" height="170" clip-path="url(#sleeve)" href="data:image/webp;base64,${cover}"/>` :
    `<g><circle cx="390" cy="104" r="63" fill="#19171d"/><circle cx="390" cy="104" r="49" fill="none" stroke="#514662"/><circle cx="390" cy="104" r="24" fill="#ddf681"/><circle cx="390" cy="104" r="4" fill="#19171d"/></g>`}
  <text x="23" y="37" class="label" font-size="11" letter-spacing="1.1" fill="${c.accent}">PUSHPRINT / ${year}</text>
  <text x="23" y="109" class="title" font-size="49" letter-spacing="-3" fill="${c.text}">On record.</text>
  <text x="24" y="144" class="label" font-size="12" fill="${c.text}">@${escape(handle)}</text>
  <text x="24" y="182" class="label" font-size="9" letter-spacing="1" fill="${c.muted}">PUBLIC GITHUB MIX</text>
  <path d="M23 203H472" stroke="${c.line}"/>
  ${stats.length ? stats.map(([value, name], index) => {
    const x = 23 + index * 225;
    return `<text x="${x}" y="233" class="title" font-size="25" fill="${c.text}">${format(value)}</text>
    <text x="${x}" y="250" class="label" font-size="9" fill="${c.muted}">${name}</text>`;
  }).join('') : `<text x="23" y="237" class="label" font-size="11" fill="${c.muted}">PRESS PLAY TO EXPLORE THE PUBLIC MIX</text>`}
</svg>
`;
}

export function renderBadge({login, year, prs}) {
  const label = prs == null ? 'PUSHPRINT / PUBLIC MIX' : year + ' / ' + format(prs) + ' PUBLIC PRS';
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
