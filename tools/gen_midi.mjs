// Export the in-game songs as MIDI files: node tools/gen_midi.mjs  ->  music/pulse-<key>.mid
// Single source: evaluates SONG / compose() between the <music> markers in index.html, plus mulberry(),
// so the files always match what the game plays (minus the synth sound: pulse waves, echo timing).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const block = html.match(/\/\/ <music>([\s\S]*?)\/\/ <\/music>/)[1];
const mul = html.match(/function mulberry\(a\)\{.*\}\}/)[0];
const { SONG, compose } = new Function(`${mul}\n${block}\nreturn {SONG, compose};`)();

const TPQ = 480;
const vlq = n => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const u32 = n => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
function chunk(events, name) {
  // events: [tick, bytes[]]; note-offs before note-ons at the same tick
  events.sort((a, b) => a[0] - b[0] || ((a[1][0] & 0xf0) === 0x80 ? -1 : 1) - ((b[1][0] & 0xf0) === 0x80 ? -1 : 1));
  const nb = [...Buffer.from(name)];
  const d = [0, 0xff, 3, ...vlq(nb.length), ...nb];
  let last = 0;
  for (const [t, ev] of events) { d.push(...vlq(t - last), ...ev); last = t; }
  d.push(0, 0xff, 0x2f, 0);
  return [...Buffer.from('MTrk'), ...u32(d.length), ...d];
}
// voice -> [track name, channel, GM program or drum note]
const PARTS = [['Lead', 0, 80], ['Arp', 1, 80], ['Bass', 2, 38], null, null, null, null,
  ['Lead echo', 3, 80], ['Harmony', 4, 80]];
const DRUM = { 3: 42, 4: 36, 5: 38, 6: 42, 9: 49 };

function midi(key) {
  const bpm = key === 'over' ? 116 : SONG[key][1], title = key === 'over' ? 'Game Over' : SONG[key][0];
  const { N } = compose(key), tick = s => Math.round(s * bpm / 60 * TPQ);
  const tracks = new Map();
  const get = (name, ch, prog) => {
    if (!tracks.has(name)) tracks.set(name, prog == null ? [] : [[0, [0xc0 | ch, prog]]]);
    return tracks.get(name);
  };
  for (const [t, d, m, v, vel] of N) {
    const drum = v in DRUM, ch = drum ? 9 : PARTS[v][1], pitch = drum ? DRUM[v] : m;
    const ev = drum ? get('Drums', 9) : get(PARTS[v][0], ch, PARTS[v][2]);
    const a = tick(t), b = Math.max(a + 1, tick(t + (drum ? .1 : d)));
    const velo = Math.round((drum && v === 6 ? 60 : 100) * vel);
    ev.push([a, [0x90 | ch, pitch, Math.max(1, Math.min(127, velo))]], [b, [0x80 | ch, pitch, 0]]);
  }
  const tempo = [[0, [0xff, 0x51, 3, ...u32(Math.round(60e6 / bpm)).slice(1)]]];
  const out = [chunk(tempo, `Pulse - ${title}`), ...[...tracks].map(([n, e]) => chunk(e, n))];
  return Buffer.from([...Buffer.from('MThd'), ...u32(6), 0, 1, 0, out.length, TPQ >> 8, TPQ & 255, ...out.flat()]);
}

const dir = join(root, 'music');
mkdirSync(dir, { recursive: true });
for (const f of readdirSync(dir)) if (f.endsWith('.mid')) unlinkSync(join(dir, f));
for (const key of [...Object.keys(SONG), 'over']) {
  const buf = midi(key), f = `pulse-${key === 'over' ? 'gameover' : key}.mid`;
  writeFileSync(join(dir, f), buf);
  console.log(f.padEnd(22), `${buf.length} bytes`);
}
