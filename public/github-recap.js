function search(github, kind, query, page = 1, size = 100, token) {
  return github('/search/' + kind + '?' + new URLSearchParams({q: query, per_page: size, page, ...(kind === 'commits' ? {sort: 'author-date', order: 'asc'} : {})}), token);
}

const searchPageSize = 100;
const searchResultLimit = 1000;
// With a token every repo GitHub counts is read in full, up to these limits.
const gapLimit = 100;
const pagesWithToken = 50;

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

const contributionQuery = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){
totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions totalIssueContributions restrictedContributionsCount
contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}
commitContributionsByRepository(maxRepositories:100){repository{nameWithOwner visibility} contributions{totalCount}}}}}`;

// GitHub's own figures, as on the profile graph. Needs a token; returns null when unavailable.
export async function contributions(github, login, year, token) {
  if (!token) return null;
  try {
    const result = await github('/graphql', token, {method: 'POST', body: JSON.stringify({
      query: contributionQuery, variables: {login, from: year + '-01-01T00:00:00Z', to: year + '-12-31T23:59:59Z'},
    })});
    const data = result?.data?.user?.contributionsCollection;
    if (!data?.contributionCalendar) return null;
    return {
      commits: data.totalCommitContributions,
      total: data.contributionCalendar.totalContributions,
      prs: data.totalPullRequestContributions,
      reviews: data.totalPullRequestReviewContributions,
      issues: data.totalIssueContributions,
      restricted: data.restrictedContributionsCount,
      days: Object.fromEntries(data.contributionCalendar.weeks.flatMap(week => week.contributionDays)
        .filter(day => day.contributionCount && day.date.startsWith(year + '-'))
        .map(day => [day.date, day.contributionCount])),
      repositories: data.commitContributionsByRepository
        .filter(entry => entry.repository.visibility === 'PUBLIC')
        .map(entry => ({name: entry.repository.nameWithOwner, count: entry.contributions.totalCount}))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    };
  } catch {
    return null;
  }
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

async function scanSource(github, source, login, year, token, maxPagesWithToken = pagesWithToken) {
  const status = {source: source.name + (source.ref ? '@' + source.ref : ''), state: 'complete', commits: []};
  try {
    const repo = await github('/repos/' + source.name, token);
    if (repo.private !== Boolean(source.private) || (!source.private && repo.visibility && repo.visibility !== 'public')) return {...status, state: 'unavailable'};
    const maxPages = token ? maxPagesWithToken : 5;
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

function isPublicRepository(repo) {
  return repo.private !== true && (!repo.visibility || repo.visibility === 'public');
}

export async function publicPullRequestCount(github, login, year, token, options = {}) {
  const query = 'author:' + login + ' is:public is:pr created:' + year + '-01-01..' + year + '-12-31';
  const read = async (api, auth) => {
    try {
      const result = await search(api, 'issues', query, 1, 1, auth);
      return !result.incomplete_results && Number.isSafeInteger(result.total_count) && result.total_count >= 0
        ? result.total_count : null;
    } catch {
      return null;
    }
  };
  const count = await read(github, token);
  if (count !== null || !options.publicPullsFallback || options.signal?.aborted) return count;
  return read(path => options.publicPullsFallback(path, options.signal));
}

export async function recap(github, username, year, token, sources = [], options = {}) {
  const user = await github('/users/' + username, token);
  const range = year + '-01-01..' + year + '-12-31';
  const query = 'author:' + user.login + ' author-date:' + range + ' is:public';
  let searchError;
  const [first, prs, repos] = await Promise.all([
    search(github, 'commits', query, 1, 100, token).catch(error => {
      searchError = error;
      return {items: [], total_count: 0, incomplete_results: true};
    }),
    publicPullRequestCount(github, user.login, year, token, options),
    github('/users/' + user.login + '/repos?sort=pushed&per_page=100', token).catch(() => []),
  ]);
  const {commits: matches, limited} = await collectCommits(github, user.login, year, first, token, options);
  const commits = matches.filter(item => isPublicRepository(item.repository));
  options.signal?.throwIfAborted();
  // GitHub's figures guide which repos to read. A private mix also lists private sources,
  // so it reads the same repos but shows no public comparison.
  const privateMix = sources.some(source => source.private);
  const figures = await contributions(github, user.login, year, token);
  const counted = privateMix || options.exposeProfileCounts === false ? null : figures;
  const previous = counted && year > 2008 ? await contributions(github, user.login, year - 1, token) : null;
  // Where GitHub counts more commits in a repo than search returned, read that repo's history directly.
  const found = new Map();
  for (const item of new Map(commits.filter(item => item.commit.author.date?.startsWith(year + '-'))
    .map(item => [item.repository.full_name.toLowerCase() + ':' + item.sha, item])).values()) {
    const name = item.repository.full_name.toLowerCase();
    found.set(name, (found.get(name) || 0) + 1);
  }
  const named = new Set(sources.filter(source => !source.ref).map(source => source.name.toLowerCase()));
  const gaps = (figures?.repositories || [])
    .filter(repo => !named.has(repo.name.toLowerCase()) && repo.count > (found.get(repo.name.toLowerCase()) || 0))
    .sort((a, b) => b.count - (found.get(b.name.toLowerCase()) || 0) - (a.count - (found.get(a.name.toLowerCase()) || 0)))
    .slice(0, options.gapLimit ?? gapLimit);
  const targets = [...sources, ...gaps.map(repo => ({name: repo.name}))];
  const scans = [];
  const parallel = options.parallel ?? (token ? 4 : 2);
  for (let index = 0; index < targets.length; index += parallel) {
    options.signal?.throwIfAborted();
    const batch = targets.slice(index, index + parallel);
    scans.push(...await Promise.all(batch.map(source => scanSource(github, source, user.login, year, token, options.maxPages))));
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
    if (!date?.startsWith(year + '-') || (!privateMix && item.repository.private === true)) continue;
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
    commits: unique.size, searchMatches: first.total_count, prs, reviews: counted?.reviews ?? null,
    counted: counted && {commits: counted.commits, total: counted.total, issues: counted.issues, previousTotal: previous?.total ?? null},
    days, languages, sizes, scannedMatches: indexedMatches, repositoryCount: repoNames.size,
    added, searchUnavailable: !!searchError, sources: scans.map(scan => ({
      source: scan.source, state: scan.state, commitCount: new Set(scan.commits.map(item => item.sha)).size,
    })),
    // With GitHub's own count, coverage is measured against it; otherwise against search.
    limited: counted ? unique.size < counted.commits || scans.some(scan => scan.state !== 'complete')
      : Boolean(limited || indexedMatches < first.total_count || scans.some(scan => scan.state !== 'complete')),
  };
}
