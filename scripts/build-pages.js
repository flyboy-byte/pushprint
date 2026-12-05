import { cp, readFile, writeFile } from 'node:fs/promises';
import { publicWidgetFigures, renderBadge } from '../lib/card.js';
import { cardStyles, profileCard, summarize } from '../public/profile-cards.js';
import { recap } from '../public/github-recap.js';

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
if (site.protocol !== 'https:' || site.username || site.password || site.search || site.hash) {
  throw new Error('PUSHPRINT_SITE_URL must be an HTTPS site URL without credentials, query parameters, or a fragment.');
}
const base = site.href.replace(/\/?$/, '/');
html = html.replace('<head>', `<head><meta property="og:url" content="${base}"><meta property="og:image" content="${base}og.png">`);
await writeFile(index, html);
const year = new Date().getUTCFullYear();
const token = process.env.GITHUB_TOKEN;
const api = async (path, auth, init) => {
  const response = await fetch('https://api.github.com' + path, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: {Accept: 'application/vnd.github+json', 'User-Agent': 'Pushprint Pages build', Authorization: 'Bearer ' + auth},
  });
  if (!response.ok) throw Object.assign(new Error('GitHub ' + response.status), {status: response.status});
  return response.json();
};
const cover = (await readFile(new URL('cover.webp', source))).toString('base64');
const fonts = {
  space: (await readFile(new URL('space.woff2', source))).toString('base64'),
  mono: (await readFile(new URL('mono.woff2', source))).toString('base64'),
};
// In the first quarter the finished year is the one worth showing.
const featured = new Date().getUTCMonth() < 3 ? year - 1 : year;
for (const cardYear of [year, year - 1]) {
  const figures = await publicWidgetFigures(api, login, cardYear, token);
  if (cardYear === featured) {
    await writeFile(new URL('badge.svg', output), renderBadge({login, year: cardYear, prs: figures?.prs}));
  }
  // The same figures as the mix. Only in Actions or with a token; a failure leaves the plain card.
  let summary = null;
  if (token) {
    try {
      summary = summarize(await recap(api, login, cardYear, token, [], {deep: true, exposeProfileCounts: false}));
    } catch (error) {
      console.warn('Cards for ' + cardYear + ' have no figures: ' + error.message);
    }
  }
  for (const [style] of cardStyles) {
    for (const theme of ['dark', 'light']) {
      const svg = profileCard({login, year: cardYear, summary}, {style, theme, fonts, cover});
      const end = (style === 'record' ? '' : '-' + style) + (theme === 'light' ? '-light' : '');
      await writeFile(new URL('card-' + cardYear + end + '.svg', output), svg);
      if (cardYear === featured) await writeFile(new URL('card' + end + '.svg', output), svg);
    }
  }
}
