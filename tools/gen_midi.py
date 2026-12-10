"""Generate chiptune MIDI soundtracks for Pulse. Stdlib only.

Usage: python tools/gen_midi.py   -> writes music/*.mid
Each track: square-lead melody, square arpeggio, triangle-ish bass, drums (ch 10).
Deterministic (seeded), loops cleanly (ends on bar boundary).
"""
import os, struct

def mulberry32(a):
    """Same RNG as mulberry() in index.html, so these files match the in-game music."""
    a &= 0xFFFFFFFF
    def imul(x, y): return (x * y) & 0xFFFFFFFF
    def r():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = imul(a ^ (a >> 15), 1 | a)
        t = ((t + imul(t ^ (t >> 7), 61 | t)) & 0xFFFFFFFF) ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return r

TPQ = 480  # ticks per quarter

def vlq(n):
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append((n & 0x7F) | 0x80)
        n >>= 7
    return bytes(reversed(out))

def track_chunk(events, name=None):
    # events: list of (tick, bytes)
    data = b""
    if name:
        nb = name.encode()
        events = [(0, b"\xff\x03" + vlq(len(nb)) + nb)] + events
    events.sort(key=lambda e: (e[0], e[1][0] & 0xF0 != 0x80))  # note-offs first
    last = 0
    for t, ev in events:
        data += vlq(t - last) + ev
        last = t
    data += b"\x00\xff\x2f\x00"
    return b"MTrk" + struct.pack(">I", len(data)) + data

def note(ev, ch, t, dur, pitch, vel):
    ev.append((t, bytes([0x90 | ch, pitch, vel])))
    ev.append((t + dur, bytes([0x80 | ch, pitch, 0])))

def program(ev, ch, prog):
    ev.append((0, bytes([0xC0 | ch, prog])))

SCALES = {"minor": [0, 2, 3, 5, 7, 8, 10], "major": [0, 2, 4, 5, 7, 9, 11],
          "dorian": [0, 2, 3, 5, 7, 9, 10]}

def chord_tones(root, scale, degree):
    s = SCALES[scale]
    return [root + s[(degree + i) % 7] + 12 * ((degree + i) // 7) for i in (0, 2, 4)]

def compose(title, bpm, root, scale, prog, bars, seed, lead_prog=80, density=0.7):
    rnd = mulberry32(seed)
    lead, arp, bass, drum = [], [], [], []
    program(lead, 0, lead_prog); program(arp, 1, 80); program(bass, 2, 38)
    tempo = [(0, b"\xff\x51\x03" + (60_000_000 // bpm).to_bytes(3, "big"))]
    bar = TPQ * 4
    six = TPQ // 4
    s = SCALES[scale]
    # a 2-bar motif reused with variation -> sounds composed, not random
    motif = []
    for step in range(32):
        if rnd() < density * (1.0 if step % 2 == 0 else 0.5):
            motif.append((step, [0, 1, 2, 2, 3, 4, 4, 5, 6, 7][int(rnd() * 10)]))
    for b in range(bars):
        deg = prog[b % len(prog)]
        t0 = b * bar
        ct = chord_tones(root, scale, deg)
        # arpeggio: 16ths, up-down over chord + octave
        pat = [ct[0], ct[1], ct[2], ct[0] + 12, ct[2], ct[1]]
        for i in range(16):
            note(arp, 1, t0 + i * six, six - 20, pat[i % len(pat)] + 12, 42)
        # bass: root on 8ths with octave jumps
        for i in range(8):
            p = ct[0] - 24 + (12 if i % 4 == 3 else 0)
            note(bass, 2, t0 + i * TPQ // 2, TPQ // 2 - 30, p, 90)
        # drums: kick 1&3, snare 2&4, closed hat 8ths, fill on phrase ends
        for i in range(8):
            note(drum, 9, t0 + i * TPQ // 2, 60, 42, 50 if i % 2 else 70)
        for q in (0, 2):
            note(drum, 9, t0 + q * TPQ, 60, 36, 110)
        for q in (1, 3):
            note(drum, 9, t0 + q * TPQ, 60, 38, 100)
        if b % 8 == 7:
            for i in range(4):
                note(drum, 9, t0 + 3 * TPQ + i * six, 50, 38, 70 + i * 12)
        # lead: motif transposed onto the chord; rests in intro (first 4 bars)
        if b >= 4:
            half = (b % 2) * 16
            vary = (b // 8) % 2  # second section: shift motif up a third
            for step, d in motif:
                if half <= step < half + 16:
                    dd = deg + d + 2 * vary
                    p = root + 12 + s[dd % 7] + 12 * (dd // 7)
                    nxt = [st for st, _ in motif if st > step]
                    length = min(((nxt[0] if nxt else 32) - step), 4) * six
                    note(lead, 0, t0 + (step - half) * six, length - 15, p, 96)
    hdr = b"MThd" + struct.pack(">IHHH", 6, 1, 5, TPQ)
    tracks = [track_chunk(tempo, title), track_chunk(lead, "Lead"),
              track_chunk(arp, "Arp"), track_chunk(bass, "Bass"),
              track_chunk(drum, "Drums")]
    return hdr + b"".join(tracks)

SONGS = [
    # file, title, bpm, root, scale, progression (scale degrees), bars, seed
    ("pulse-menu", "Pulse - Menu", 100, 57, "dorian", [0, 3, 0, 4], 16, 7),
    ("pulse-daily", "Pulse - Daily", 128, 60, "major", [0, 4, 5, 3], 32, 21),
    ("pulse-endless", "Pulse - Endless", 150, 52, "minor", [0, 5, 2, 6], 32, 42),
    ("pulse-gameover", "Pulse - Game Over", 84, 55, "minor", [0, 5, 3, 4], 8, 3),
]

if __name__ == "__main__":
    out = os.path.join(os.path.dirname(__file__), "..", "music")
    os.makedirs(out, exist_ok=True)
    for f, title, bpm, root, sc, prog, bars, seed in SONGS:
        data = compose(title, bpm, root, sc, prog, bars, seed)
        with open(os.path.join(out, f + ".mid"), "wb") as fh:
            fh.write(data)
        print(f"{f}.mid  {bpm} bpm  {bars} bars  {len(data)} bytes")
