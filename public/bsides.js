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
      line: day(Date.parse(first.date)) + ' · ' + first.repo});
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
    line: count(total(week), 'commit') + ' in seven days.', bars: week, names: ['M', 'T', 'W', 'T', 'F', 'S', 'S']});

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
    bars: [...active.slice(1), active[0]], names: ['M', 'T', 'W', 'T', 'F', 'S', 'S']});

  // The longest silence that ended: at least a week with nothing, then a commit.
  let gap = 0;
  let back;
  for (let index = 1; index < entries.length; index++) {
    const quiet = Math.round((entries[index][0] - entries[index - 1][0]) / DAY) - 1;
    if (quiet > gap) [gap, back] = [quiet, entries[index][0]];
  }
  if (gap >= 7) {
    cards.push({id: 'comeback', label: 'The comeback', color: 'cream', headline: 'Back on ' + day(back) + '.',
      line: 'Your first commit after ' + count(gap, 'quiet day') + '.', big: String(gap), unit: 'DAYS OF SILENCE'});
  }

  let running = 0;
  let milestone;
  for (const [time, amount] of entries) {
    running += amount;
    for (const mark of marks) if (running >= mark && running - amount < mark) milestone = [mark, time];
  }
  if (milestone) {
    cards.push({id: 'milestone', label: 'Gold record', color: 'ink', headline: count(milestone[0], 'commit') + '.',
      line: 'You crossed that mark on ' + day(milestone[1]) + '.', disc: milestone[0].toLocaleString('en-US')});
  }

  cards.push({id: 'grooves', label: 'The year, pressed', color: 'paper', headline: count(entries.length, 'day') + '.',
    line: 'One spike for each day you committed.', grooves: entries});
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

function vinyl(context, x, y, radius, label) {
  const circle = (r, color) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  };
  circle(radius, '#0d0c10');
  context.strokeStyle = '#34303c';
  context.lineWidth = 2;
  for (let r = radius * .94; r > radius * .45; r -= radius * .055) {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.stroke();
  }
  circle(radius * .4, label);
}

// 1080 wide. 1350 tall for the slide and posts, 1920 for stories.
export function drawCard(canvas, card, {username, year, tag, footnote}, height = 1350) {
  canvas.width = 1080;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const dark = card.color === 'ink';
  const text = dark ? '#fff' : inks.ink;
  const write = (value, x, y, font, color = text, align = 'left', width) => {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y, width);
  };
  const title = size => '700 ' + size + 'px Space, sans-serif';
  const mono = size => '500 ' + size + 'px Plex, monospace';
  context.fillStyle = inks[card.color];
  context.fillRect(0, 0, 1080, height);
  // Stories leave room for the phone app's own header and reply bar.
  const top = height > 1500 ? 190 : 90;
  const bottom = height - (height > 1500 ? 170 : 70);
  write('PUSHPRINT / ' + year, 70, top, mono(30));
  write(tag, 1010, top, mono(26), text, 'right', 420);
  context.fillStyle = text;
  context.fillRect(70, top + 28, 940, 4);

  write(card.label.toUpperCase(), 70, top + 125, mono(32), dark ? inks.lime : inks.ink);
  let size = card.id === 'opener' ? 92 : 124;
  let lines;
  do {
    context.font = title(size);
    lines = wrap(context, card.headline, 940, card.id === 'opener' ? 4 : 2);
    size -= 6;
  } while (card.id !== 'opener' && size > 70 && lines.some(line => line.endsWith('…')));
  size += 6;
  let y = top + 140 + size;
  for (const line of lines) {
    write(line, 66, y, title(size), text, 'left', 948);
    y += size * 1.02;
  }
  context.font = title(40);
  y += 4;
  for (const line of wrap(context, card.line, 930, 2)) {
    write(line, 70, y, '400 40px Space, sans-serif', dark ? inks.lav : inks.ink);
    y += 54;
  }

  // The picture takes whatever room is left above the sign-off.
  const areaTop = y + 20;
  const areaBottom = bottom - 120;
  const room = areaBottom - areaTop;
  const middle = areaTop + room / 2;
  if (card.bars) {
    const max = Math.max(...card.bars, 1);
    const tall = Math.min(room - 70, 520);
    card.bars.forEach((value, index) => {
      const h = Math.max(10, value / max * tall);
      const x = 70 + index * 136;
      context.fillStyle = value === max ? (card.color === 'lime' ? inks.orange : inks.lime) : inks.ink;
      context.beginPath();
      context.roundRect(x, areaBottom - 55 - h, 124, h, 14);
      context.fill();
      if (value === max) {
        context.strokeStyle = inks.ink;
        context.lineWidth = 4;
        context.stroke();
      }
      write(card.names[index], x + 62, areaBottom - 5, mono(32), text, 'center');
    });
  } else if (card.grooves) {
    const radius = Math.min(room / 2, 450);
    vinyl(context, 540, middle, radius * .68, inks.lime);
    const start = Date.UTC(year, 0, 1);
    const length = (Date.UTC(year + 1, 0, 1) - start) / DAY;
    const max = Math.max(...card.grooves.map(entry => entry[1]), 1);
    context.lineCap = 'round';
    context.lineWidth = Math.max(3, radius * .011);
    for (let index = 0; index < length; index++) {
      const angle = index / length * Math.PI * 2 - Math.PI / 2;
      context.strokeStyle = '#19171d22';
      context.beginPath();
      context.arc(540 + Math.cos(angle) * radius * .72, middle + Math.sin(angle) * radius * .72, 1.5, 0, Math.PI * 2);
      context.stroke();
    }
    for (const [time, amount] of card.grooves) {
      const angle = (time - start) / DAY / length * Math.PI * 2 - Math.PI / 2;
      // Square root, so one enormous day does not flatten the rest.
      const reach = radius * (.72 + .28 * Math.sqrt(amount / max));
      context.strokeStyle = amount === max ? inks.orange : inks.ink;
      context.beginPath();
      context.moveTo(540 + Math.cos(angle) * radius * .72, middle + Math.sin(angle) * radius * .72);
      context.lineTo(540 + Math.cos(angle) * reach, middle + Math.sin(angle) * reach);
      context.stroke();
    }
    write(String(year), 540, middle + 18, title(radius * .13), inks.ink, 'center');
  } else if (card.disc) {
    const radius = Math.min(room / 2, 380);
    vinyl(context, 540, middle, radius, '#e8c65a');
    write(card.disc, 540, middle + radius * .05, title(radius * .17), inks.ink, 'center', radius * .7);
    write('COMMITS', 540, middle + radius * .18, mono(radius * .07), inks.ink, 'center');
  } else if (card.big) {
    write(card.big, 540, middle + Math.min(room * .22, 130), title(Math.min(room * .7, 420)), inks.ink, 'center', 940);
    write(card.unit, 540, middle + Math.min(room * .22, 130) + 80, mono(34), inks.ink, 'center');
  } else {
    const radius = Math.min(room / 2, 330);
    vinyl(context, 700, middle, radius, inks.lime);
    context.fillStyle = inks.lav;
    context.fillRect(150, middle - radius, radius * 2, radius * 2);
    context.strokeStyle = inks.ink;
    context.lineWidth = 5;
    context.strokeRect(150, middle - radius, radius * 2, radius * 2);
    write('A1', 150 + radius, middle + radius * .22, title(radius * .65), inks.ink, 'center');
  }

  write('@' + username, 70, bottom, title(46), text, 'left', 560);
  write(footnote, 1010, bottom, mono(22), text, 'right', 400);
}
