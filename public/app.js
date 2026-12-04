import { bsides, drawCard } from './bsides.js';
import { parseSources, recap } from './github-recap.js';

const serverMode = document.querySelector('meta[name="pushprint-mode"]')?.content === 'server';
const coverUrl = new URL('./cover.webp', import.meta.url).href;
const publicCache = new Map();
const hostedAuth = document.querySelector('meta[name="pushprint-auth"]')?.content;
const PRIVATE_REPO_LIMIT = 50;
const beatUrl = new URL('./beat.mp3', import.meta.url).href;
let beat;
let soundOn = false;
let soundTicket = 0;

function updateSoundButton() {
  const button = $('#soundtrack');
  if (!button) return;
  button.setAttribute('aria-pressed', String(soundOn));
  button.setAttribute('aria-label', soundOn ? 'Mute soundtrack' : 'Play soundtrack');
  button.title = soundOn ? 'Mute soundtrack' : 'Play soundtrack';
}

function stopSound() {
  soundTicket++;
  beat?.pause();
  soundOn = false;
  updateSoundButton();
}

async function toggleSound() {
  if (soundOn) {
    stopSound();
    return;
  }
  if (!beat) {
    beat = new Audio(beatUrl);
    beat.loop = true;
    beat.volume = .4;
  }
  const request = ++soundTicket;
  try {
    await beat.play();
    if (request === soundTicket) {
      soundOn = true;
      updateSoundButton();
    }
  } catch {
    if (request === soundTicket && $('#soundtrack')) $('#soundtrack').title = 'Soundtrack unavailable';
  }
}

window.addEventListener('pagehide', stopSound);
// Not an inline handler: the Node server's content policy blocks those.
document.addEventListener('error', event => {
  if (event.target.matches?.('.cover-art img')) event.target.remove();
}, true);

async function publicGitHub(path, token, signal, init) {
  const response = await fetch('https://api.github.com' + path, {
    ...init,
    headers: {Accept: 'application/vnd.github+json', ...(token ? {Authorization: 'Bearer ' + token} : {})},
    credentials: 'omit',
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  });
  if (response.ok) return response.json();
  if (response.status === 401) throw new Error('GitHub rejected the token. Check that it is valid and has not expired.');
  if (response.status === 409) throw Object.assign(new Error('That GitHub repository is empty.'), {status: 409});
  if (response.status === 404) throw Object.assign(new Error('That GitHub profile could not be found.'), {status: 404});
  if ([403, 429].includes(response.status)) {
    const retryAfter = Number(response.headers.get('Retry-After'));
    const reset = response.headers.get('X-RateLimit-Remaining') === '0'
      ? Number(response.headers.get('X-RateLimit-Reset')) * 1000 : 0;
    const retryAt = Math.max(retryAfter > 0 ? Date.now() + retryAfter * 1000 : 0, reset) ||
      (response.status === 429 ? Date.now() + 60000 : 0);
    throw Object.assign(new Error('GitHub is limiting public lookups. Try again later or play the sample mix.'), {
      status: response.status, retryAt,
    });
  }
  throw new Error('GitHub could not load this recap. Try again shortly.');
}

const $ = selector => document.querySelector(selector);
const app = $('#app');
const yearNow = new Date().getUTCFullYear();
const number = value => new Intl.NumberFormat('en').format(value);
const date = (value, long = false) => new Date(value.slice(0, 10)).toLocaleDateString('en-US', {
  month: long ? 'long' : 'short', day: 'numeric', timeZone: 'UTC',
});
const clean = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const icon = (name, size = 18) => {
  const paths = {
    record: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M7 12a5 5 0 0 1 5-5m5 5a5 5 0 0 1-5 5"/>',
    play: '<path d="m9 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    external: '<path d="M6 18 18 6M8 6h10v10"/>',
    back: '<path d="M20 12H5m6 6-6-6 6-6"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    bars: '<path d="M4 19v-5m5 5V9m6 10V5m5 14v-8"/>',
    branch: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="6" r="2"/><path d="M6 7v10m0-3c0-4 12-1 12-6"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    audio: '<path d="M4 10v4m4-7v10m4-13v16m4-13v10m4-7v4"/>',
    share: '<path d="M12 15V3m-4 4 4-4 4 4M6 11H4v9h16v-9h-2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  };
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
};
$('#brand-icon').innerHTML = icon('record', 20);
document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon, 17); });
$('#header-demo span').innerHTML = icon('external', 14);
let viewer = null;
let configured = false;
let data;
let step = 0;
let notes = [];
let ticket = 0;
// Early in a year there is little to show, so open on the finished one.
const featuredYear = new Date().getUTCMonth() < 3 ? yearNow - 1 : yearNow;
let lastYear = featuredYear;
let lastName = '';
let lastSources = '';
let activeLookup;
let continuation;
let scanFeedback = '';
let repositoryFilter = '';
let browserToken = null;
let connectAttempt = 0;
let privateRepos = [];
let privateCount = 0;
let serverPrivate = false;
let installUrl = null;
let privateStatus = '';
let privateLoading = false;
let openedFromPublic = false;
let privateMessage = '';

// On Pages anyone may mix what their own token can read. The Node server decides for itself.
function canPlayPrivate() {
  return serverMode ? serverPrivate : !!browserToken;
}

async function findPrivateRepos() {
  if (!canPlayPrivate() || privateLoading) return;
  const token = browserToken;
  privateLoading = true;
  privateStatus = '';
  privateRepos = [];
  privateCount = 0;
  paintPrivateArea();
  try {
    if (serverMode) {
      const {count} = await privateApi();
      privateCount = count;
    } else {
      const repos = await publicGitHub('/user/repos?visibility=private&affiliation=owner,collaborator,organization_member&sort=pushed&per_page=100', token);
      if (token !== browserToken) return;
      privateRepos = repos.filter(repo => repo.private === true && repo.full_name)
        .slice(0, PRIVATE_REPO_LIMIT).map(repo => ({name: repo.full_name, private: true}));
      privateCount = privateRepos.length;
    }
    privateStatus = privateCount
      ? 'Includes your ' + privateCount + ' most recently pushed accessible private ' + (privateCount === 1 ? 'repo.' : 'repos.')
      : serverMode ? 'Install the Pushprint GitHub App on the private repositories you want in your mix, then check access.'
        : 'No private repositories are available to this token. On GitHub, select your repositories and grant Contents read access.';
  } catch (error) {
    if (token !== browserToken) return;
    privateStatus = error.message;
  }
  if (token === browserToken) {
    privateLoading = false;
    paintPrivateArea();
  }
}

function ownPublicMix() {
  return !!(data && !data.demo && !data.privateMix && viewer &&
    data.username.toLowerCase() === viewer.login.toLowerCase());
}

