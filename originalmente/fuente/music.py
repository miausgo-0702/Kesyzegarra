import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

SR = 44100
DUR = 52.0
BPM = 84
BEAT = 60 / BPM
BAR = BEAT * 4
N = int(SR * DUR)
rng = np.random.default_rng(7)

L = np.zeros(N); R = np.zeros(N)

def midi(m): return 440 * 2 ** ((m - 69) / 12)

def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)

def add(buf, start, sig, gain=1.0):
    i = int(start * SR)
    if i >= N: return
    j = min(N, i + len(sig))
    buf[i:j] += sig[: j - i] * gain

def epiano(freq, dur, vel=1.0):
    t = np.arange(int(SR * (dur + 1.2))) / SR
    env = np.exp(-t * 1.6) * np.minimum(1, t / 0.008)
    rel = np.clip(1 - (t - dur) / 1.2, 0, 1)
    env *= np.where(t > dur, rel, 1)
    trem = 1 + 0.18 * np.sin(2 * np.pi * 4.8 * t)
    s = (np.sin(2 * np.pi * freq * t)
         + 0.35 * np.sin(2 * np.pi * freq * 2.003 * t) * np.exp(-t * 3)
         + 0.12 * np.sin(2 * np.pi * freq * 3.0 * t) * np.exp(-t * 6)
         + 0.25 * np.sin(2 * np.pi * freq * 1.002 * t))
    return s * env * trem * vel

# Ab major, jazzy: Dbmaj9, Cm7, Fm9, Bbm7 -> Eb9
chords = [
    [49, 56, 60, 63, 65],      # Db maj9 (Db Ab C Eb F)
    [48, 55, 58, 63, 67],      # Cm7 add (C G Bb Eb G)
    [53, 56, 60, 63, 67],      # Fm9 (F Ab C Eb G)
    [46, 53, 56, 61, 65],      # Bbm7/11 (Bb F Ab Db F)
]
roots = [37, 36, 41, 39]       # bass roots (Db, C, F, Eb)

nbars = int(DUR / BAR) + 1
for b in range(nbars):
    t0 = b * BAR
    if t0 > 49.5: break
    ch = chords[b % 4]
    last = t0 + BAR > 48.5
    # chord stabs: on 1 and the "and" of 2, lazy humanized strum
    hits = [(0.0, 1.0, BEAT * 1.4), (BEAT * 1.5, 0.7, BEAT * 0.9), (BEAT * 3.0, 0.55, BEAT * 0.9)]
    if last: hits = [(0.0, 1.0, 3.5)]
    for off, vel, d in hits:
        for k, m in enumerate(ch):
            s = epiano(midi(m + 12), d, vel * 0.11)
            pan = 0.5 + 0.12 * (k - 2) / 2
            st = t0 + off + k * 0.012 + rng.uniform(0, 0.006)
            add(L, st, s, 1 - pan + 0.5); add(R, st, s, pan + 0.5)
    # bass
    if b >= 1 and not last:
        for off, m, d in [(0, roots[b % 4], BEAT * 1.6), (BEAT * 2.5, roots[b % 4] + 7, BEAT * 1.2)]:
            t = np.arange(int(SR * d)) / SR
            s = np.sin(2 * np.pi * midi(m) * t) + 0.2 * np.sin(4 * np.pi * midi(m) * t)
            s *= np.minimum(1, t / 0.01) * np.exp(-t * 1.2) * np.clip((d - t) / 0.05, 0, 1)
            add(L, t0 + off, s, 0.16); add(R, t0 + off, s, 0.16)

# drums
drumL = np.zeros(N); drumR = np.zeros(N)
def kick():
    t = np.arange(int(SR * 0.45)) / SR
    f = 50 + 70 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
def snare():
    t = np.arange(int(SR * 0.3)) / SR
    n = bp(rng.standard_normal(len(t)), 900, 5000) * np.exp(-t * 18)
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 25)
    return n * 0.8 + body * 0.4
def hat(open_=False):
    t = np.arange(int(SR * (0.25 if open_ else 0.06))) / SR
    return hp(rng.standard_normal(len(t)), 7000) * np.exp(-t * (12 if open_ else 70))

K, S = kick(), snare()
duck = np.ones(N)
drum_start, drum_end = BAR * 1, 48.2
t = drum_start
step = 0
while t < drum_end:
    pos = step % 16  # 16th steps
    sw = BEAT / 4 * (0.16 if pos % 2 else 0)  # swing on offbeat 16ths
    tt = t + sw
    if pos in (0, 10) or (pos == 7 and (step // 16) % 2):
        add(drumL, tt, K, 0.55); add(drumR, tt, K, 0.55)
        i = int(tt * SR); j = min(N, i + int(0.3 * SR))
        duck[i:j] = np.minimum(duck[i:j], 1 - 0.35 * np.exp(-np.arange(j - i) / SR * 9))
    if pos in (4, 12):
        add(drumL, tt, S, 0.22); add(drumR, tt, S, 0.26)
    if pos % 2 == 0:
        h = hat(open_=(pos == 14 and tt > 23.4))
        v = 0.06 if pos % 4 else 0.09
        add(drumL, tt, h, v * 0.8); add(drumR, tt, h, v * 1.1)
    step += 1
    t = drum_start + step * BEAT / 4

L = L * duck + drumL; R = R * duck + drumR

# vinyl crackle + hiss
crk = np.zeros(N)
idx = rng.integers(0, N, 900)
crk[idx] = rng.uniform(-1, 1, len(idx)) * rng.uniform(0.05, 0.4, len(idx))
crk = hp(crk, 1500) * 0.5 + lp(rng.standard_normal(N), 6000) * 0.004
L += crk; R += crk

# warm tape-ish tone
L = np.tanh(lp(L, 7500) * 1.2); R = np.tanh(lp(R, 7500) * 1.2)
fade = np.ones(N)
fi = int(1.0 * SR); fade[:fi] = np.linspace(0, 1, fi)
fo = int(3.0 * SR); fade[-fo:] = np.linspace(1, 0, fo)
L *= fade; R *= fade
peak = max(abs(L).max(), abs(R).max())
out = np.stack([L, R], 1) / peak * 0.85
wavfile.write('music.wav', SR, (out * 32767).astype(np.int16))
print('ok', DUR)
