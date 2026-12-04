// Builds public/sample.json: a real public mix shown as the sample, so it loads at once and in full.
// Usage: GITHUB_TOKEN=... node scripts/sample.js [login] [year]
import { writeFile } from 'node:fs/promises';
import { opening } from '../public/bsides.js';
import { recap } from '../public/github-recap.js';

const login = process.argv[2] || 'torvalds';
const year = Number(process.argv[3]) || (new Date().getUTCMonth() < 3 ? new Date().getUTCFullYear() - 1 : new Date().getUTCFullYear());
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('Set GITHUB_TOKEN to a read-only token.');
const api = async (path, auth, init) => {
  const response = await fetch('https://api.github.com' + path, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: {Accept: 'application/vnd.github+json', 'User-Agent': 'Pushprint sample build', Authorization: 'Bearer ' + auth},
  });
  if (!response.ok) throw Object.assign(new Error('GitHub ' + response.status), {status: response.status});
  return response.json();
};
const mix = await recap(api, login, year, token, [], {deep: true, maxPages: 100, exposeProfileCounts: false});
// Found before the tracklist is trimmed, so the sample's opening track is the real one.
// Own repositories only: anyone can push a commit carrying a famous address to a repo of theirs.
mix.opener = opening(mix.tracks.map(track => ({projects: track.projects.filter(project => project.name.startsWith(mix.username + '/'))})));
// The tracklist keeps every project but at most 40 dated commits each, so the file stays small.
for (const track of mix.tracks) {
  for (const project of track.projects) project.commits = project.commits.slice(0, 40);
}
const body = JSON.stringify({...mix, snapshot: new Date().toISOString().slice(0, 10)});
await writeFile(new URL('../public/sample.json', import.meta.url), body + '\n');
console.log(login, year, mix.commits, 'commits,', Math.round(body.length / 1024), 'KB');
