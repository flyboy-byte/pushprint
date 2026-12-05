// The mix's picture slides: one moment from the year each. moments() decides what to say; drawCard() presses it.
// The same canvas is the slide and the saved picture, so the two cannot drift apart.

import { pressingId, pressings } from './pressings.js';
import { say, types } from './words.js';

const DAY = 86400000;
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const marks = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];
// The palette of the picture being drawn; drawCard() sets it from the pressing.
const inks = {...pressings.original.inks};
let look = pressings.original;

const day = time => new Date(time).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const count = (value, word) => value.toLocaleString('en-US') + ' ' + word + (value === 1 ? '' : 's');

export function opening(tracks) {
  let first;
  for (const track of tracks) {
    for (const project of track.projects) {
      for (const commit of project.commits) {
        // A merge says little about what someone set out to do.
        if (/^Merge /.test(commit.title)) continue;
        if (!first || Date.parse(commit.date) < Date.parse(first.date)) first = {...commit, repo: project.name};
      }
    }
  }
  return first;
}

export function moments({days, tracks, opener, prs, username = ''}) {
  const entries = Object.entries(days).map(([date, amount]) => [Date.parse(date), amount]).sort((a, b) => a[0] - b[0]);
  if (!entries.length) return [];
  const cards = [];

  const first = opener || opening(tracks);
  if (first) {
    cards.push({id: 'opener', label: 'Opening track', color: 'orange', headline: first.title,
      line: say('opener', 0, username),
      rows: [['Pressed', day(Date.parse(first.date))], ['Repository', first.repo]]});
  }

  const weeks = new Map();
  for (const [time, amount] of entries) {
    const weekday = (new Date(time).getUTCDay() + 6) % 7;
    const monday = time - weekday * DAY;
    if (!weeks.has(monday)) weeks.set(monday, Array(7).fill(0));
    weeks.get(monday)[weekday] += amount;
  }
  const total = values => values.reduce((sum, value) => sum + value, 0);
  const [monday, week] = [...weeks].sort((a, b) => total(b[1]) - total(a[1]) || a[0] - b[0])[0];
  const months = Array(12).fill(0);
  for (const [time, amount] of entries) months[new Date(time).getUTCMonth()] += amount;
  const loudest = months.indexOf(Math.max(...months));
  const biggest = entries.reduce((top, entry) => entry[1] > top[1] ? entry : top);
  const monthName = new Date(Date.UTC(2025, loudest, 1)).toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'});
  cards.push({id: 'volume', label: 'Peak volume', color: 'lime', headline: monthName + ' was loud.',
    line: count(months[loudest], 'commit') + '. ' + say('volume', months[loudest], username), bars: months, names: [...'JFMAMJJASOND'],
    rows: [['That month', Math.round(months[loudest] / total(months) * 100) + '% of the year'], ['Active days', entries.length.toLocaleString('en-US')]]});

  cards.push({id: 'week', label: 'Peak week', color: 'cream', headline: 'Week of ' + day(monday),
    line: count(total(week), 'commit') + (monday + 7 * DAY > Date.now() ? ' so far. This week is still playing.' : '. ' + say('week', total(week), username)),
    bars: week, names: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    rows: [['Days with commits', String(week.filter(Boolean).length)], ['Daily average', String(Math.round(total(week) / week.filter(Boolean).length))]]});

  cards.push({id: 'day', label: 'Peak day', color: 'orange', headline: day(biggest[0]) + '.',
    line: say('day', biggest[1], username), single: biggest[1],
    rows: [['Day of the week', weekdays[new Date(biggest[0]).getUTCDay()]], ['Typical active day', count(Math.round(total(months) / entries.length), 'commit')]]});

  let run = 0;
  let best = [0, 0];
  for (let index = 0; index < entries.length; index++) {
    run = index && entries[index][0] - entries[index - 1][0] === DAY ? run + 1 : 1;
    if (run > best[0]) best = [run, entries[index][0]];
  }
  if (best[0] >= 3) {
    cards.push({id: 'streak', label: 'On repeat', color: 'lime', headline: count(best[0], 'day') + ' straight.',
      line: say('streak', best[0], username), streak: best[0],
      rows: [['From', day(best[1] - (best[0] - 1) * DAY)], ['To', day(best[1])]]});
  }

  const active = Array(7).fill(0);
  const on = Array(7).fill(0);
  let weekend = 0;
  for (const [time, amount] of entries) {
    const weekday = new Date(time).getUTCDay();
    active[weekday]++;
    on[weekday] += amount;
    if (weekday === 0 || weekday === 6) weekend += amount;
  }
  const favorite = active.indexOf(Math.max(...active));
  cards.push({id: 'weekday', label: 'Signature day', color: 'lav', headline: weekdays[favorite] + 's.',
    line: count(active[favorite], weekdays[favorite]) + '. ' + say('weekday', 0, username),
    dial: [...active.slice(1), active[0]], names: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
    rows: [['Share of your active days', Math.round(active[favorite] / entries.length * 100) + '%'], ['Commits on ' + weekdays[favorite] + 's', on[favorite].toLocaleString('en-US')]]});

  if (weekend) {
    cards.push({id: 'weekend', label: 'Weekend sessions', color: 'paper', headline: count(weekend, 'commit') + '.',
      line: say('weekend', Math.round(weekend / total(months) * 100), username), pair: [['SAT', on[6]], ['SUN', on[0]]],
      rows: [['Active weekend days', String(active[0] + active[6])], ['Share of the year', Math.round(weekend / total(months) * 100) + '%']]});
  }

  // The longest silence that ended: at least a week with nothing, then a commit.
  let gap = 0;
  let back;
  for (let index = 1; index < entries.length; index++) {
    const quiet = Math.round((entries[index][0] - entries[index - 1][0]) / DAY) - 1;
    if (quiet > gap) [gap, back] = [quiet, entries[index][0]];
  }
  if (gap >= 7) {
    cards.push({id: 'comeback', label: 'The comeback', color: 'paper', headline: 'Back on ' + day(back) + '.',
      line: count(gap, 'quiet day') + '. ' + say('comeback', gap, username), big: String(gap), skip: gap,
      rows: [['Needle lifted', day(back - (gap + 1) * DAY)], ['Needle dropped', day(back)]]});
  }

  const repos = new Map();
  for (const track of tracks) {
    for (const project of track.projects) repos.set(project.name, (repos.get(project.name) || 0) + project.count);
  }
  const ranked = [...repos].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (ranked.length) {
    const all = ranked.reduce((sum, entry) => sum + entry[1], 0);
    const name = ranked[0][0].split('/').at(-1);
    cards.push({id: 'rotation', label: 'Heavy rotation', color: 'cream', headline: name,
      line: count(ranked[0][1], 'commit') + '. ' + say('rotation', Math.round(ranked[0][1] / all * 100), username), top: ranked.slice(0, 5),
      rows: [['Repositories', ranked.length.toLocaleString('en-US')], ['Share of the year', Math.round(ranked[0][1] / all * 100) + '%']]});
  }

  if (prs > 0) {
    cards.push({id: 'opened', label: 'What you opened', color: 'lav', headline: count(prs, 'pull request') + '.',
      line: say('opened', prs, username), sleeves: prs,
      rows: [['About one every', prs < entries.length ? count(Math.round(entries.length / prs), 'active day') : 'active day, or more'],
        ['A month, on average', (prs / 12).toFixed(prs < 12 ? 1 : 0)]]});
  }

  let running = 0;
  let milestone;
  for (const [time, amount] of entries) {
    running += amount;
    for (const mark of marks) if (running >= mark && running - amount < mark) milestone = [mark, time];
  }
  if (milestone) {
    cards.push({id: 'milestone', label: 'Gold record', color: 'ink', headline: count(milestone[0], 'commit') + '.',
      line: say('milestone', milestone[0], username), disc: milestone[0].toLocaleString('en-US'),
      rows: [['Certified', day(milestone[1])], ['Commits on record', running.toLocaleString('en-US')]]});
  }

  cards.push({id: 'grooves', label: 'The year, pressed', color: 'paper', headline: count(entries.length, 'day') + '.',
    line: say('grooves', entries.length, username), grooves: entries,
    rows: [['First groove', day(entries[0][0])], ['Latest groove', day(entries.at(-1)[0])]]});
  const repoTotal = [...repos.values()].reduce((sum, value) => sum + value, 0);
  const facts = {
    activeDays: entries.length, streak: best[0], gap, repos: repos.size,
    topShare: repoTotal ? Math.round(ranked[0][1] / repoTotal * 100) : 0,
    weekendShare: Math.round(weekend / total(months) * 100),
    monthShare: Math.round(months[loudest] / total(months) * 100),
  };
  const [type, other] = types.filter(candidate => candidate.test(facts));
  cards.push({id: 'type', label: 'Listener type', color: 'orange', headline: type.name + '.', line: type.line, badge: type.name,
    rows: [type.proof(facts).map(String), ['Your other side', other?.name ?? 'Pure ' + type.name]]});
  return cards;
}

