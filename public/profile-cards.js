// Profile README cards. The server, the Pages build and the in-app preview all draw them from here,
// and from the same figures as the mix. Only ever pass a public mix in.

import { pressingId, pressings } from './pressings.js';

export const cardStyles = [['record', 'Record'], ['year', 'Year pressed'], ['week', 'Signature day'], ['tracks', 'Heavy rotation']];

const themes = {
  dark: {bg: '#19171d', text: '#ffffff', muted: '#c8bfd9', accent: '#ddf681', line: '#4b425b', empty: '#2d2935', ramp: ['#5b4a8f', '#9277d6', '#c8b7fa', '#ddf681'], bar: '#c8b7fa', top: '#ddf681'},
  light: {bg: '#f8f7f2', text: '#19171d', muted: '#514662', accent: '#57408a', line: '#d0c4e2', empty: '#e9e5ee', ramp: ['#d6caf9', '#a98fee', '#7558c4', '#19171d'], bar: '#a98fee', top: '#19171d'},
};
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY = 86400000;
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const format = value => value.toLocaleString('en-US');
const clip = (value, length) => value.length > length ? value.slice(0, length - 1) + '…' : value;

// Everything a card needs, small enough to keep in memory for many accounts.
export function summarize(mix) {
  const entries = Object.entries(mix.days).sort(([a], [b]) => a.localeCompare(b));
  const months = Array(12).fill(0);
  const week = Array(7).fill(0);
  let streak = 0;
  let run = 0;
  let previous = 0;
  for (const [date, amount] of entries) {
    const time = Date.parse(date);
    months[new Date(time).getUTCMonth()] += amount;
    week[(new Date(time).getUTCDay() + 6) % 7] += amount;
    run = time - previous === DAY ? run + 1 : 1;
    streak = Math.max(streak, run);
    previous = time;
  }
  const repos = new Map();
  for (const track of mix.tracks) {
    for (const project of track.projects) repos.set(project.name, (repos.get(project.name) || 0) + project.count);
  }
  return {
    commits: mix.commits, limited: Boolean(mix.limited), prs: mix.prs ?? null, days: Object.fromEntries(entries),
    activeDays: entries.length, streak, months, week, repositories: repos.size,
    top: [...repos].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5),
  };
}

const text = (x, y, value, {size = 9, fill, face = 'label', extra = ''}) =>
  `<text x="${x}" y="${y}" class="${face}" font-size="${size}" fill="${fill}" ${extra}>${escape(value)}</text>`;

function figures(list, y, c, width = 150) {
  return list.map(([value, name], index) => text(23 + index * width, y, value, {size: 25, fill: c.text, face: 'title'})
    + text(23 + index * width, y + 17, name, {fill: c.muted})).join('');
}

