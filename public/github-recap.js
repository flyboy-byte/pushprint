function search(github, kind, query, page = 1, size = 100, token) {
  return github('/search/' + kind + '?' + new URLSearchParams({q: query, per_page: size, page, ...(kind === 'commits' ? {sort: 'author-date', order: 'asc'} : {})}), token);
}

const searchPageSize = 100;
const searchResultLimit = 1000;

async function collectCommits(github, login, year, first, token) {
  const commits = [...first.items];
  let limited = first.incomplete_results;
  let requestsLeft = 23;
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
  }

  // Fetch one additional page per window per round so late quarters get coverage too.
  for (let page = 2; page <= searchResultLimit / searchPageSize; page++) {
    const pending = windows.filter(range => range.result.total_count > (page - 1) * searchPageSize);
    if (!pending.length) break;
    if (pending.length > requestsLeft) limited = true;
    const scheduled = pending.slice(0, requestsLeft);
    requestsLeft -= scheduled.length;
    for (let index = 0; index < scheduled.length; index += 3) {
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

export async function recap(github, username, year, token) {
  const user = await github('/users/' + username, token);
  const range = year + '-01-01..' + year + '-12-31';
  const query = 'author:' + user.login + ' author-date:' + range + ' is:public';
  const [first, pulls, repos] = await Promise.all([
    search(github, 'commits', query, 1, 100, token),
    search(github, 'issues', 'author:' + user.login + ' is:pr is:public created:' + range, 1, 1, token).catch(() => null),
    github('/users/' + user.login + '/repos?sort=pushed&per_page=100', token).catch(() => []),
  ]);
  const {commits, limited} = await collectCommits(github, user.login, year, first, token);
  const days = {};
  const matches = new Set();
  const unique = new Map();
  const repoPreference = repo => Number(!repo.fork) * 2 + Number(repo.full_name.toLowerCase().startsWith(user.login.toLowerCase() + '/'));
  for (const item of commits) {
    const date = item.commit.author.date?.slice(0, 10);
    if (!date?.startsWith(year + '-')) continue;
    matches.add(item.repository.full_name + ':' + item.sha);
    const previous = unique.get(item.sha);
    if (!previous || repoPreference(item.repository) > repoPreference(previous.repository)) unique.set(item.sha, item);
  }
  const sample = [...unique.values()];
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
  for (const repo of repos) {
    if (!repo.fork && repoNames.has(repo.full_name) && repo.language) {
      languages[repo.language] = (languages[repo.language] || 0) + 1;
    }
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
        ...project, commits: project.commits.sort((a, b) => b.date.localeCompare(a.date)),
      })),
    };
  });
  return {
    tracks, username: user.login, name: user.name || user.login, avatar: user.avatar_url, year,
    commits: unique.size, searchMatches: first.total_count, prs: pulls?.total_count ?? null, reviews: null,
    days, languages, sizes, scannedMatches: matches.size, repositoryCount: repoNames.size,
    limited: Boolean(limited || matches.size < first.total_count),
  };
}