function wrap(context, text, width, lines) {
  const words = text.split(/\s+/);
  const out = [''];
  for (let word of words) {
    const joined = out.at(-1) ? out.at(-1) + ' ' + word : word;
    if (context.measureText(joined).width <= width) {
      out[out.length - 1] = joined;
      continue;
    }
    if (out.at(-1)) out.push('');
    // A single token wider than the card, such as a URL, breaks mid-word.
    while (context.measureText(word).width > width) {
      let cut = word.length - 1;
      while (cut > 1 && context.measureText(word.slice(0, cut)).width > width) cut--;
      out[out.length - 1] = word.slice(0, cut);
      out.push('');
      word = word.slice(cut);
    }
    out[out.length - 1] = word;
  }
  if (out.length > lines) {
    out.length = lines;
    let last = out[lines - 1];
    while (last && context.measureText(last + '…').width > width) last = last.slice(0, -1);
    out[lines - 1] = last + '…';
  }
  return out;
}

const TURN = Math.PI * 2;

function disc(context, x, y, radius, color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, TURN);
  context.fill();
}

// A record with grooves and two bands of light across it.
function vinyl(context, x, y, radius, label, {shadow = true, base = '#121115', groove = '#37323f', labelSize = .36} = {}) {
  if (shadow) disc(context, x + radius * .05, y + radius * .07, radius, '#19171d33');
  disc(context, x, y, radius, base);
  context.strokeStyle = groove;
  context.lineWidth = Math.max(1.5, radius * .005);
  for (let r = radius * .96; r > radius * (labelSize + .06); r -= radius * .022) {
    context.beginPath();
    context.arc(x, y, r, 0, TURN);
    context.stroke();
  }
  if (context.createConicGradient) {
    const light = context.createConicGradient(-.9, x, y);
    for (const [stop, alpha] of [[0, 0], [.07, .24], [.15, 0], [.5, 0], [.57, .18], [.65, 0], [1, 0]]) {
      light.addColorStop(stop, 'rgba(255,255,255,' + alpha + ')');
    }
    disc(context, x, y, radius, light);
  }
  if (label) {
    disc(context, x, y, radius * labelSize, label);
    disc(context, x, y, Math.max(5, radius * .022), '#121115');
  }
}