function paintPrivateArea() {
  const area = $('#private-area');
  if (!area || !canPlayPrivate() || (data && !ownPublicMix())) return;
  area.hidden = false;
  const manage = serverMode && installUrl && !privateLoading
    ? `<a href="${clean(installUrl)}" target="_blank" rel="noopener noreferrer">${privateCount ? 'Change which repos' : 'Choose repos on GitHub'} ↗</a>` : '';
  const action = privateCount ? '<button class="outline" type="button" id="play-private">Play my private mix</button>'
    : privateLoading ? '' : '<button class="outline" type="button" id="check-private">Check private access</button>';
  area.innerHTML = `<div><span class="private-tag">${icon('lock', 14)} PRIVATE HISTORY</span>
    <p role="status">${privateLoading ? 'Checking which repos GitHub lets you read…' : clean(privateMessage || privateStatus || 'Check access to include your private work.')} ${manage}</p></div>
    ${action}`;
  if ($('#play-private')) $('#play-private').onclick = playPrivate;
  if ($('#check-private')) $('#check-private').onclick = () => {
    privateMessage = '';
    findPrivateRepos();
  };
}

function returnToPublic() {
  if (openedFromPublic) return route();
  navigate(data.username, data.year);
}

async function privateApi(year) {
  const endpoint = year === undefined ? '/api/private' : '/api/private?year=' + year;
  const response = await fetch(endpoint, {method: year === undefined ? 'GET' : 'POST', cache: 'no-store'});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not load the private mix.');
  return result;
}

async function playPrivate() {
  if (!canPlayPrivate() || privateLoading || !privateCount || (data && !ownPublicMix())) return;
  const token = browserToken;
  const year = data?.year ?? Number($('#year').value);
  const username = viewer.login;
  openedFromPublic = !!data;
  const id = ++ticket;
  const sources = privateRepos;
  stopScan();
  activeLookup = undefined;
  scanFeedback = '';
  repositoryFilter = '';
  data = null;
  step = 0;
  app.innerHTML = '<section class="state" role="status"><div class="vinyl spinning" aria-hidden="true"></div>' +
    '<h1>Pressing your private mix…</h1><p>Reading the repositories GitHub authorized for this tab.</p><button id="cancel-private" class="text-button">Cancel</button></section>';
  $('#cancel-private').onclick = route;
  try {
    const result = serverMode ? await privateApi(year)
      : await recap((path, auth, init) => publicGitHub(path, auth, undefined, init), username, year, token, sources, {
        publicPullsFallback,
      });
    if (id !== ticket || token !== browserToken) return;
    if (result.count === 0) {
      privateCount = 0;
      throw new Error('No private repositories are available. Check your GitHub access again.');
    }
    data = {...result, privateMix: true};
    notes = [];
    render();
    $('.slide').focus({preventScroll:true});
  } catch (error) {
    if (id !== ticket || token !== browserToken) return;
    privateMessage = error.message || 'Could not load the private mix.';
    route();
  }
}
const chapters = ['Cover', 'Peak volume', 'Tracklist', 'Deep cuts', 'Liner notes'];
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const quarterLabels = ['Jan – Mar', 'Apr – Jun', 'Jul – Sep', 'Oct – Dec'];
const demoNames = ['relay', 'papertrail', 'fieldnotes', 'signal-kit'];

function demo(year) {
  const days = {};
  const tracks = [];
  for (let q = 0; q < 4; q++) {
    const dates = [];
    for (let m = q * 3; m < q * 3 + 3; m++) {
      for (let d = 1; d <= 27; d++) {
        if ((d + m * 7) % 9 > 5 || m === 11 && year === yearNow && d > new Date().getUTCDate()) continue;
        const day = year + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
        days[day] = (d * 7 + m * 3) % (m === 7 ? 18 : 9) + 1;
        dates.push(day);
      }
    }
    const total = dates.reduce((sum, day) => sum + days[day], 0);
    tracks.push({total, projects: [
      {name: 'alexrivera/' + demoNames[q], count: Math.floor(total * .74), commits: [
        {date: dates.at(-1), title: ['Ship offline sync', 'Add searchable release history', 'Release the first public beta', 'Document the plugin API'][q]},
        {date: dates.at(-5), title: ['Reduce reconnect time', 'Fix timestamp formatting', 'Add keyboard shortcuts', 'Add an example integration'][q]},
        {date: dates.at(-10), title: ['Add integration tests', 'Introduce the activity feed', 'Publish the starter template', 'Simplify the build script'][q]},
      ]},
      {name: 'alexrivera/workbench', count: total - Math.floor(total * .74), commits: [
        {date: dates.at(-4), title: 'Refresh the component examples'},
      ]},
    ]});
  }
  return {year, username:'alexrivera', name:'Alex Rivera', demo:true, commits: Object.values(days).reduce((a,b) => a+b, 0),
    prs:84, reviews:36, days, tracks, languages:{TypeScript:6, CSS:2, Rust:1}, sizes:[5,2,1]};
}

function cover(className = '') {
  return '<div class="cover-art ' + className + '" aria-hidden="true"><div class="cover-disc"></div><div class="cover-sleeve"><span>✦</span></div><img src="' + coverUrl + '" alt=""></div>';
}

