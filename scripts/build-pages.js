import { cp, readFile, writeFile } from 'node:fs/promises';
import { contributions } from '../public/github-recap.js';
import { renderCard } from './card.js';

const source = new URL('../public/', import.meta.url);
const output = new URL('../dist/', import.meta.url);
await cp(source, output, {recursive: true});
await writeFile(new URL('.nojekyll', output), '');

const index = new URL('index.html', output);
let html = await readFile(index, 'utf8');
const auth = process.env.PUSHPRINT_AUTH_URL;
if (auth) {
  const url = new URL(auth);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PUSHPRINT_AUTH_URL must be a bare HTTPS origin.');
  }
  html = html.replace('<head>', `<head><meta name="pushprint-auth" content="${url.origin}">`);
  await writeFile(index, html);
}

const login = process.env.GITHUB_REPOSITORY_OWNER || 'flyboy-byte';
if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(login)) throw new Error('Invalid repository owner.');

// Link previews need absolute URLs. Set PUSHPRINT_SITE_URL for a custom domain.
const repository = process.env.GITHUB_REPOSITORY?.split('/')[1] || 'pushprint';
const site = new URL(process.env.PUSHPRINT_SITE_URL || `https://${login.toLowerCase()}.github.io/${repository}/`);
if (site.protocol !== 'https:' || /["<>]/.test(site.href)) throw new Error('PUSHPRINT_SITE_URL must be an HTTPS URL.');
const base = site.href.replace(/\/?$/, '/');
html = html.replace('<head>', `<head><meta property="og:url" content="${base}"><meta property="og:image" content="${base}og.png">`);
await writeFile(index, html);
const year = new Date().getUTCFullYear();
let label = 'PUSHPRINT / PUBLIC MIX';
if (process.env.GITHUB_ACTIONS === 'true') {
  const headers = {Accept: 'application/vnd.github+json', 'User-Agent': 'Pushprint Pages build'};
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const query = new URLSearchParams({
    q: 'author:' + login + ' is:pr is:public created:' + year + '-01-01..' + year + '-12-31',
    per_page: '1',
  });
  try {
    const response = await fetch('https://api.github.com/search/issues?' + query, {
      headers, redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      const result = await response.json();
      if (Number.isInteger(result.total_count) && !result.incomplete_results) {
        label = year + ' / ' + result.total_count.toLocaleString('en-US') + ' PUBLIC PRS';
      }
    }
  } catch {
    // The public link still works if GitHub search is temporarily unavailable.
  }
}
const width = Math.max(215, 100 + login.length * 7, 60 + label.length * 6);
await writeFile(new URL('badge.svg', output),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="40" role="img" aria-label="Play @${login}'s public Pushprint mix">
  <rect width="${width}" height="40" rx="8" fill="#19171d"/>
  <rect x="1" y="1" width="38" height="38" rx="7" fill="#ddf681"/>
  <circle cx="20" cy="20" r="11" fill="none" stroke="#19171d" stroke-width="2"/>
  <circle cx="20" cy="20" r="3" fill="#19171d"/>
  <text x="50" y="16" fill="#c8b7fa" font-family="monospace" font-size="9" font-weight="bold">${label}</text>
  <text x="50" y="30" fill="#fff" font-family="sans-serif" font-size="13" font-weight="bold">@${login}</text>
</svg>\n`);

// Profile cards from GitHub's own figures. Without a token or on any failure, no card is written.
const token = process.env.GITHUB_TOKEN;
const api = async (path, auth, init) => {
  const response = await fetch('https://api.github.com' + path, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: {Accept: 'application/vnd.github+json', 'User-Agent': 'Pushprint Pages build', Authorization: 'Bearer ' + auth},
  });
  if (!response.ok) throw new Error('GitHub ' + response.status);
  return response.json();
};
const fonts = {
  space: (await readFile(new URL('space.woff2', source))).toString('base64'),
  mono: (await readFile(new URL('mono.woff2', source))).toString('base64'),
};
// In the first quarter the finished year is the one worth showing.
const featured = new Date().getUTCMonth() < 3 ? year - 1 : year;
for (const cardYear of [year, year - 1]) {
  const figures = await contributions(api, login, cardYear, token);
  if (!figures) continue;
  for (const theme of ['dark', 'light']) {
    const svg = renderCard({login, year: cardYear, figures}, {theme, fonts});
    const suffix = theme === 'light' ? '-light' : '';
    await writeFile(new URL('card-' + cardYear + suffix + '.svg', output), svg);
    if (cardYear === featured) await writeFile(new URL('card' + suffix + '.svg', output), svg);
  }
}