function box(context, x, y, width, height, round, fill, stroke = 4) {
  context.beginPath();
  context.roundRect(x, y, width, height, round);
  context.fillStyle = fill;
  context.fill();
  if (stroke) {
    context.strokeStyle = inks.ink;
    context.lineWidth = stroke;
    context.stroke();
  }
}

// Paper tooth, the same every time so a saved picture matches the slide.
function grain(context, width, height, light) {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  context.fillStyle = light ? '#ffffff10' : '#19171d12';
  for (let index = 0; index < width * height / 260; index++) context.fillRect(random() * width, random() * height, 2, 2);
}

const title = size => '700 ' + size + 'px Space, sans-serif';
const headline = size => look.weight + ' ' + size + 'px ' + look.head;
const mono = size => '500 ' + size + 'px Plex, monospace';

function pen(context) {
  return (value, x, y, font, color = inks.ink, align = 'left', width) => {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y, width);
  };
}

// Each pressing's own paper, drawn behind everything else.
const paper = {
  original() {},
  // A sunset sweep rising out of the bottom corner.
  seventies(context, width, height) {
    context.lineWidth = 12;
    [inks.orange, inks.lime, inks.paper, inks.lav].forEach((color, index) => {
      context.strokeStyle = color + 'aa';
      context.beginPath();
      context.arc(width, 0, 24 + index * 14, TURN / 4, TURN / 2);
      context.stroke();
    });
  },
  // Ruled tape-label lines and the three stripes off a blank cassette.
  cassette(context, width, height) {
    context.fillStyle = inks.ink + '12';
    for (let y = 0; y < height; y += 14) context.fillRect(0, y, width, 3);
    [inks.orange, inks.lime, inks.lav].forEach((color, index) => {
      context.fillStyle = color;
      context.fillRect(0, 10 + index * 14, width, 10);
    });
  },
  // Toner dots and two strips of tape.
  zine(context, width, height) {
    context.fillStyle = '#11111122';
    for (let y = 0; y < height; y += 18) {
      for (let x = (y / 18) % 2 * 9; x < width; x += 18) disc(context, x, y, 3.4 * Math.abs(x / width - y / height), '#11111133');
    }
    for (const [x, y, turn] of [[40, 30, -.7], [width - 40, height - 24, -.6]]) {
      context.save();
      context.translate(x, y);
      context.rotate(turn);
      context.fillStyle = '#fffbe0b0';
      context.fillRect(-110, -28, 220, 56);
      context.restore();
    }
  },
};