function home(error = '') {
  stopSound();
  data = null;
  const choices = Array.from({length:yearNow - 2007}, (_, index) => yearNow - index)
    .map(year => '<option' + (year === lastYear ? ' selected' : '') + '>' + year + '</option>').join('');
  app.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <div class="edition"><span></span> GITHUB YEAR IN REVIEW</div>
        <h1>Your code.<br><em>On record.</em></h1>
        <p class="lede">Turn a year of commits into a mixtape of what you built, when you shipped it, and the projects you kept coming back to.</p>
        <form id="generate" class="generate">
          <label for="username">GitHub username</label>
          <div class="form-row"><div class="input-wrap"><span aria-hidden="true">@</span><input id="username" placeholder="octocat" value="${clean(lastName || viewer?.login)}" required maxlength="39" autocomplete="off" spellcheck="false"></div>
          <select id="year" aria-label="Recap year">${choices}</select></div>
          <details class="extra-sources" ${lastSources ? 'open' : ''}>
            <summary>Include specific repos or branches</summary>
            <label for="sources">Extra public sources</label>
            <textarea id="sources" rows="3" maxlength="1900" placeholder="owner/repo&#10;owner/another-repo@feature-branch">${clean(lastSources)}</textarea>
            <small>One source per line, up to six. Use owner/repo@branch for work outside the default branch.</small>
          </details>
          <button class="primary" type="submit">${icon('play')} Play my recap ${icon('arrow')}</button>
          <p id="error" class="error" role="alert">${clean(error)}</p>
        </form>
        <aside id="private-area" class="private-area" hidden></aside>
        <div class="hero-meta"><span>${icon('lock',14)} Public activity only</span><button id="hero-demo" class="text-button">Try the sample mix ${icon('external',13)}</button></div>
      </div>
      <div class="album">
        <div class="album-top"><span>${icon('record',16)} PUSHPRINT MIXTAPE</span><span>VOL. ${yearNow}</span></div>
        ${cover()}
        <div class="album-bottom"><div><strong>The Commit Mix</strong><span>PUBLIC GITHUB • YEAR IN REVIEW</span></div><button id="album-play" class="circle" aria-label="Play sample mix">${icon('play',23)}</button></div>
      </div>
    </section>
    <section class="features" aria-label="Recap features">
      <article><span class="feature-icon lilac">${icon('bars')}</span><div><h2>Peak volume</h2><p>Find your busiest month and longest streak.</p></div></article>
      <article><span class="feature-icon orange">${icon('branch')}</span><div><h2>Quarterly tracklist</h2><p>Revisit projects and dated commits.</p></div></article>
      <article><span class="feature-icon lime">${icon('share')}</span><div><h2>Make it yours</h2><p>Write liner notes and drop your cover.</p></div></article>
    </section>`;
  $('#generate').onsubmit = event => {
    event.preventDefault();
    lastName = $('#username').value.trim().replace(/^@/, '');
    lastYear = Number($('#year').value);
    if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(lastName)) {
      $('#error').textContent = 'Enter a valid GitHub username.';
      return;
    }
    lastSources = $('#sources').value.trim();
    try { parseSources(lastSources); } catch (error) {
      $('#error').textContent = error.message;
      return;
    }
    navigate(lastName, lastYear, false, lastSources);
  };
  $('#year').onchange = event => { lastYear = Number(event.target.value); };
  $('#hero-demo').onclick = $('#album-play').onclick = sample;
  paintPrivateArea();
}

function navigate(username, year, demoMode = false, sources = '') {
  const options = {year, ...(demoMode ? {demo: '1'} : {}), ...(sources ? {sources} : {})};
  const path = serverMode
    ? (username ? '/recap/' + encodeURIComponent(username) + '?' + new URLSearchParams(options) : '/')
    : (username ? '?' + new URLSearchParams({user: username, ...options}) : location.pathname);
  history[username ? 'pushState' : 'replaceState']({}, '', path);
  route();
}

function sample() {
  navigate('sample', lastYear, true);
}

function githubForLookup(lookup, {signal, onWait} = {}) {
  return async (path, token, init) => {
    signal?.throwIfAborted();
    const isSearch = path.startsWith('/search/');
    if (isSearch && lookup.pages.has(path)) return lookup.pages.get(path);
    const request = async () => {
      try {
        const payload = await publicGitHub(path, token, signal, init);
        if (isSearch && !payload.incomplete_results) lookup.pages.set(path, payload);
        return payload;
      } catch (error) {
        if (isSearch && error.retryAt) lookup.retryAt = Math.max(lookup.retryAt, error.retryAt);
        throw error;
      }
    };
    const waitForReset = async () => {
      const delay = lookup.retryAt - Date.now();
      if (delay <= 0 || delay > 65000) return false;
      signal.throwIfAborted();
      onWait();
      await new Promise((resolve, reject) => {
        const abort = () => {
          clearTimeout(timer);
          reject(signal.reason);
        };
        const timer = setTimeout(() => {
          signal.removeEventListener('abort', abort);
          resolve();
        }, delay + 250);
        signal.addEventListener('abort', abort, {once: true});
      });
      return true;
    };
    if (isSearch && signal) await waitForReset();
    try {
      return await request();
    } catch (error) {
      if (!isSearch || !signal || !error.retryAt || !await waitForReset()) throw error;
      return request();
    }
  };
}

async function continueScan() {
  if (!data || !activeLookup || continuation) return;
  const previous = data;
  const lookup = activeLookup;
  const token = browserToken;
  const controller = new AbortController();
  const {signal} = controller;
  continuation = controller;
  scanFeedback = 'Scanning the remaining date ranges…';
  render();
  $('#continue-scan')?.focus({preventScroll: true});
  try {
    const github = githubForLookup(lookup, {
      signal,
      onWait: () => {
        scanFeedback = 'Waiting for GitHub’s rate limit to reset. The scan will resume automatically.';
        if ($('#scan-feedback')) $('#scan-feedback').textContent = scanFeedback;
      },
    });
    const updated = await recap(github, previous.username, previous.year, token, parseSources(lastSources), {
      deep: true, signal, publicPullsFallback: token ? publicPullsFallback : undefined,
    });
    if (signal.aborted || data !== previous || token !== browserToken) return;
    if (updated.scannedMatches >= previous.scannedMatches) {
      data = updated;
      lookup.data = updated;
    }
    const added = data.scannedMatches - previous.scannedMatches;
    scanFeedback = added > 0 ? 'Loaded ' + number(added) + ' more search matches.' :
      'GitHub returned no additional matches in this pass.';
  } catch {
    if (signal.aborted) return;
    scanFeedback = 'The scan paused. Your previous results are still here.';
  } finally {
    if (continuation === controller) {
      continuation = undefined;
      render();
    }
  }
}

function stopScan() {
  continuation?.abort();
  continuation = undefined;
}

const publicPullsFallback = (path, signal) => publicGitHub(path, null, signal);

async function loadRecap(username, year, rawSources) {
  const sources = parseSources(rawSources);
  // On the server, ask for a full mix first. If it cannot build one, do the search-only pass here.
  if (serverMode) {
    const response = await fetch('/api/mix?' + new URLSearchParams({username, year, sources: rawSources}), {cache: 'no-store'});
    const payload = await response.json().catch(() => ({fallback: true}));
    if (response.ok) return {...payload, fullRead: true};
    if (!payload.fallback) throw new Error(payload.error || 'Could not load this mix.');
  }
  const key = JSON.stringify([username.toLowerCase(), year, sources, viewer?.login]);
  const token = browserToken;
  const cached = publicCache.get(key);
  if (cached && cached.expires > Date.now()) {
    activeLookup = cached;
    return cached.data;
  }
  const lookup = {pages: new Map(), retryAt: 0, expires: Date.now() + 300000};
  activeLookup = lookup;
  const data = await recap(githubForLookup(lookup), username, year, token, sources, {
    publicPullsFallback: token ? publicPullsFallback : undefined,
  });
  if (token !== browserToken) return data;
  for (const [cacheKey, entry] of publicCache) {
    if (entry.expires < Date.now()) publicCache.delete(cacheKey);
  }
  if (publicCache.size >= 4) publicCache.delete(publicCache.keys().next().value);
  lookup.data = data;
  publicCache.set(key, lookup);
  return data;
}

async function route() {
  stopSound();
  stopScan();
  activeLookup = undefined;
  scanFeedback = '';
  repositoryFilter = '';
  const id = ++ticket;
  const params = new URLSearchParams(location.search);
  const username = serverMode ? location.pathname.match(/^\/recap\/([a-z\d-]+)\/?$/i)?.[1] : params.get('user');
  window.scrollTo(0, 0);
  if (!username) {
    home(params.get('connection') === 'failed' ? 'GitHub sign-in did not complete. Please try again.'
      : params.get('connection') === 'owner-only' ? 'Private mixes here are limited to the site owner. Public mixes work for everyone.' : '');
    return;
  }
  const year = Number(params.get('year'));
  lastYear = Number.isInteger(year) && year >= 2008 && year <= yearNow ? year : featuredYear;
  step = 0;
  data = null;
  if (params.get('demo') === '1' && username === 'sample') {
    // A real public year, snapshotted by scripts/sample.js. The made-up mix is only a fallback.
    try {
      const response = await fetch(new URL('./sample.json', import.meta.url));
      if (!response.ok) throw new Error();
      const snapshot = await response.json();
      if (id !== ticket) return;
      data = {...snapshot, demo: true};
      lastYear = snapshot.year;
    } catch {
      if (id !== ticket) return;
      data = demo(lastYear);
    }
  } else {
    lastName = username;
    lastSources = params.get('sources') || '';
    if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(username)) {
      navigate();
      home('Enter a valid GitHub username.');
      return;
    }
    app.innerHTML = '<section class="state" role="status"><div class="vinyl spinning" aria-hidden="true"></div><h1>Pressing your record…</h1><p>' + (serverMode ? 'Reading every repo GitHub counts for @' + clean(lastName) + '. A big year can take a minute.' : 'Finding public activity for @' + clean(lastName) + '.') + '</p><a href="./">Back to home</a></section>';
    try {
      const payload = await loadRecap(username, lastYear, lastSources);
      if (id !== ticket) return;
      data = payload;
    } catch (error) {
      if (id !== ticket) return;
      navigate();
      home(error.message || 'Unable to load that recap.');
      return;
    }
  }
  try { notes = JSON.parse(localStorage.getItem(notesKey())) || []; } catch { notes = []; }
  if (!Array.isArray(notes)) notes = [];
  render();
}

function notesKey() {
  return 'pushprint:notes:' + (data.demo ? 'sample' : data.username.toLowerCase()) + ':' + data.year;
}

function summary() {
  const monthly = Array(12).fill(0);
  let streak = 0;
  let run = 0;
  let prior = 0;
  let peak;
  const entries = Object.entries(data.days).sort(([a], [b]) => a.localeCompare(b));
  for (const [day, count] of entries) {
    monthly[Number(day.slice(5, 7)) - 1] += count;
    const time = Date.parse(day);
    run = time - prior === 86400000 ? run + 1 : 1;
    streak = Math.max(streak, run);
    prior = time;
    if (!peak || count > peak[1]) peak = [day, count];
  }
  return {monthly, streak, peak, active: entries.length};
}

function stats(items) {
  return '<div class="stats">' + items.map(([value,label]) => '<div><strong>' + (value == null ? '—' : number(value)) + '</strong><span>' + label + '</span></div>').join('') + '</div>';
}

function projectCommits(project) {
  return '<ul>' + project.commits.map(commit => `<li><time datetime="${clean(commit.date)}" title="${clean(commit.date)}">${date(commit.date)}</time>${commit.sha ? `<a href="https://github.com/${clean(project.name)}/commit/${clean(commit.sha)}" target="_blank" rel="noopener">${clean(commit.title)} ${icon('external',12)}</a>` : '<span>' + clean(commit.title) + '</span>'}</li>`).join('') + '</ul>';
}

function tracklist() {
  return data.tracks.map((track, i) => `<details class="track">
    <summary><span class="track-number">0${i+1}</span><div><strong>${quarterLabels[i]}</strong><span class="track-count">${number(track.total)} commits · ${number(track.projects.length)} repositories</span></div><span class="track-toggle" aria-hidden="true">+</span></summary>
    <div class="track-body">${track.projects.map((project, j) => `<details class="project" data-repo="${clean(project.name)}" data-count="${project.count}">
      <summary><strong>${clean(project.name)}</strong><span>${number(project.count)} commits</span></summary>
      <div class="project-body" data-quarter="${i}" data-project="${j}"></div>
    </details>`).join('') || '<p>No commits found in this quarter.</p>'}</div></details>`).join('');
}

function filterTracklist() {
  const search = repositoryFilter.trim().toLowerCase();
  let visibleQuarters = 0;
  for (const quarter of app.querySelectorAll('.track')) {
    let repositories = 0;
    let commits = 0;
    for (const project of quarter.querySelectorAll('.project')) {
      const match = project.dataset.repo.toLowerCase().includes(search);
      project.hidden = !match;
      if (match) {
        repositories++;
        commits += Number(project.dataset.count);
      }
    }
    quarter.hidden = Boolean(search && !repositories);
    if (!quarter.hidden) visibleQuarters++;
    quarter.querySelector('.track-count').textContent = number(commits) + ' commits · ' + number(repositories) +
      (repositories === 1 ? ' repository' : ' repositories');
  }
  $('#track-empty').hidden = visibleQuarters > 0;
}

function standoutProject() {
  const totals = new Map();
  for (const track of data.tracks) {
    for (const project of track.projects) totals.set(project.name, (totals.get(project.name) || 0) + project.count);
  }
  return [...totals].sort(([nameA, countA], [nameB, countB]) => countB - countA || nameA.localeCompare(nameB))[0];
}

function profileEmbed({username, year}) {
  const cardSite = serverMode && location.protocol === 'https:' ? location.origin
    : hostedAuth || 'https://pushprint.flyboybyte.com';
  const login = encodeURIComponent(username);
  const recap = new URL('/recap/' + login, cardSite);
  const card = new URL('/card/' + login + '.svg', cardSite);
  const light = new URL(card);
  if (!serverMode && location.protocol === 'https:') {
    recap.href = new URL(location.pathname, location.origin).href;
    recap.searchParams.set('user', username);
  }
  recap.searchParams.set('year', year);
  card.searchParams.set('year', year);
  light.searchParams.set('year', year);
  light.searchParams.set('theme', 'light');
  return `<a href="${clean(recap.href)}">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="${clean(light.href)}">
    <img src="${clean(card.href)}" alt="@${clean(username)}'s ${year} Pushprint recap" width="495">
  </picture>
</a>`;
}

function profileExport() {
  if (data.demo || data.privateMix) return '';
  return `<section class="profile-export">
    <label for="profile-block">Profile README card</label>
    <p>Paste this block into your GitHub profile README. It links to this public mix and follows the reader’s color theme.</p>
    <textarea id="profile-block" rows="6" readonly spellcheck="false">${clean(profileEmbed(data))}</textarea>
    <button class="outline" type="button" id="copy-profile">Copy README block</button>
    <p id="profile-status" role="status"></p>
  </section>`;
}

function render() {
  const {monthly, streak, peak, active} = summary();
  const max = Math.max(...monthly);
  const loudest = monthly.indexOf(max);
  const languages = Object.entries(data.languages).sort((a,b) => b[1] - a[1]);
  const sizes = data.sizes.reduce((sum, count) => sum + count, 0);
  const standout = step === 3 ? standoutProject() : null;
  // Tracks 0-4 are the A-side; any step past them is a B-side card.
  const cards = bsides(data);
  const card = cards[step - chapters.length];
  const side = card ? cards.map(item => item.label) : chapters;
  const first = card ? chapters.length : 0;
  const title = side[step - first];
  const last = step === chapters.length + cards.length - 1;
  const subtitle = data.demo ? 'SAMPLE MIX' + (data.username && data.username !== 'alexrivera' ? ' · @' + data.username : '') : data.privateMix ? 'PRIVATE MIX · @' + data.username : '@' + data.username;
  const incompleteScans = data.sources?.filter(source => source.state !== 'complete').length || 0;
  const mixAccess = ownPublicMix() ? '<aside id="private-area" class="private-area" hidden></aside>'
    : data.privateMix ? '<button type="button" class="outline" data-public-mix>Return to public mix</button>' : '';
  const coverage = !card && !data.demo && (step === 2 || data.limited || scanFeedback) ? `<aside class="data-note" aria-label="Commit coverage">
    <p>${data.privateMix ? 'Found ' + number(data.commits) + ' unique commits across public and authorized private repositories.'
      : data.counted ? 'Found ' + number(data.commits) + ' unique public commits for ' + data.year + '. GitHub’s profile reports ' + number(data.counted.commits) + ' commit contributions. The sources and counting rules can differ.'
      : data.fullRead ? 'Found ' + number(data.commits) + ' unique public commits for ' + data.year + ' from GitHub search and direct repository reads.' + (!viewer && configured ? ' Connect GitHub to compare with the profile count.' : '')
      : data.searchUnavailable ? 'GitHub search was unavailable. The recap uses the selected repositories and branches.'
      : 'Loaded ' + number(data.scannedMatches) + ' of ' + number(data.searchMatches) + ' GitHub search matches. Search covers indexed public default branches.' + (data.added ? ' Direct scans added ' + number(data.added) + ' unique commits.' : '') + (serverMode && !viewer && configured ? ' Connect GitHub for the full count.' : '')}
      Each commit hash counts once.</p>
    ${incompleteScans ? '<p>' + number(incompleteScans) + ' repository scans were incomplete or unavailable. See scan status in What you shipped.</p>' : ''}
    ${!data.privateMix && activeLookup && (data.scannedMatches < data.searchMatches || continuation)
      ? '<button type="button" id="continue-scan" class="text-button">' + (continuation ? 'Stop scan' : 'Continue scan') + '</button>' : ''}
    ${scanFeedback ? '<p id="scan-feedback" role="status">' + clean(scanFeedback) + '</p>' : ''}
    ${step === 2 && data.sources?.length ? '<ul>' + data.sources.map(source => '<li>' + clean(source.source) + ' · ' + ({complete:'Scanned', partial:'Partial scan', unavailable:'Unavailable'}[source.state]) + (source.state === 'unavailable' ? '' : ' · ' + number(source.commitCount) + ' commits found') + '</li>').join('') + '</ul>' : ''}
  </aside>` : '';
  const pages = [
    () => `<div class="story-split"><div><div class="eyebrow">${data.year} MIXTAPE · ${clean(subtitle)}</div><h1>Your year<br>on record.</h1><p>A mix for ${clean(data.name)}, pressed from ${data.privateMix ? 'public activity and your authorized private repositories' : 'public GitHub activity'}.</p>${stats([[data.commits,data.limited ? 'Commits found' : 'Commits'],[data.prs,'Public PRs opened'],[data.reviews ?? active,data.reviews == null ? 'Active days' : 'Reviews']])}${data.counted?.previousTotal != null ? '<p>' + number(data.counted.total) + ' contributions on GitHub in ' + data.year + ', ' + number(data.counted.previousTotal) + ' in ' + (data.year - 1) + (data.year === yearNow ? ' (this year is not over)' : '') + '.</p>' : ''}${mixAccess}</div>${cover('story-cover')}</div>`,
    () => `<div class="eyebrow">PEAK VOLUME</div><h1>${max ? new Date(Date.UTC(2025,loudest,1)).toLocaleString('en',{month:'long',timeZone:'UTC'}) + ' was loud.' : 'A quiet year.'}</h1><p>${max ? number(max) + (data.limited ? ' commits found in the busiest month of this scan.' : ' commits in your busiest month.') : 'No commits surfaced for this year.'}</p>
      <div class="bars" aria-label="Monthly commits">${monthly.map((amount,i) => `<div title="${months[i]}: ${amount} commits"><span class="bar ${max && amount === max ? 'peak' : ''}" style="--height:${max ? amount / max * 100 : 0}%"></span><span>${months[i]}</span></div>`).join('')}</div>
      ${stats([[active,'Active days'],[streak,'Longest streak (days)'],[peak?.[1] ?? 0,peak ? 'Commits on ' + date(peak[0]) : 'Peak day']])}`,
    () => `<div class="eyebrow">QUARTERLY TRACKLIST</div><h1>What you shipped.</h1><p>${data.demo ? 'Open a repository to see its dated commits.' : number(data.repositoryCount) + (data.privateMix ? ' repositories found. Open any repository' : ' public repositories found. Open any repository') + ' to see its dated commits.'}</p><div class="repo-filter"><label for="repo-filter">Find a repository</label><input type="search" id="repo-filter" value="${clean(repositoryFilter)}" placeholder="Search by repo or owner"></div><div class="tracklist">${tracklist()}</div><p id="track-empty" role="status" hidden>No matching repositories.</p>`,
    () => `<div class="eyebrow">DEEP CUTS</div><h1>Behind the mix.</h1>${standout ? `<div class="standout"><span>${data.limited ? 'TOP PROJECT IN THIS SCAN' : 'TOP PROJECT'}</span><strong>${clean(standout[0])}</strong><span>${number(standout[1])} commits</span></div>` : ''}<div class="detail-grid"><section><h2>Project languages</h2><p>Primary languages of contributing repositories with available metadata.</p>${languages.length ? languages.map(([name,count]) => `<div class="meter"><span>${clean(name)}</span><i style="--fill:${count / languages[0][1] * 100}%"></i><b>${count}</b></div>`).join('') : '<p>No matching repository languages found.</p>'}</section><section><h2>Commit sizes</h2><p>${sizes ? 'A sample of ' + sizes + ' commits, grouped by lines changed.' : 'Commit sizes are unavailable for this mix.'}</p>${sizes ? data.sizes.map((count,i) => `<div class="meter"><span>${['Under 50','50–249','250+'][i]}</span><i style="--fill:${count / sizes * 100}%"></i><b>${count}</b></div>`).join('') : ''}</section></div>`,
    () => data.privateMix ? `<div class="vinyl locked" aria-hidden="true">${icon('lock', 30)}</div><div class="eyebrow">PRIVATE SESSION</div><h1>For your ears only.</h1><p>This mix includes private repository activity. View it in this tab, or switch to the public mix to export a cover or tracklist.</p><button type="button" class="outline" data-public-mix>Return to public mix</button>` : `<div class="eyebrow">LINER NOTES</div><h1>Drop your cover.</h1><div class="share-grid"><div class="share-card"><span>PUSHPRINT RECORDS <b>${data.year}</b></span><strong>@${clean(data.username)}</strong><p>${number(data.commits)} commits · ${number(streak)} day streak</p><span>${clean(languages.slice(0,3).map(([name]) => name).join(' / ') || 'PUBLIC GITHUB MIX')}</span></div><div><label for="notes">Add your own liner notes</label><textarea id="notes" maxlength="1200" rows="4" placeholder="What are you proudest of shipping?">${clean(notes[0])}</textarea><div class="share-actions"><button class="primary" id="download">${icon('download')} Cover PNG</button><button class="outline" id="story">Story PNG</button><button class="outline" id="markdown">Notes .md</button><button class="text-button" id="copy">Share recap ${icon('share',13)}</button></div><p><a href="./">Make your own mix</a></p><p id="status" role="status"></p></div></div>${profileExport()}`,
  ];
  const bside = card && `<canvas class="bside" role="img" aria-label="${clean(card.label + ': ' + card.headline + ' ' + card.line)}"></canvas>
    ${data.privateMix ? '<p class="bside-note">Private mixes stay in this tab, so these cannot be saved.</p>'
      : `<div class="bside-actions"><button class="primary" type="button" data-save="1920">${icon('download')} Story</button><button class="outline" type="button" data-save="1350">Post</button></div>`}
    <p id="status" role="status"></p>`;
  app.innerHTML = `<section class="player ${card ? 'theme-b card-' + card.color : 'theme-' + step}" aria-label="Recap player">
    <div class="player-top"><span>${icon('record')} ${clean(subtitle.replace('PRIVATE MIX', 'PRIVATE'))} · ${data.year}</span><div class="player-tools"><button id="soundtrack" class="soundtrack" type="button">${icon('audio', 17)}</button><a href="./" aria-label="Exit recap">×</a></div></div>
    <nav class="progress" aria-label="Recap chapters">${side.map((name,i) => `<button data-step="${first + i}" class="${first + i <= step ? 'played' : ''}" aria-label="${name}" ${first + i === step ? 'aria-current="step"' : ''}></button>`).join('')}</nav>
    <div class="slide" role="region" aria-label="${title}" tabindex="0">${card ? bside : pages[step]()}${coverage}</div>
    <div class="controls"><button class="circle prev" aria-label="Previous track" ${step === 0 ? 'disabled' : ''}>${icon('back')}</button><span>${step - first + 1} / ${side.length} &nbsp;·&nbsp; ${card ? 'B-side' : title}</span><button class="primary next">${step === 0 ? 'Play mix' : last ? 'Replay' : step === chapters.length - 1 ? 'B-sides' : 'Next track'} ${icon('arrow')}</button></div>
  </section>`;
  paintPrivateArea();
  const publicMix = $('[data-public-mix]');
  if (publicMix) publicMix.onclick = returnToPublic;
  updateSoundButton();
  $('#soundtrack').onclick = toggleSound;
  if ($('#continue-scan')) $('#continue-scan').onclick = () => {
    if (!continuation) return continueScan();
    stopScan();
    scanFeedback = 'Scan stopped. Your previous results are still here.';
    render();
  };
  const repoFilter = $('#repo-filter');
  if (repoFilter) {
    repoFilter.oninput = event => {
      repositoryFilter = event.target.value;
      filterTracklist();
    };
    filterTracklist();
  }
  document.querySelectorAll('[data-step]').forEach(button => button.onclick = () => move(Number(button.dataset.step)));
  app.querySelectorAll('.project').forEach(project => project.addEventListener('toggle', () => {
    if (!project.open) return;
    const body = project.querySelector('.project-body');
    if (!body.hasChildNodes()) body.innerHTML = projectCommits(data.tracks[body.dataset.quarter].projects[body.dataset.project]);
  }));
  $('.prev').onclick = () => move(step - 1);
  $('.next').onclick = () => move(last ? 0 : step + 1);
  if (card) paintCard(card);
  if (step === chapters.length - 1 && !data.privateMix) {
    $('#notes').oninput = event => {
      notes[0] = event.target.value;
      try { localStorage.setItem(notesKey(), JSON.stringify(notes)); } catch {}
    };
    $('#download').onclick = () => downloadCover(false);
    $('#story').onclick = () => downloadCover(true);
    $('#markdown').onclick = () => {
      const lines = ['# ' + data.year + ' Pushprint — @' + data.username,
        '', data.commits + ' commits · ' + streak + ' day streak', '', notes[0] || '', '', '## Tracklist', ''];
      for (const [index, track] of data.tracks.entries()) {
        lines.push('### ' + quarterLabels[index]);
        for (const project of track.projects) {
          lines.push('- ' + project.name + ' (' + project.count + ' commits)');
          for (const commit of project.commits) lines.push('  - ' + commit.date.slice(0,10) + ' — ' + commit.title);
        }
      }
      download(new Blob([lines.join('\n')], {type:'text/markdown'}), 'md');
      $('#status').textContent = 'Liner notes downloaded.';
    };
    const copyProfile = $('#copy-profile');
    if (copyProfile) copyProfile.onclick = async () => {
      const block = $('#profile-block');
      const status = $('#profile-status');
      try {
        await navigator.clipboard.writeText(block.value);
        status.textContent = 'README block copied.';
      } catch {
        block.focus();
        block.select();
        status.textContent = 'Block selected. Copy it to your clipboard.';
      }
    };
    $('#copy').onclick = async () => {
      if (navigator.share) {
        try {
          await navigator.share({title: '@' + data.username + ' · ' + data.year + ' Pushprint', url: location.href});
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      try {
        await navigator.clipboard.writeText(location.href);
        $('#status').textContent = 'Recap link copied.';
      } catch {
        $('#status').textContent = 'Copy the recap URL from your address bar.';
      }
    };
  }
}

function download(blob, extension) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pushprint-' + data.username + '-' + data.year + (extension.includes('.') ? '-' : '.') + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function paintCard(card) {
  const canvas = $('.bside');
  const recap = data;
  const meta = {
    username: recap.username, year: recap.year,
    tag: recap.demo ? 'SAMPLE MIX' : recap.privateMix ? 'PRIVATE' : 'B-SIDE',
    footnote: recap.limited ? 'FROM ' + number(recap.commits) + ' COMMITS FOUND' : location.host.toUpperCase(),
  };
  await Promise.all([document.fonts.load('700 100px Space'), document.fonts.load('500 30px Plex')]).catch(() => {});
  if (recap !== data || !canvas.isConnected) return;
  drawCard(canvas, card, meta);
  app.querySelectorAll('[data-save]').forEach(button => button.onclick = () => {
    const picture = document.createElement('canvas');
    drawCard(picture, card, meta, Number(button.dataset.save));
    saveImage(picture, card.id + (button.dataset.save === '1920' ? '-story' : ''), recap);
  });
}

// Phones get the share sheet, which can save to the photo library or post straight on. Elsewhere it downloads.
function saveImage(canvas, name, recap) {
  canvas.toBlob(async blob => {
    if (!blob || recap !== data) return;
    const file = new File([blob], 'pushprint-' + recap.username + '-' + recap.year + '-' + name + '.png', {type: 'image/png'});
    const say = message => { if ($('#status')) $('#status').textContent = message; };
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [file]})) {
      try {
        await navigator.share({files: [file]});
        return say('Picture shared.');
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    download(blob, name + '.png');
    say('Picture downloaded.');
  });
}

// The two pictures people post: a square cover and a 9:16 story. Art on top, the year's figures below.
async function downloadCover(story) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = story ? 1920 : 1080;
  const context = canvas.getContext('2d');
  const recap = data;
  const {monthly, streak, active} = summary();
  const image = new Image();
  image.src = coverUrl;
  await Promise.all([
    image.decode().catch(() => {}),
    document.fonts.load('700 100px Space').catch(() => {}),
    document.fonts.load('500 30px Plex').catch(() => {}),
  ]);
  if (recap !== data) return;
  const ink = '#19171d';
  const lime = '#ddf681';
  const lilac = '#c8b7fa';
  const write = (text, x, y, font, color, width = 950, align = 'left') => {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(text, x, y, width);
  };
  const title = size => '700 ' + size + 'px Space, sans-serif';
  const mono = size => '500 ' + size + 'px Plex, monospace';
  if (story) {
    // Layout from a friend's mock-up: spine lettering, art off the edge, figures stacked with icons.
    context.fillStyle = lilac;
    context.fillRect(0, 0, 1080, 1920);
    if (image.naturalWidth) context.drawImage(image, 0, 60, 1000, 900, 140, 0, 1080, 972);
    else {
      context.fillStyle = ink;
      context.beginPath();
      context.arc(610, 486, 360, 0, Math.PI * 2);
      context.fill();
    }
    context.save();
    context.translate(88, 920);
    context.rotate(-Math.PI / 2);
    write('PUSHPRINT / ' + data.year, 0, 0, mono(48), ink, 760);
    context.restore();
    write('On record.', 134, 1130, title(168), ink, 900);
    write('@' + data.username, 140, 1202, title(48), ink, 900);
    const glyph = (name, x, y) => {
      context.strokeStyle = ink;
      context.lineWidth = 7;
      context.lineCap = 'round';
      context.beginPath();
      const ring = (cx, cy) => { context.moveTo(cx + 11, cy); context.arc(cx, cy, 11, 0, Math.PI * 2); };
      if (name === 'commit') {
        ring(x + 35, y);
        context.moveTo(x, y); context.lineTo(x + 24, y);
        context.moveTo(x + 46, y); context.lineTo(x + 70, y);
      } else if (name === 'pull') {
        ring(x + 14, y - 22); ring(x + 14, y + 22); ring(x + 56, y + 22);
        context.moveTo(x + 14, y - 11); context.lineTo(x + 14, y + 11);
        context.moveTo(x + 56, y + 11); context.lineTo(x + 56, y - 8);
        context.quadraticCurveTo(x + 56, y - 22, x + 36, y - 22);
      } else {
        context.roundRect(x + 6, y - 24, 58, 54, 8);
        context.moveTo(x + 6, y - 6); context.lineTo(x + 64, y - 6);
        context.moveTo(x + 20, y - 32); context.lineTo(x + 20, y - 20);
        context.moveTo(x + 50, y - 32); context.lineTo(x + 50, y - 20);
      }
      context.stroke();
    };
    const rows = [['commit', number(data.commits), data.limited ? 'commits found' : 'commits'],
      ...(data.prs == null ? [] : [['pull', number(data.prs), 'public PRs']]),
      ['calendar', number(streak), 'day streak']];
    rows.forEach(([name, value, label], index) => {
      const y = 1310 + index * 130;
      glyph(name, 140, y);
      write(value, 260, y + 8, title(80), ink, 500);
      write(label, 262, y + 48, mono(30), ink, 500);
    });
    const max = Math.max(...monthly, 1);
    monthly.forEach((amount, index) => {
      const bar = Math.max(6, amount / max * 110);
      context.fillStyle = amount === max ? ink : '#19171d55';
      context.beginPath();
      context.roundRect(140 + index * 75, 1800 - bar, 62, bar, 6);
      context.fill();
      write('JFMAMJJASOND'[index], 171 + index * 75, 1836, mono(22), ink, 62, 'center');
    });
    write(data.demo ? 'SAMPLE MIX' : 'PUBLIC GITHUB MIX', 1030, 1885, mono(22), ink, 400, 'right');
    saveImage(canvas, 'cover-story', recap);
    return;
  }
  // The artwork's own backdrop, so it has no visible edge.
  context.fillStyle = '#b896fd';
  if (image.naturalWidth) {
    context.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    context.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  context.fillRect(0, 0, 1080, canvas.height);
  const art = (x, y, width) => {
    const height = width * .74;
    if (image.naturalWidth) {
      context.drawImage(image, 0, 130, 1000, 740, x, y, width, height);
      return;
    }
    for (const [radius, color] of [[.36, ink], [.11, lime], [.012, ink]]) {
      context.fillStyle = color;
      context.beginPath();
      context.arc(x + width / 2, y + height / 2, width * radius, 0, Math.PI * 2);
      context.fill();
    }
  };
  const bars = (x, y, width, height) => {
    const max = Math.max(...monthly, 1);
    const step = width / 12;
    monthly.forEach((amount, index) => {
      const bar = Math.max(6, amount / max * height);
      context.fillStyle = amount === max ? lime : '#5b5368';
      context.beginPath();
      context.roundRect(x + index * step, y + height - bar, step - 10, bar, 6);
      context.fill();
      write('JFMAMJJASOND'[index], x + index * step + (step - 10) / 2, y + height + 34, mono(22), '#a9a3b5', step, 'center');
    });
  };
  const label = data.demo ? 'SAMPLE MIX' : 'PUBLIC GITHUB MIX';
  const language = Object.entries(data.languages).sort((a, b) => b[1] - a[1])[0]?.[0];
  const facts = [[number(streak), 'DAY STREAK'], [number(active), 'ACTIVE DAYS'],
    data.prs == null ? [language || '—', 'TOP LANGUAGE'] : [number(data.prs), 'PUBLIC PRS']];
  const panel = top => {
    context.fillStyle = ink;
    context.beginPath();
    context.roundRect(0, top, 1080, 1080 - top, [48, 48, 0, 0]);
    context.fill();
  };
  write('PUSHPRINT / ' + data.year, 64, 82, mono(34), ink);
  write(label, 1016, 82, mono(26), ink, 400, 'right');
  art(170, 105, 740);
  panel(668);
  write('@' + data.username, 64, 748, title(48), lime, 520);
  write(number(data.commits), 56, 895, title(150), '#fff', 540);
  write(data.limited ? 'COMMITS FOUND' : 'COMMITS', 64, 940, mono(28), lilac);
  bars(630, 730, 396, 175);
  write(facts.map(([value, name]) => value + ' ' + name).join('   ·   '), 64, 1032, mono(25), '#fff', 952);
  saveImage(canvas, 'cover', recap);
}

function move(next) {
  if (!data || next < 0 || next >= chapters.length + bsides(data).length || next === step) return;
  step = next;
  render();
  if (!matchMedia('(max-width:650px) and (min-height:360px)').matches) {
    $('.player').scrollIntoView({block:'nearest'});
  }
  $('[aria-current="step"]').focus({preventScroll:true});
}
document.addEventListener('keydown', event => {
  if (event.target.matches('input,textarea,select') || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'ArrowRight') move(step + 1);
  if (event.key === 'ArrowLeft') move(step - 1);
});
let touch;
app.addEventListener('touchstart', event => {
  const {clientX, clientY} = event.changedTouches[0];
  touch = [clientX,clientY];
}, {passive:true});
app.addEventListener('touchend', event => {
  if (!touch || event.target.closest('textarea,input,button,a,summary')) return;
  const {clientX,clientY} = event.changedTouches[0];
  if (Math.abs(clientX - touch[0]) > 65 && Math.abs(clientY - touch[1]) < 55) move(step + (clientX < touch[0] ? 1 : -1));
  touch = null;
}, {passive:true});
$('#header-demo').onclick = sample;
function updateConnection(prefill = false) {
  const connect = $('#connect');
  connect.textContent = viewer ? 'Disconnect' : 'Connect GitHub';
  connect.setAttribute('aria-label', viewer ? 'Disconnect @' + viewer.login : 'Connect GitHub');
  connect.title = viewer ? 'Disconnect @' + viewer.login : 'Connect GitHub';
  if (viewer && $('#username') && (prefill || !$('#username').value)) {
    lastName = viewer.login;
    $('#username').value = viewer.login;
  }
}

$('#connect').onclick = async () => {
  if (!serverMode) {
    if (browserToken) {
      browserToken = null;
      viewer = null;
      privateRepos = [];
      privateCount = 0;
      privateStatus = '';
      privateMessage = '';
      privateLoading = false;
      publicCache.clear();
      updateConnection();
      navigate();
    } else if (hostedAuth) {
      location.assign(new URL('/auth/login', hostedAuth));
    } else $('#token-dialog').showModal();
  } else if (viewer) {
    const response = await fetch('/auth/logout', {method:'POST'});
    if (response.ok) location.assign('/');
  } else {
    $('#connection-on').hidden = !configured;
    $('#connection-off').hidden = configured;
    const login = new URL('/auth/login', location.origin);
    if (data && !data.demo && !data.privateMix) {
      login.searchParams.set('returnTo', '/recap/' + encodeURIComponent(data.username) + '?year=' + data.year);
    }
    $('.connect-go').href = login.href;
    $('#connection').showModal();
  }
};

$('#token-dialog').addEventListener('close', () => {
  connectAttempt++;
  $('#github-token').value = '';
  $('#token-error').textContent = '';
  $('#token-form button').disabled = false;
});
$('#token-form').onsubmit = async event => {
  event.preventDefault();
  const token = $('#github-token').value.trim();
  $('#github-token').value = '';
  if (!/^github_pat_[a-z\d_]+$/i.test(token)) {
    $('#token-error').textContent = 'Enter a GitHub fine-grained token.';
    return;
  }
  const attempt = ++connectAttempt;
  const button = $('#token-form button');
  button.disabled = true;
  $('#token-error').textContent = '';
  try {
    const account = await publicGitHub('/user', token);
    if (attempt !== connectAttempt || !$('#token-dialog').open) return;
    browserToken = token;
    viewer = {login: account.login};
    publicCache.clear();
    updateConnection(true);
    $('#token-dialog').close();
    if (new URLSearchParams(location.search).has('user')) await route();
    if (canPlayPrivate()) findPrivateRepos();
  } catch (error) {
    if (attempt === connectAttempt && $('#token-dialog').open) $('#token-error').textContent = error.message;
  } finally {
    if (attempt === connectAttempt) button.disabled = false;
  }
};
window.addEventListener('popstate', route);
// On the server, know who is signed in before the first lookup, so it can use their token.
(serverMode ? fetch('/api/session', {cache: 'no-store'}).then(response => response.json()).then(session => {
  viewer = session.user;
  configured = session.configured;
  installUrl = typeof session.installUrl === 'string' && session.installUrl.startsWith('https://github.com/apps/') ? session.installUrl : null;
  serverPrivate = session.privateAvailable === true;
  updateConnection();
}).catch(() => {}) : Promise.resolve()).finally(async () => {
  await route();
  if (serverPrivate && (!data || ownPublicMix())) findPrivateRepos();
});
document.addEventListener('click', event => {
  const homeLink = event.target.closest('a[href="./"]');
  if (!homeLink || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate();
});
