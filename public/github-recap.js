function search(github, kind, query, page = 1, size = 100, token) {
  return github('/search/' + kind + '?' + new URLSearchParams({q: query, per_page: size, page, ...(kind === 'commits' ? {sort: 'author-date', order: 'asc'} : {})}), token);
}

const searchPageSize = 100;
const searchResultLimit = 1000;

async function collectCommits(github, login, year, first, token, {deep = false, signal} = {}) {
  const commits = [...first.items];
  let limited = first.incomplete_results;
  let requestsLeft = deep ? 100 : token ? 27 : 23;
  const query = (from, to) => 'author:' + login + ' author-date:' + from + '..' + to + ' is:public';
  const fetchWindow = (window, page) => search(github, 'commits', query(window.from, window.to), page, searchPageSize, token);
  const isoDate = time => new Date(time).toISOString().slice(0, 10);
  const monthStart = month => Date.UTC(year, month, 1);
  const window = (start, end) => ({from: isoDate(monthStart(start)), to: isoDate(monthStart(end) - 1), start, end});
  let windows = [{...window(0, 12), result: first}];

  // Keep date windows disjoint. Retain parent results as a fallback if a narrower search fails.
  if (first.total_count > searchResultLimit) {
    const quarters = [0, 3, 6, 9].map(start => window(start, start + 3));
    const load = async ranges => {
      signal?.throwIfAborted();
      requestsLeft -= ranges.length;
      const results = await Promise.allSettled(ranges.map(range => fetchWindow(range, 1)));
      return results.flatMap((result, index) => {
        if (result.status === 'rejected') {
          limited = true;
          return [];
        }
        commits.push(...result.value.items);
        limited ||= result.value.incomplete_results;
        return [{...ranges[index], result: result.value}];
      });
    };
    windows = await load(quarters);
    const dense = windows.filter(range => range.result.total_count > searchResultLimit);
    for (const range of dense) {
      const months = [range.start, range.start + 1, range.start + 2].map(start => window(start, start + 1));
      const narrower = await load(months);
      if (narrower.length === months.length) {
        windows.splice(windows.indexOf(range), 1, ...narrower);
      }
    }
    if (deep) {
      const day = 86400000;
      for (let index = 0; index < windows.length && requestsLeft >= 2; index++) {
        const range = windows[index];
        const start = Date.parse(range.from);
        const end = Date.parse(range.to);
        if (range.result.total_count <= searchResultLimit || start === end) continue;
        const split = start + Math.floor((end - start) / day / 2) * day;
        const narrower = await load([{from: range.from, to: isoDate(split)}, {from: isoDate(split + day), to: range.to}]);
        if (narrower.length === 2) windows.splice(index--, 1, ...narrower);
      }
    }
  }

  // Fetch one additional page per window per round so late quarters get coverage too.
  for (let page = 2; page <= searchResultLimit / searchPageSize; page++) {
    const pending = windows.filter(range => range.result.total_count > (page - 1) * searchPageSize);
    if (!pending.length) break;
    if (pending.length > requestsLeft) limited = true;
    const scheduled = pending.slice(0, requestsLeft);
    requestsLeft -= scheduled.length;
    for (let index = 0; index < scheduled.length; index += 3) {
      signal?.throwIfAborted();
      const batch = await Promise.allSettled(scheduled.slice(index, index + 3).map(range => fetchWindow(range, page)));
      for (const result of batch) {
        if (result.status === 'rejected') {
          limited = true;
        } else {
          commits.push(...result.value.items);
          limited ||= result.value.incomplete_results;
        }
      }
      if (batch.some(result => result.status === 'rejected' && [403, 429].includes(result.reason?.status))) {
        return {commits, limited: true};
      }
    }
    if (!requestsLeft) break;
  }
  return {commits, limited};
}

export function parseSources(input) {
  const sources = new Map();
  for (const entry of input.split(/[\n,]+/).map(value => value.trim()).filter(Boolean)) {
    const [name, ref, extra] = entry.split('@');
    if (!/^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i.test(name) ||
        /\/(?:\.|\.\.)$/.test(name) || extra !== undefined ||
        (ref !== undefined && (!ref || ref.length > 200 || /\s/.test(ref)))) {
      throw Object.assign(new Error('Use owner/repo or owner/repo@branch for each extra source.'), {status: 400});
    }
    sources.set(name.toLowerCase() + '@' + (ref || ''), {name, ref});
  }
  if (sources.size > 6) throw Object.assign(new Error('Enter up to six extra sources.'), {status: 400});
  return [...sources.values()];
}

async function scanSource(github, source, login, year, token) {
  const status = {source: source.name + (source.ref ? '@' + source.ref : ''), state: 'complete', commits: []};
  try {
    const repo = await github('/repos/' + source.name, token);
    if (repo.private !== Boolean(source.private)) return {...status, state: 'unavailable'};
    const maxPages = token ? 20 : 5;
    for (let page = 1; page <= maxPages; page++) {
      const query = new URLSearchParams({
        sha: source.ref || repo.default_branch,
        author: login, since: (year - 1) + '-12-30T00:00:00Z',
        until: (year + 1) + '-01-03T00:00:00Z', per_page: 100, page,
      });
      const items = await github('/repos/' + repo.full_name + '/commits?' + query, token);
      for (const item of items) {
        if (!item.commit.author.date?.startsWith(year + '-')) continue;
        status.commits.push({...item, repository: repo});
      }
      if (items.length < 100) return status;
    }
    status.state = 'partial';
  } catch (error) {
    if (error.status !== 409) status.state = status.commits.length ? 'partial' : 'unavailable';
  }
  return status;
}