const art = {
  // A shop sticker announcing what kind of listener you are.
  badge(context, write, card, x, y, radius) {
    context.fillStyle = inks.ink;
    context.beginPath();
    for (let index = 0; index < 48; index++) {
      const reach = radius * (index % 2 ? .86 : .98);
      const angle = index / 48 * TURN;
      context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    }
    context.fill();
    vinyl(context, x, y, radius * .76, inks.lime, {shadow: false, labelSize: .72});
    context.save();
    context.translate(x, y);
    context.rotate(-.09);
    const words = card.badge.toUpperCase().split(' ');
    words.forEach((word, index) => write(word, 0, (index - (words.length - 1) / 2) * radius * .17 + radius * .05, headline(radius * .15), inks.ink, 'center', radius * .94));
    write('★ CERTIFIED ★', 0, -radius * .34, mono(radius * .055), inks.ink, 'center');
    write('LISTENER TYPE', 0, radius * .39, mono(radius * .055), inks.ink, 'center');
    context.restore();
  },
  // A 45 with the commit title printed on its label, half out of its sleeve.
  opener(context, write, card, x, y, radius) {
    context.save();
    context.translate(x, y);
    context.rotate(-.07);
    box(context, -radius * 1.12, -radius * .98, radius * 1.5, radius * 1.96, 12, inks.lav, 5);
    write('A-SIDE', -radius * 1.04, -radius * .8, mono(radius * .09));
    write('45 RPM', -radius * 1.04, radius * .88, mono(radius * .09));
    vinyl(context, radius * .12, 0, radius * .96, inks.lime, {labelSize: .56});
    const cx = radius * .12;
    context.font = title(radius * .105);
    const lines = wrap(context, card.headline, radius * .7, 3);
    lines.forEach((line, index) => write(line, cx, -radius * .27 + index * radius * .12, title(radius * .105), inks.ink, 'center', radius * .72));
    disc(context, cx, 0, radius * .07, '#121115');
    write('TRACK ONE', cx, radius * .34, mono(radius * .07), inks.ink, 'center');
    write('PUSHPRINT', cx, radius * .45, mono(radius * .06), inks.ink, 'center');
    context.restore();
  },
  // A stack of level-meter blocks, one column per month.
  meter(context, write, card, x, y, radius) {
    const max = Math.max(...card.bars, 1);
    const height = radius * 2;
    box(context, 70, y - radius, 940, height, 28, inks.ink, 0);
    const blocks = 14;
    const step = (height - 120) / blocks;
    const pitch = 882 / card.bars.length;
    card.bars.forEach((value, index) => {
      const lit = value ? Math.max(1, Math.round(value / max * blocks)) : 0;
      const left = 99 + index * pitch;
      for (let block = 0; block < blocks; block++) {
        const color = block >= lit ? '#ffffff14' : block >= blocks - 3 ? inks.orange : value === max ? inks.lime : inks.lav;
        box(context, left, y + radius - 80 - (block + 1) * step, pitch - 14, step - 8, 6, color, 0);
      }
      write(card.names[index], left + (pitch - 14) / 2, y + radius - 30, mono(32), value === max ? inks.lime : '#a9a3b5', 'center');
    });
  },
  // One mark around the record for every day of the run.
  streak(context, write, card, x, y, radius) {
    vinyl(context, x, y, radius * .76, inks.lime, {labelSize: .5});
    const marks = Math.min(card.streak, 120);
    context.lineCap = 'round';
    context.strokeStyle = inks.ink;
    context.lineWidth = Math.max(5, Math.min(18, radius * 3.6 / marks));
    for (let index = 0; index < marks; index++) {
      const angle = index / marks * TURN - TURN / 4;
      context.beginPath();
      context.moveTo(x + Math.cos(angle) * radius * .83, y + Math.sin(angle) * radius * .83);
      context.lineTo(x + Math.cos(angle) * radius * .98, y + Math.sin(angle) * radius * .98);
      context.stroke();
    }
    write(String(card.streak), x, y + radius * .07, title(radius * .25), inks.ink, 'center', radius * .66);
    write('IN A ROW', x, y + radius * .22, mono(radius * .07), inks.ink, 'center');
  },
  // The top five repositories, as spines on a shelf.
  shelf(context, write, card, x, y, radius) {
    const colors = [inks.ink, inks.orange, inks.lav, inks.lime, inks.paper];
    const high = Math.min(120, radius * 2 / card.top.length);
    const top = y - high * card.top.length / 2;
    const max = card.top[0][1];
    card.top.forEach(([name, amount], index) => {
      const at = top + index * high;
      const wide = 520 + 420 * amount / max;
      box(context, 70, at + 6, wide, high - 14, 12, colors[index], 4);
      const ink = index ? inks.ink : inks.lime;
      write(name.split('/').at(-1), 100, at + high / 2 + 11, title(34), ink, 'left', wide - 190);
      write(amount.toLocaleString('en-US'), 70 + wide - 24, at + high / 2 + 10, mono(28), ink, 'right', 130);
    });
  },
  // One big single, with the day's count on its label.
  single(context, write, card, x, y, radius) {
    vinyl(context, x, y, radius * .96, inks.lime, {labelSize: .52});
    write(card.single.toLocaleString('en-US'), x, y - radius * .08, title(radius * .22), inks.ink, 'center', radius * .8);
    write(card.single === 1 ? 'COMMIT' : 'COMMITS', x, y + radius * .2, mono(radius * .07), inks.ink, 'center');
    write('ONE DAY ONLY', x, y + radius * .32, mono(radius * .055), inks.ink, 'center');
  },
  // Two records side by side, each as large as its share.
  pair(context, write, card, x, y, radius) {
    const max = Math.max(...card.pair.map(side => side[1]), 1);
    card.pair.forEach(([name, amount], index) => {
      const cx = x + (index ? 240 : -240);
      const size = Math.min(225, radius * .9) * (.62 + .38 * Math.sqrt(amount / max));
      vinyl(context, cx, y, size, index ? inks.orange : inks.lime, {labelSize: .56});
      write(amount.toLocaleString('en-US'), cx, y - size * .08, title(size * .22), inks.ink, 'center', size);
      write(name, cx, y + size * .34, mono(size * .12), inks.ink, 'center');
    });
  },
  // A crate of sleeves, one for every few pull requests.
  crate(context, write, card, x, y, radius) {
    const colors = [inks.orange, inks.lime, inks.cream, inks.paper, inks.ink];
    const shown = Math.min(7, card.sleeves);
    const size = Math.min(radius * 1.45, 520);
    for (let index = shown - 1; index >= 0; index--) {
      const shift = (index - (shown - 1) / 2) * 58;
      box(context, x - size / 2 + shift, y - size / 2 - shift * .22, size, size, 16, colors[index % colors.length], 5);
    }
    const front = -(shown - 1) / 2 * 58;
    const light = colors[0] === inks.ink ? inks.paper : inks.ink;
    vinyl(context, x + front, y - front * .22, size * .36, inks.lav, {shadow: false, labelSize: .62});
    write(card.sleeves.toLocaleString('en-US'), x + front, y - front * .22 - size * .02, title(size * .1), light, 'center', size * .4);
    write('OPENED', x + front, y - front * .22 + size * .13, mono(size * .036), light, 'center');
  },
  // Seven grooves of a clock face: each wedge reaches as far as that weekday did, the arm rests on the winner.
  dial(context, write, card, x, y, radius) {
    vinyl(context, x, y, radius * .8, null);
    const max = Math.max(...card.dial, 1);
    const best = card.dial.indexOf(max);
    // The dial turns so the winner sits at three o'clock, clear of the arm.
    const at = index => (index - best) / 7 * TURN;
    card.dial.forEach((value, index) => {
      const from = at(index) - TURN / 14;
      const reach = radius * (.28 + .5 * (value / max) ** 2);
      context.beginPath();
      context.moveTo(x, y);
      context.arc(x, y, reach, from + .035, from + TURN / 7 - .035);
      context.closePath();
      context.fillStyle = index === best ? inks.lime : inks.lav + 'aa';
      context.fill();
    });
    disc(context, x, y, radius * .2, inks.paper);
    disc(context, x, y, radius * .035, inks.ink);
    const px = x + radius * 1.12;
    const py = y - radius * .86;
    const tx = x + radius * .62;
    const ty = y;
    context.lineCap = 'round';
    for (const [width, color] of [[24, inks.ink], [12, inks.paper]]) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(px, py);
      context.quadraticCurveTo(x + radius * .95, y - radius * .36, tx, ty);
      context.stroke();
    }
    disc(context, px, py, 34, inks.ink);
    disc(context, px, py, 14, inks.orange);
    disc(context, tx, ty, 20, inks.orange);
    card.names.forEach((name, index) => {
      const angle = at(index);
      const lx = x + Math.cos(angle) * radius * .93;
      const ly = y + Math.sin(angle) * radius * .93;
      // Every label gets a plate, so one under the arm stays readable.
      box(context, lx - radius * .13, ly - radius * .065, radius * .26, radius * .13, 40, index === best ? inks.ink : inks[card.color], 0);
      write(name, lx, ly + radius * .028, mono(radius * .075), index === best ? inks.lime : inks.ink, 'center');
    });
  },
  // A record with a bite out of it the size of the silence.
  skip(context, write, card, x, y, radius) {
    const gap = Math.min(TURN * .6, Math.max(.45, card.skip / 120 * TURN * .5));
    const from = -TURN / 4 + .35;
    context.save();
    context.beginPath();
    context.moveTo(x, y);
    context.arc(x, y, radius * 1.2, from + gap, from + TURN);
    context.closePath();
    context.clip();
    vinyl(context, x, y, radius, null);
    context.restore();
    context.setLineDash([6, 16]);
    context.strokeStyle = inks.ink;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(x, y, radius, from, from + gap);
    context.stroke();
    context.setLineDash([]);
    disc(context, x, y, radius * .46, inks.orange);
    write(card.big, x, y + radius * .09, title(radius * .34), inks.ink, 'center', radius * .8);
    write('DAYS QUIET', x, y + radius * .24, mono(radius * .07), inks.ink, 'center');
  },
  // A framed gold record with an engraved plaque.
  disc(context, write, card, x, y, radius, meta) {
    const width = radius * 1.72;
    box(context, x - width / 2 + 14, y - radius + 18, width, radius * 2, 14, '#0000007a', 0);
    box(context, x - width / 2, y - radius, width, radius * 2, 14, '#3a2b22', 0);
    box(context, x - width / 2 + 24, y - radius + 24, width - 48, radius * 2 - 48, 6, '#efe6d2', 0);
    const gold = context.createLinearGradient(x - radius, y - radius, x + radius, y + radius * .4);
    for (const [stop, color] of [[0, '#8a6a1f'], [.28, '#f7dc83'], [.45, '#b78f32'], [.66, '#ffeaa3'], [1, '#9a7524']]) gold.addColorStop(stop, color);
    const cy = y - radius * .2;
    vinyl(context, x, cy, radius * .64, inks.ink, {shadow: false, base: gold, groove: '#6d521655'});
    write(card.disc, x, cy - radius * .02, title(radius * .085), inks.lime, 'center', radius * .4);
    disc(context, x, cy + radius * .06, 7, inks.paper);
    const plate = y + radius * .52;
    box(context, x - radius * .62, plate, radius * 1.24, radius * .34, 8, gold, 3);
    write('PRESENTED TO @' + meta.username.toUpperCase(), x, plate + radius * .13, mono(radius * .055), inks.ink, 'center', radius * 1.14);
    write(card.disc + ' COMMITS · ' + meta.year, x, plate + radius * .25, title(radius * .08), inks.ink, 'center', radius * 1.14);
  },
  // The whole year around the edge of a record, with the months marked.
  grooves(context, write, card, x, y, radius, meta) {
    const inner = radius * .66;
    vinyl(context, x, y, inner - 10, inks.lime);
    const start = Date.UTC(meta.year, 0, 1);
    const length = (Date.UTC(meta.year + 1, 0, 1) - start) / DAY;
    const max = Math.max(...card.grooves.map(entry => entry[1]), 1);
    context.lineCap = 'round';
    context.lineWidth = Math.max(3, radius * .011);
    const spoke = (index, reach, color) => {
      const angle = index / length * TURN - TURN / 4;
      context.strokeStyle = color;
      context.beginPath();
      context.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
      context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
      context.stroke();
    };
    for (let index = 0; index < length; index++) spoke(index, inner + 2, '#19171d30');
    const palette = ['#6a4fc4', '#e85d2a', inks.ink];
    for (const [time, amount] of card.grooves) {
      // Square root, so one enormous day does not flatten the rest.
      const share = Math.sqrt(amount / max);
      spoke((time - start) / DAY, inner + radius * (.04 + .22 * share), share > .75 ? palette[1] : share > .4 ? palette[0] : palette[2]);
    }
    'JFMAMJJASOND'.split('').forEach((letter, month) => {
      const angle = (month + .5) / 12 * TURN - TURN / 4;
      write(letter, x + Math.cos(angle) * radius * .98, y + Math.sin(angle) * radius * .98 + 10, mono(radius * .062), inks.ink, 'center');
    });
    write(String(meta.year), x, y + radius * .17, title(radius * .1), inks.ink, 'center');
  },
  // The cover: the sleeve artwork, then the months.
  sleeve(context, write, card, x, y, radius) {
    const height = Math.min(radius * 2, 900);
    const monthsHigh = Math.min(130, height * .18);
    const photo = height - monthsHigh - 50;
    const width = Math.min(940, photo / .74);
    const top = y - height / 2;
    context.save();
    context.beginPath();
    context.roundRect(540 - width / 2, top, width, width * .74, 22);
    context.clip();
    // Where canvas filters are missing, the sleeve simply keeps its original colours.
    context.filter = look.art;
    if (card.image?.naturalWidth) context.drawImage(card.image, 0, 130, 1000, 740, 540 - width / 2, top, width, width * .74);
    else vinyl(context, 540, top + width * .37, width * .3, inks.lime);
    context.filter = 'none';
    context.restore();
    context.strokeStyle = inks.ink;
    context.lineWidth = 4;
    context.beginPath();
    context.roundRect(540 - width / 2, top, width, width * .74, 22);
    context.stroke();
    const max = Math.max(...card.months, 1);
    const floor = top + height - 34;
    card.months.forEach((value, index) => {
      const tall = Math.max(8, value / max * monthsHigh);
      box(context, 70 + index * 79, floor - tall, 68, tall, 10, value === max ? inks.orange : inks.ink, value === max ? 4 : 0);
      write('JFMAMJJASOND'[index], 104 + index * 79, floor + 32, mono(24), inks.ink, 'center');
    });
  },
};