const art = {
  record(s, c, {cover, filter}) {
    const max = Math.max(...s.months, 1);
    const sleeve = cover ? `<image x="355" y="19" width="120" height="120" clip-path="url(#sleeve)" style="filter:${filter}" href="data:image/webp;base64,${cover}"/>`
      : `<circle cx="415" cy="79" r="44" fill="#19171d"/><circle cx="415" cy="79" r="17" fill="#ddf681"/><circle cx="415" cy="79" r="3" fill="#19171d"/>`;
    const bars = s.months.map((amount, index) => {
      const tall = amount ? Math.max(4, amount / max * 44) : 2;
      const x = 23 + index * 37.7;
      return `<rect x="${x.toFixed(1)}" y="${(236 - tall).toFixed(1)}" width="32" height="${tall.toFixed(1)}" rx="3" fill="${amount === max ? c.top : c.bar}"/>`
        + text((x + 16).toFixed(1), 251, 'JFMAMJJASOND'[index], {fill: c.muted, extra: 'text-anchor="middle"'});
    }).join('');
    const stats = [[format(s.commits), s.limited ? 'COMMITS FOUND' : 'COMMITS'], [format(s.activeDays), 'ACTIVE DAYS'],
      ...(s.prs == null ? [] : [[format(s.prs), 'PULL REQUESTS']])];
    return `<rect x="355" y="19" width="120" height="120" rx="9" fill="#c6b6fb"/>${sleeve}`
      + text(23, 82, 'On record.', {size: 45, fill: c.text, face: 'title', extra: 'letter-spacing="-2.5"'})
      + figures(stats, 134, c, 108) + `<path d="M23 168H472" stroke="${c.line}"/>` + bars;
  },
  year(s, c, {year}) {
    const start = Date.UTC(year, 0, 1);
    const offset = (new Date(start).getUTCDay() + 6) % 7;
    const length = (Date.UTC(year + 1, 0, 1) - start) / DAY;
    // Shade by rank, so one enormous day does not wash out the rest.
    const sorted = Object.values(s.days).sort((a, b) => a - b);
    const cuts = [.25, .5, .75].map(share => sorted[Math.floor(sorted.length * share)] ?? 0);
    let cells = '';
    for (let index = 0; index < length; index++) {
      const date = new Date(start + index * DAY).toISOString().slice(0, 10);
      const amount = s.days[date];
      const slot = index + offset;
      cells += `<rect x="${(23 + Math.floor(slot / 7) * 8.45).toFixed(2)}" y="${(92 + slot % 7 * 11.5).toFixed(1)}" width="6.8" height="9.5" rx="1.6" fill="${amount ? c.ramp[cuts.filter(cut => amount > cut).length] : c.empty}"/>`;
    }
    return text(23, 72, format(s.activeDays) + (s.activeDays === 1 ? ' day' : ' days') + ' on the record.', {size: 27, fill: c.text, face: 'title', extra: 'letter-spacing="-1"'})
      + cells + `<path d="M23 188H472" stroke="${c.line}"/>`
      + figures([[format(s.commits), s.limited ? 'COMMITS FOUND' : 'COMMITS'], [format(s.streak), 'LONGEST STREAK'], [format(Math.max(0, ...Object.values(s.days))), 'BIGGEST DAY']], 224, c);
  },
  week(s, c) {
    const max = Math.max(...s.week, 1);
    const best = s.week.indexOf(Math.max(...s.week));
    const bars = s.week.map((amount, index) => {
      const tall = amount ? Math.max(5, amount / max * 112) : 2;
      const x = 23 + index * 65;
      return `<rect x="${x}" y="${(224 - tall).toFixed(1)}" width="56" height="${tall.toFixed(1)}" rx="5" fill="${index === best ? c.top : c.bar}"/>`
        + text(x + 28, (216 - tall).toFixed(1), format(amount), {fill: c.muted, extra: 'text-anchor="middle"'})
        + text(x + 28, 243, weekdays[index].slice(0, 3).toUpperCase(), {fill: index === best ? c.accent : c.muted, extra: 'text-anchor="middle"'});
    }).join('');
    return text(23, 74, s.activeDays ? weekdays[best] + 's.' : 'A quiet year.', {size: 29, fill: c.text, face: 'title', extra: 'letter-spacing="-1"'}) + bars;
  },
  tracks(s, c) {
    const max = s.top[0]?.[1] || 1;
    return text(23, 70, 'Heavy rotation.', {size: 29, fill: c.text, face: 'title', extra: 'letter-spacing="-1"'})
      + text(472, 70, format(s.repositories) + (s.repositories === 1 ? ' REPO' : ' REPOS'), {fill: c.muted, extra: 'text-anchor="end"'})
      + s.top.map(([name, count], index) => {
        const y = 100 + index * 33;
        return text(23, y, String(index + 1).padStart(2, '0'), {size: 11, fill: c.accent})
          + text(51, y, clip(name, 46), {size: 12, fill: c.text})
          + text(472, y, format(count), {size: 15, fill: c.text, face: 'title', extra: 'text-anchor="end"'})
          + `<rect x="51" y="${y + 9}" width="421" height="3" rx="1.5" fill="${c.empty}"/><rect x="51" y="${y + 9}" width="${(421 * count / max).toFixed(1)}" height="3" rx="1.5" fill="${index ? c.bar : c.top}"/>`;
      }).join('');
  },
};

// summary is null while a mix is still being built, or when it could not be.
export function profileCard({login, year, summary, building = false}, {style = 'record', theme = 'dark', pressing = 'original', fonts, cover} = {}) {
  const look = pressings[pressingId(pressing)];
  const base = theme === 'light' ? themes.light : themes.dark;
  const {ink, paper, lav, lime, orange} = look.inks;
  // The original keeps its tuned colours; other pressings dress both themes from their own inks.
  const c = look === pressings.original ? base : theme === 'light'
    ? {...base, bg: paper, text: ink, muted: ink, accent: ink, line: lav, empty: lav + '55', ramp: [lav, orange, '#8a6f9e', ink], bar: orange, top: ink}
    : {...base, bg: ink, text: paper, muted: paper, accent: lime, line: lav + '66', empty: paper + '1f', ramp: [orange + '88', orange, lav, lime], bar: lav, top: lime};
  const draw = Object.hasOwn(art, style) ? art[style] : art.record;
  const face = fonts ? `@font-face{font-family:S;src:url(data:font/woff2;base64,${fonts.space}) format('woff2')}@font-face{font-family:M;src:url(data:font/woff2;base64,${fonts.mono}) format('woff2')}` : '';
  const label = `@${login}'s ${year} on record` + (summary ? ` · ${format(summary.commits)} public commits on ${format(summary.activeDays)} days` : '');
  const body = summary ? draw(summary, c, {year, cover, filter: look.art})
    : text(23, 130, building ? 'Pressing this record…' : 'On record.', {size: 33, fill: c.text, face: 'title', extra: 'letter-spacing="-1.5"'})
      + text(24, 165, building ? 'THE FIGURES ARRIVE IN A MINUTE OR SO' : 'PRESS PLAY TO EXPLORE THE PUBLIC MIX', {size: 10, fill: c.muted});
  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="264" viewBox="0 0 495 264" role="img" aria-label="${escape(label)}">
  <title>${escape(label)}</title>
  <style>${face}.title{font-family:${look === pressings.original ? 'S,system-ui,sans-serif' : look.head.replaceAll('Plex', 'M').replaceAll('Space', 'S')};font-weight:700}.label{font-family:M,ui-monospace,monospace;letter-spacing:.4px}</style>
  <defs><clipPath id="sleeve"><rect x="355" y="19" width="120" height="120" rx="9"/></clipPath></defs>
  <rect x=".5" y=".5" width="494" height="263" rx="14" fill="${c.bg}" stroke="${c.line}"/>
  ${text(23, 35, 'PUSHPRINT / ' + year + ' / @' + clip(login, 24), {size: 10, fill: c.accent})}
  ${body}
</svg>
`;
}