export async function recap(github, username, year, token, sources = [], options = {}) {
  const user = await github('/users/' + username, token);
  const range = year + '-01-01..' + year + '-12-31';
  const query = 'author:' + user.login + ' author-date:' + range + ' is:public';
  let searchError;
  const [first, pulls, repos] = await Promise.all([
    search(github, 'commits', query, 1, 100, token).catch(error => {
      searchError = error;
      return {items: [], total_count: 0, incomplete_results: true};
    }),
    search(github, 'issues', 'author:' + user.login + ' is:pr is:public created:' + range, 1, 1, token).catch(() => null),
    github('/users/' + user.login + '/repos?sort=pushed&per_page=100', token).catch(() => []),
  ]);
  const {commits, limited} = await collectCommits(github, user.login, year, first, token, options);
  options.signal?.throwIfAborted();
  const scans = [];
  for (let index = 0; index < sources.length; index += 2) {
    options.signal?.throwIfAborted();
    const batch = sources.slice(index, index + 2);
    scans.push(...await Promise.all(batch.map(source => scanSource(github, source, user.login, year, token))));
  }
  if (searchError && !scans.some(scan => scan.state !== 'unavailable')) throw searchError;
  const indexedMatches = new Set(commits
    .filter(item => item.commit.author.date?.startsWith(year + '-'))
    .map(item => item.repository.full_name.toLowerCase() + ':' + item.sha)).size;
  const indexedHashes = new Set(commits.map(item => item.sha));
  const added = new Set(scans.flatMap(scan => scan.commits.map(item => item.sha)).filter(sha => !indexedHashes.has(sha))).size;
  const days = {};
  const unique = new Map();
  const repoPreference = repo => Number(!repo.fork) * 2 + Number(repo.full_name.toLowerCase().startsWith(user.login.toLowerCase() + '/'));
  for (const item of [...commits, ...scans.flatMap(scan => scan.commits)]) {
    const date = item.commit.author.date?.slice(0, 10);
    if (!date?.startsWith(year + '-')) continue;
    const previous = unique.get(item.sha);
    if (!previous || repoPreference(item.repository) > repoPreference(previous.repository)) {
      unique.set(item.sha, item);
    } else if (previous.repository.full_name === item.repository.full_name && item.repository.language) {
      previous.repository = item.repository;
    }
  }
  const sample = [...unique.values()].sort((a, b) => Date.parse(a.commit.author.date) - Date.parse(b.commit.author.date));
  for (const item of sample) {
    const date = item.commit.author.date.slice(0, 10);
    days[date] = (days[date] || 0) + 1;
  }
  const sampleCount = Math.min(8, sample.length);
  const details = await Promise.allSettled(Array.from({length: sampleCount}, (_, index) => {
    const item = sample[Math.floor((index + 0.5) * sample.length / sampleCount)];
    return github('/repos/' + item.repository.full_name + '/commits/' + item.sha, token);
  }));
  const sizes = [0, 0, 0];
  for (const detail of details) {
    if (detail.status !== 'fulfilled' || !detail.value.stats) continue;
    const lines = detail.value.stats.total;
    sizes[lines < 50 ? 0 : lines < 250 ? 1 : 2]++;
  }
  const repoNames = new Set(sample.map(item => item.repository.full_name));
  const languages = {};
  const repositoryMetadata = new Map(repos.map(repo => [repo.full_name, repo]));
  for (const item of sample) {
    const repo = item.repository;
    if (repo.language) repositoryMetadata.set(repo.full_name, repo);
  }
  for (const name of repoNames) {
    const language = repositoryMetadata.get(name)?.language;
    if (language) languages[language] = (languages[language] || 0) + 1;
  }
  const quarters = Array.from({length: 4}, () => new Map());
  for (const item of sample) {
    const title = item.repository.full_name;
    const date = item.commit.author.date;
    const projects = quarters[Math.floor((Number(date.slice(5, 7)) - 1) / 3)];
    if (!projects.has(title)) projects.set(title, {name: title, count: 0, commits: []});
    const project = projects.get(title);
    project.count++;
    project.commits.push({date, title: item.commit.message.split('\n', 1)[0].slice(0, 180), sha: item.sha});
  }
  const tracks = quarters.map(projects => {
    const ranked = [...projects.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return {
      total: ranked.reduce((sum, project) => sum + project.count, 0),
      projects: ranked.map(project => ({
        ...project, commits: project.commits.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
      })),
    };
  });
  return {
    tracks, username: user.login, name: user.name || user.login, avatar: user.avatar_url, year,
    commits: unique.size, searchMatches: first.total_count, prs: pulls?.total_count ?? null, reviews: null,
    days, languages, sizes, scannedMatches: indexedMatches, repositoryCount: repoNames.size,
    added, searchUnavailable: !!searchError, sources: scans.map(scan => ({
      source: scan.source, state: scan.state, commitCount: new Set(scan.commits.map(item => item.sha)).size,
    })),
    limited: Boolean(limited || indexedMatches < first.total_count || scans.some(scan => scan.state !== 'complete')),
  };
}