// 1080 wide. 1350 tall for the slide and posts, 1920 for stories.
export function drawCard(canvas, card, meta, height = 1350) {
  const {username, year, tag, footnote} = meta;
  canvas.width = 1080;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const write = pen(context);
  const pressing = pressingId(meta.pressing);
  look = pressings[pressing];
  Object.assign(inks, look.inks);
  const dark = card.color === 'ink';
  const text = dark ? '#fff' : inks.ink;
  context.fillStyle = inks[card.color];
  context.fillRect(0, 0, 1080, height);
  grain(context, 1080, height, dark);
  paper[pressing](context, 1080, height);
  // Stories leave room for the phone app's own header and reply bar.
  const tall = height > 1500;
  const top = tall ? 190 : 90;
  const bottom = height - (tall ? 160 : 55);
  disc(context, 96, top - 12, 26, dark ? inks.lime : inks.ink);
  disc(context, 96, top - 12, 9, dark ? inks.ink : inks.lime);
  write('PUSHPRINT', 138, top - 1, mono(32), text);
  write(year + ' · ' + tag, 1010, top - 1, mono(26), text, 'right', 560);
  context.fillStyle = text;
  context.fillRect(70, top + 30, 940, 4);

  write(card.label.toUpperCase(), 70, top + 108, mono(30), dark ? inks.lime : inks.ink);
  // The opening track's title lives on its record label, so its headline stays short.
  const plain = card.id === 'opener' ? 'Track one.' : card.headline;
  const heading = look.upper ? plain.toUpperCase() : plain;
  let size = tall ? 130 : 108;
  context.font = headline(size);
  while (size > 56 && context.measureText(heading).width > 940) context.font = headline(size -= 4);
  let y = top + 112 + size;
  write(heading, 66, y, headline(size), text, 'left', 948);
  y += 62;
  context.font = '400 38px Space, sans-serif';
  for (const line of wrap(context, card.line, 930, 2)) {
    write(line, 70, y, '400 38px Space, sans-serif', dark ? inks.lav : inks.ink);
    y += 50;
  }

  // The facts, boxed above the sign-off; the picture takes whatever is left.
  const row = tall ? 78 : 62;
  const boxHigh = card.columns ? (tall ? 170 : 136) : card.rows.length * row + 24;
  const boxTop = bottom - 76 - boxHigh;
  box(context, 70, boxTop, 940, boxHigh, 24, dark ? '#26222d' : '#fff7e4', dark ? 0 : 4);
  card.rows.forEach(([name, value], index) => {
    if (card.columns) {
      const middle = 70 + 940 / card.rows.length * (index + .5);
      write(value, middle, boxTop + boxHigh * .54, title(tall ? 64 : 54), text, 'center', 290);
      write(name.toUpperCase(), middle, boxTop + boxHigh * .82, mono(tall ? 24 : 21), text, 'center', 290);
      return;
    }
    const line = boxTop + 12 + index * row + row / 2 + 12;
    write(name, 104, line, '400 34px Space, sans-serif', text, 'left', 420);
    context.font = title(36);
    write(wrap(context, value, 450, 1)[0], 976, line, title(36), dark ? inks.lime : inks.ink, 'right');
    if (index) {
      context.fillStyle = dark ? '#ffffff1f' : '#19171d26';
      context.fillRect(104, boxTop + 12 + index * row, 872, 2);
    }
  });

  const areaTop = y + 10;
  const areaBottom = boxTop - 36;
  const kind = card.months ? 'sleeve' : card.bars ? 'meter' : card.streak ? 'streak' : card.badge ? 'badge' : card.top ? 'shelf' : card.single ? 'single' : card.pair ? 'pair' : card.sleeves ? 'crate' : card.dial ? 'dial' : card.skip ? 'skip' : card.disc ? 'disc' : card.grooves ? 'grooves' : 'opener';
  const radius = Math.min((areaBottom - areaTop) / 2, kind === 'opener' ? 390 : kind === 'sleeve' ? 520 : 450);
  art[kind](context, write, card, 540, (areaTop + areaBottom) / 2, radius, meta);

  write('@' + username, 70, bottom, title(44), text, 'left', 560);
  write(footnote, 1010, bottom, mono(22), text, 'right', 400);
}

// Every card on one picture: the cover first, then the moments, four across at most.
export function drawSet(canvas, cards, meta) {
  const columns = cards.length > 9 ? 4 : cards.length > 4 ? 3 : 2;
  const rows = Math.ceil(cards.length / columns);
  const width = 540;
  const height = 675;
  const gap = 16;
  canvas.width = columns * width + (columns + 1) * gap;
  canvas.height = rows * height + (rows + 1) * gap;
  const context = canvas.getContext('2d');
  Object.assign(inks, pressings[pressingId(meta.pressing)].inks);
  context.fillStyle = inks.ink;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const card = canvas.ownerDocument.createElement('canvas');
  for (let index = 0; index < rows * columns; index++) {
    const x = gap + index % columns * (width + gap);
    const y = gap + Math.floor(index / columns) * (height + gap);
    if (index < cards.length) {
      drawCard(card, cards[index], meta);
      context.drawImage(card, x, y, width, height);
    } else {
      // An empty slot gets a record rather than a hole.
      vinyl(context, x + width / 2, y + height / 2, width * .36, inks.lime, {shadow: false});
      pen(context)('PUSHPRINT', x + width / 2, y + height - 70, mono(30), inks.lav, 'center');
    }
  }
}
