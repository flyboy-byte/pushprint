// Builds the pressing loops from scratch, so they carry no samples and no licence.
// Usage: node scripts/beats.js   (needs ffmpeg for the MP3 step)
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const RATE = 22050;
const TAU = Math.PI * 2;
let random;
const noise = () => (random = random * 16807 % 2147483647) / 1073741823.5 - 1;
const hz = note => 440 * 2 ** ((note - 69) / 12);

function loop(bpm, bars, swing = 0) {
  random = 11;
  const beat = 60 / bpm;
  const out = new Float64Array(Math.round(beat * 4 * bars * RATE));
  // Notes that ring past the end wrap to the start, so the loop joins cleanly.
  const add = (at, length, voice, level) => {
    const start = Math.round(at * RATE);
    for (let i = 0; i < length * RATE; i++) out[(start + i) % out.length] += voice(i / RATE) * level;
  };
  // Time of a sixteenth step, with every second one pushed late when swung.
  const step = index => (index + (index % 2 ? swing : 0)) * beat / 4;
  return {out, add, step, beat, steps: bars * 16};
}

const edge = (t, length) => Math.min(1, t / .004) * Math.min(1, Math.max(0, length - t) / .01);
const kick = t => Math.sin(TAU * (48 * t + 90 / 35 * (1 - Math.exp(-35 * t)))) * Math.exp(-11 * t);
const snare = t => (noise() * .8 + Math.sin(TAU * 185 * t) * .5) * Math.exp(-19 * t);
const hat = () => { let last = 0; return t => { const n = noise(); const high = n - last; last = n; return high * Math.exp(-70 * t); }; };
const saw = (f, t) => 2 * (f * t % 1) - 1;
function lowpass(voice, cutoff) {
  let value = 0;
  const share = 1 - Math.exp(-TAU * cutoff / RATE);
  return t => (value += share * (voice(t) - value));
}
const tone = (f, length, cutoff, shape = saw) => lowpass(t => shape(f, t) * edge(t, length), cutoff);

// '70s: slow funk in E minor, swung hats, round bass, electric piano stabs and crackle.
function funk() {
  const s = loop(92, 4, .22);
  const bass = [[0, 40, 3], [3, 40, 1], [6, 43, 2], [10, 45, 2], [12, 47, 1], [14, 50, 2]];
  for (let bar = 0; bar < 4; bar++) {
    const at = index => s.step(bar * 16 + index);
    for (const index of [0, 7, 10]) s.add(at(index), .3, kick, .8);
    for (const index of [4, 12]) s.add(at(index), .22, snare, .38);
    s.add(at(15), .1, snare, .12);
    for (let index = 0; index < 16; index++) s.add(at(index), .07, hat(), index % 4 === 0 ? .16 : .09);
    const shift = bar === 2 ? 5 : 0;
    for (const [index, note, long] of bass) {
      const length = long * s.beat / 4 * .9;
      s.add(at(index), length, tone(hz(note + shift), length, 420), .5);
    }
    for (const index of [2, 11]) {
      for (const note of [64, 67, 71, 74]) {
        s.add(at(index), .45, t => (Math.sin(TAU * hz(note + shift) * t) + .3 * Math.sin(TAU * hz(note + shift) * 3 * t)) * Math.exp(-6 * t) * edge(t, .45), .075);
      }
    }
  }
  for (let i = 0; i < s.out.length; i++) {
    s.out[i] += noise() * .006;
    if (noise() > .9995) s.out[i] += noise() * .22;
  }
  return s.out;
}

// '80s: synthwave, Am F C G, gated snare, eighth-note bass, a quiet arpeggio and a little tape wobble.
function synthwave() {
  const s = loop(104, 4);
  const chords = [[45, 57, 60, 64], [41, 53, 57, 60], [48, 60, 64, 67], [43, 55, 59, 62]];
  chords.forEach(([root, ...notes], bar) => {
    const at = index => s.step(bar * 16 + index);
    for (const index of [0, 4, 8, 12]) s.add(at(index), .3, kick, .75);
    for (const index of [4, 12]) {
      s.add(at(index), .24, t => noise() * (t < .17 ? .85 - t * 2 : Math.max(0, .24 - t) * 7), .27);
    }
    for (let index = 2; index < 16; index += 4) s.add(at(index), .09, hat(), .13);
    for (let index = 0; index < 16; index += 2) s.add(at(index), .2, tone(hz(root - 12 + (index % 4 ? 12 : 0)), .2, 650), .36);
    for (let index = 0; index < 16; index++) {
      const f = hz(notes[index % 3] + 12);
      s.add(at(index), .12, tone(f, .12, 2600, (pitch, t) => (pitch * t % 1 < .35 ? 1 : -1)), .07);
    }
    for (const note of notes) {
      const length = s.beat * 4;
      for (const detune of [.996, 1.004]) s.add(at(0), length, tone(hz(note) * detune, length, 900), .045);
    }
  });
  const dry = Float64Array.from(s.out);
  const length = dry.length;
  // A whole number of wobbles per loop, so the seam is silent.
  return s.out.map((_, i) => dry[(i + Math.round(9 + 8 * Math.sin(TAU * 6 * i / length))) % length]);
}

// Photocopy: lo-fi punk, fuzzy power chords in straight eighths and a rough two-beat.
function punk() {
  const s = loop(168, 8);
  const roots = [40, 40, 43, 45, 40, 40, 47, 45];
  roots.forEach((root, bar) => {
    const at = index => s.step(bar * 16 + index);
    for (const index of [0, 6, 8]) s.add(at(index), .22, kick, .7);
    for (const index of [4, 12]) s.add(at(index), .18, snare, .48);
    for (let index = 0; index < 16; index += 2) {
      s.add(at(index), .08, hat(), .17);
      const length = .15;
      const strings = [root, root + 7, root + 12].map(note => hz(note));
      s.add(at(index), length, lowpass(t => Math.tanh(strings.reduce((sum, f) => sum + saw(f, t), 0) * 4) * edge(t, length), 2400), .2);
      s.add(at(index), length, tone(hz(root - 12), length, 500), .3);
    }
    if (bar === 7) for (const index of [13, 14, 15]) s.add(at(index), .12, snare, .4);
  });
  // Crushed to a handful of levels at half the rate, like a bad copy of a tape.
  return s.out.map((_, i) => Math.round(s.out[i - i % 2] * 40) / 40);
}

// Matched to the original loop's loudness.
function wav(samples) {
  const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
  const gain = 10 ** (-20 / 20) / rms;
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + samples.length * 2, 4);
  data.write('WAVEfmt ', 8);
  [16, 0x10001, RATE, RATE * 2, 0x100002].forEach((value, index) => data.writeUInt32LE(value, 16 + index * 4));
  data.write('data', 36);
  data.writeUInt32LE(samples.length * 2, 40);
  // Soft limit, so drum peaks round off instead of clipping.
  samples.forEach((value, index) => data.writeInt16LE(Math.round(Math.tanh(value * gain) * 32000), 44 + index * 2));
  return data;
}

for (const [name, make] of [['seventies', funk], ['cassette', synthwave], ['zine', punk]]) {
  const target = new URL('../public/beat-' + name + '.mp3', import.meta.url).pathname;
  writeFileSync(target + '.wav', wav(make()));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', target + '.wav', '-ac', '1', '-b:a', '48k', target]);
  rmSync(target + '.wav');
}
