// B-sides: one moment from the year per card. bsides() decides what to say; drawCard() presses it.
// The same canvas is the slide and the saved picture, so the two cannot drift apart.

const DAY = 86400000;
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const marks = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];
const inks = {ink: '#19171d', paper: '#f7f6f0', lav: '#c8b7fa', lime: '#ddf681', orange: '#ff8b6a', cream: '#f7ebcc'};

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

export function bsides({days, tracks, opener}) {
  const entries = Object.entries(days).map(([date, amount]) => [Date.parse(date), amount]).sort((a, b) => a[0] - b[0]);
  if (!entries.length) return [];
  const cards = [];

  const first = opener || opening(tracks);
  if (first) {
    cards.push({id: 'opener', label: 'Opening track', color: 'orange', headline: first.title,
      line: 'The first thing you put on record.',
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
  cards.push({id: 'week', label: 'Peak week', color: 'lime', headline: 'Week of ' + day(monday),
    line: count(total(week), 'commit') + ' in seven days.', bars: week, names: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    rows: [['Days with commits', String(week.filter(Boolean).length)], ['Biggest day', count(Math.max(...week), 'commit')]]});

  const active = Array(7).fill(0);
  let weekend = 0;
  for (const [time, amount] of entries) {
    const weekday = new Date(time).getUTCDay();
    active[weekday]++;
    if (weekday === 0 || weekday === 6) weekend += amount;
  }
  const favorite = active.indexOf(Math.max(...active));
  cards.push({id: 'weekday', label: 'Signature day', color: 'lav', headline: weekdays[favorite] + 's.',
    line: 'You showed up on ' + count(active[favorite], weekdays[favorite]) + '. Weekends got ' + count(weekend, 'commit') + '.',
    dial: [...active.slice(1), active[0]], names: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
    rows: [['Share of your active days', Math.round(active[favorite] / entries.length * 100) + '%'], ['Weekend commits', weekend.toLocaleString('en-US')]]});

  // The longest silence that ended: at least a week with nothing, then a commit.
  let gap = 0;
  let back;
  for (let index = 1; index < entries.length; index++) {
    const quiet = Math.round((entries[index][0] - entries[index - 1][0]) / DAY) - 1;
    if (quiet > gap) [gap, back] = [quiet, entries[index][0]];
  }
  if (gap >= 7) {
    cards.push({id: 'comeback', label: 'The comeback', color: 'cream', headline: 'Back on ' + day(back) + '.',
      line: 'Your first commit after ' + count(gap, 'quiet day') + '.', big: String(gap), skip: gap,
      rows: [['Needle lifted', day(back - (gap + 1) * DAY)], ['Needle dropped', day(back)]]});
  }

  let running = 0;
  let milestone;
  for (const [time, amount] of entries) {
    running += amount;
    for (const mark of marks) if (running >= mark && running - amount < mark) milestone = [mark, time];
  }
  if (milestone) {
    cards.push({id: 'milestone', label: 'Gold record', color: 'ink', headline: count(milestone[0], 'commit') + '.',
      line: 'You crossed that mark on ' + day(milestone[1]) + '.', disc: milestone[0].toLocaleString('en-US'),
      rows: [['Certified', day(milestone[1])], ['Commits on record', running.toLocaleString('en-US')]]});
  }

  cards.push({id: 'grooves', label: 'The year, pressed', color: 'paper', headline: count(entries.length, 'day') + '.',
    line: 'One spike for each day you committed.', grooves: entries,
    rows: [['Busiest day', day(entries.reduce((top, entry) => entry[1] > top[1] ? entry : top)[0])], ['Commits on record', running.toLocaleString('en-US')]]});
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
const mono = size => '500 ' + size + 'px Plex, monospace';

function pen(context) {
  return (value, x, y, font, color = inks.ink, align = 'left', width) => {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y, width);
  };
}

const art = {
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
  // The week as a stack of level-meter blocks.
  week(context, write, card, x, y, radius) {
    const max = Math.max(...card.bars, 1);
    const height = radius * 2;
    box(context, 70, y - radius, 940, height, 28, inks.ink, 0);
    const blocks = 14;
    const step = (height - 120) / blocks;
    card.bars.forEach((value, index) => {
      const lit = value ? Math.max(1, Math.round(value / max * blocks)) : 0;
      const left = 108 + index * 126;
      for (let block = 0; block < blocks; block++) {
        const color = block >= lit ? '#ffffff14' : block >= blocks - 3 ? inks.orange : value === max ? inks.lime : inks.lav;
        box(context, left, y + radius - 80 - (block + 1) * step, 108, step - 8, 6, color, 0);
      }
      write(card.names[index], left + 54, y + radius - 30, mono(32), value === max ? inks.lime : '#a9a3b5', 'center');
    });
  },
  // Seven grooves of a clock face: each wedge reaches as far as that weekday did, the arm rests on the winner.
  dial(context, write, card, x, y, radius) {
    vinyl(context, x, y, radius * .8, null);
    const max = Math.max(...card.dial, 1);
    const best = card.dial.indexOf(max);
    card.dial.forEach((value, index) => {
      const from = index / 7 * TURN - TURN / 4 - TURN / 14;
      const reach = radius * (.28 + .5 * (value / max) ** 2);
      context.beginPath();
      context.moveTo(x, y);
      context.arc(x, y, reach, from + .035, from + TURN / 7 - .035);
      context.closePath();
      context.fillStyle = index === best ? inks.lime : '#c8b7faaa';
      context.fill();
    });
    disc(context, x, y, radius * .2, inks.paper);
    disc(context, x, y, radius * .035, inks.ink);
    const angle = best / 7 * TURN - TURN / 4;
    const px = x + radius * 1.12;
    const py = y - radius * .86;
    const tx = x + Math.cos(angle) * radius * .62;
    const ty = y + Math.sin(angle) * radius * .62;
    context.lineCap = 'round';
    for (const [width, color] of [[24, inks.ink], [12, inks.paper]]) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(px, py);
      context.quadraticCurveTo(px + radius * .02, y + radius * .72, tx, ty);
      context.stroke();
    }
    disc(context, px, py, 34, inks.ink);
    disc(context, px, py, 14, inks.orange);
    disc(context, tx, ty, 20, inks.orange);
    card.names.forEach((name, index) => {
      const angle = index / 7 * TURN - TURN / 4;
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
    const palette = ['#6a4fc4', '#e85d2a', '#19171d'];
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
    if (card.image?.naturalWidth) context.drawImage(card.image, 0, 130, 1000, 740, 540 - width / 2, top, width, width * .74);
    else vinyl(context, 540, top + width * .37, width * .3, inks.lime);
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
  const dark = card.color === 'ink';
  const text = dark ? '#fff' : inks.ink;
  context.fillStyle = inks[card.color];
  context.fillRect(0, 0, 1080, height);
  grain(context, 1080, height, dark);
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
  const heading = card.id === 'opener' ? 'Track one.' : card.headline;
  let size = tall ? 130 : 108;
  context.font = title(size);
  while (size > 64 && context.measureText(heading).width > 940) context.font = title(size -= 4);
  let y = top + 112 + size;
  write(heading, 66, y, title(size), text, 'left', 948);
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
  const kind = card.months ? 'sleeve' : card.bars ? 'week' : card.dial ? 'dial' : card.skip ? 'skip' : card.disc ? 'disc' : card.grooves ? 'grooves' : 'opener';
  const radius = Math.min((areaBottom - areaTop) / 2, kind === 'opener' ? 390 : kind === 'sleeve' ? 520 : 450);
  art[kind](context, write, card, 540, (areaTop + areaBottom) / 2, radius, meta);

  write('@' + username, 70, bottom, title(44), text, 'left', 560);
  write(footnote, 1010, bottom, mono(22), text, 'right', 400);
}

// Every card on one picture: the cover first, then the B-sides, four across at most.
export function drawSet(canvas, cards, meta) {
  const columns = cards.length > 6 ? 4 : cards.length > 4 ? 3 : 2;
  const rows = Math.ceil(cards.length / columns);
  const width = 540;
  const height = 675;
  const gap = 16;
  canvas.width = columns * width + (columns + 1) * gap;
  canvas.height = rows * height + (rows + 1) * gap;
  const context = canvas.getContext('2d');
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
