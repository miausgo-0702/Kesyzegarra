"""Banda sonora cyberpunk para el flyer animado de AURA BAR (15 s, 120 BPM).
Genera soundtrack.wav sincronizado con los golpes visuales de happy-hour-2x.html.
Uso: python3 soundtrack.py
"""
import numpy as np
from scipy.signal import butter, sosfilt
import wave

SR = 44100
DUR = 15.0
BPM = 120
BEAT = 60 / BPM
DROP = 3.8
N = int(SR * DUR)
rng = np.random.default_rng(7)

L = np.zeros(N)
R = np.zeros(N)


def t_arr(d):
    return np.arange(int(SR * d)) / SR


def add(sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    L[i:i + len(sig)] += sig * gain * np.sqrt((1 - pan) / 2) * 1.414
    R[i:i + len(sig)] += sig * gain * np.sqrt((1 + pan) / 2) * 1.414


def filt(x, kind, f, order=2):
    sos = butter(order, f, btype=kind, fs=SR, output='sos')
    return sosfilt(sos, x)


def saw(freq, t):
    ph = np.cumsum(np.broadcast_to(freq, t.shape)) / SR
    return 2 * (ph % 1) - 1


def env(t, a, d):
    return np.minimum(t / max(a, 1e-4), 1) * np.exp(-t / d)


note = lambda m: 440 * 2 ** ((m - 69) / 12)

# ---------- Intro: zumbido + bleeps de arranque ----------
t = t_arr(1.3)
add(np.sin(2 * np.pi * 50 * t) * 0.15 * np.minimum(t / 0.3, 1) * np.clip((1.3 - t) / 0.3, 0, 1), 0)
for k, at in enumerate([0.05, 0.23, 0.41, 0.59, 0.75, 0.86, 0.95, 1.02]):
    tb = t_arr(0.07)
    f = [1760, 2093, 1568, 2637, 3136, 2349, 2637, 3520][k]
    add(np.sign(np.sin(2 * np.pi * f * tb)) * np.exp(-tb / 0.02) * 0.08, at, pan=(-0.5 if k % 2 else 0.5))

# ---------- Riser 0.7 -> DROP ----------
d = DROP - 0.7 - 0.12
t = t_arr(d)
x = t / d
noise = rng.standard_normal(len(t))
riser = np.zeros(len(t))
for i0 in range(0, len(t), 2048):  # barrido de filtro por bloques
    seg = noise[i0:i0 + 2048]
    fc = 300 + 7000 * x[i0] ** 2
    riser[i0:i0 + 2048] = filt(seg, 'bandpass', [fc * 0.7, fc * 1.3])
pitch = saw(110 * 2 ** (x * 3), t)
riser = (riser * 0.5 + filt(pitch, 'low', 2500) * 0.12) * x ** 2
add(riser, 0.7, 0.9)

# ---------- Impactos ----------
def boom(size=1.0):
    t = t_arr(2.2)
    f = 30 + 90 * np.exp(-t / 0.08)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.5 * size))
    n = filt(rng.standard_normal(len(t)), 'low', 4000) * np.exp(-t / 0.05) * 0.6
    tail = filt(rng.standard_normal(len(t)), 'low', 900) * np.exp(-t / 0.6) * 0.25
    return np.tanh((s + n + tail) * 1.6) * size


def thunder():
    t = t_arr(1.4)
    crack = rng.standard_normal(len(t)) * (rng.random(len(t)) < 0.08) * np.exp(-t / 0.15)
    rumble = filt(rng.standard_normal(len(t)), 'low', 250) * np.exp(-t / 0.5) * 2
    return filt(crack, 'high', 1500) * 0.8 + rumble * 0.5


add(boom(0.9), 2.0, 0.9)
add(thunder(), 2.0, 0.6, -0.3)
add(boom(1.0), DROP, 1.0)
add(boom(0.6), DROP + 1.5, 0.7)
add(boom(1.1), DROP + 2.0, 1.0)
add(thunder(), DROP + 2.0, 0.7, 0.3)
for at in [9.8, 13.8]:
    add(thunder(), at, 0.45, -0.4 if at < 10 else 0.4)

# Whoosh antes de cada golpe de texto
for at in [DROP + 1.5, DROP + 2.0]:
    t = t_arr(0.3)
    w = filt(rng.standard_normal(len(t)), 'bandpass', [1500, 6000]) * (t / 0.3) ** 2
    add(w, at - 0.3, 0.35)

# ---------- Groove ----------
END = DUR - 0.5
beats = np.arange(DROP, END, BEAT)


def kick():
    t = t_arr(0.45)
    f = 45 + 110 * np.exp(-t / 0.035)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.18) * 2.2)


def clap():
    t = t_arr(0.3)
    n = filt(rng.standard_normal(len(t)), 'bandpass', [900, 4500])
    e = np.exp(-t / 0.09) + 0.6 * np.exp(-np.maximum(t - 0.012, 0) / 0.01) * (t > 0.012)
    return n * e * 0.6


def hat(open_=False):
    t = t_arr(0.25 if open_ else 0.06)
    return filt(rng.standard_normal(len(t)), 'high', 8000) * np.exp(-t / (0.08 if open_ else 0.015)) * 0.35


for i, b in enumerate(beats):
    add(kick(), b, 0.95)
    if i % 2 == 1:
        add(clap(), b, 0.55, 0.1)
    if b >= DROP + 1.5:
        add(hat(i % 4 == 3), b + BEAT / 2, 0.5, 0.35)
        add(hat(), b + BEAT / 4, 0.25, -0.35)
        add(hat(), b + 3 * BEAT / 4, 0.25, -0.35)

# Sidechain (bombeo) para bajo y pad
sc = np.ones(N)
for b in beats:
    i = int(b * SR)
    t = t_arr(BEAT)
    seg = 1 - 0.8 * np.exp(-t / 0.09)
    sc[i:i + len(seg)] = seg[: N - i]

# Progresión: Am - F - G - Em (un compás = 2 s)
prog = [(45, [57, 60, 64]), (41, [53, 57, 60]), (43, [55, 59, 62]), (40, [52, 55, 59])]

# Bajo: corcheas, saw filtrado
bass = np.zeros(N)
k = 0
for b in np.arange(DROP, END, BEAT / 2):
    root = prog[int((b - DROP) // 2) % 4][0]
    t = t_arr(BEAT / 2)
    f = note(root - 12 + (12 if k % 4 == 3 else 0))
    s = saw(f, t) + 0.5 * saw(f * 1.005, t)
    s = filt(s, 'low', 380 + 500 * np.exp(-0) ) * env(t, 0.004, 0.18)
    i = int(b * SR)
    bass[i:i + len(s)] += s[: N - i]
    k += 1
bass = np.tanh(bass * 1.5) * sc * 0.55
L += bass
R += bass

# Pad desde el primer rayo
pad_l = np.zeros(N)
pad_r = np.zeros(N)
start = 2.0
for bar in range(8):
    b0 = start + bar * 2
    if b0 >= END:
        break
    _, chord = prog[(bar + 3) % 4] if b0 < DROP else prog[int((b0 - DROP) // 2) % 4]
    d = min(2.0, END - b0) + 0.4
    t = t_arr(d)
    sl = np.zeros(len(t))
    sr = np.zeros(len(t))
    for m in chord:
        sl += saw(note(m) * 0.997, t)
        sr += saw(note(m) * 1.003, t)
    e = np.minimum(t / 0.3, 1) * np.clip((d - t) / 0.4, 0, 1)
    i = int(b0 * SR)
    n = min(len(t), N - i)
    pad_l[i:i + n] += (filt(sl, 'low', 1400) * e)[:n]
    pad_r[i:i + n] += (filt(sr, 'low', 1400) * e)[:n]
pad_sc = np.where(np.arange(N) / SR >= DROP, sc, 1)
L += pad_l * 0.06 * pad_sc
R += pad_r * 0.06 * pad_sc

# Arpegio desde el $8000, con delay estéreo
arp = np.zeros(N)
pent = [0, 3, 5, 7, 10, 12, 15, 17]
pattern = [0, 2, 4, 5, 7, 5, 4, 2, 0, 3, 4, 6, 7, 6, 3, 1]
k = 0
for b in np.arange(DROP + 2.0, END, BEAT / 4):
    root = prog[int((b - DROP) // 2) % 4][0] + 24
    m = root + pent[pattern[k % 16]]
    t = t_arr(BEAT / 4)
    s = np.sign(np.sin(2 * np.pi * note(m) * t)) * 0.5 + saw(note(m) * 2, t) * 0.3
    s = filt(s, 'low', 3200) * env(t, 0.002, 0.06)
    i = int(b * SR)
    arp[i:i + len(s)] += s[: N - i]
    k += 1
dl = int(BEAT * 0.75 * SR)
arp_l = arp.copy()
arp_r = np.zeros(N)
arp_r[dl:] += arp[:-dl] * 0.55
arp_l[2 * dl:] += arp[:-2 * dl] * 0.3
L += arp_l * 0.11
R += arp_r * 0.11 + arp * 0.06

# ---------- Glitches (stutter) ----------
for at in [8.3, 10.3, 12.3, DUR - 0.55]:
    i = int(at * SR)
    n = int(0.22 * SR)
    for ch in (L, R):
        grain = ch[i:i + int(0.03 * SR)].copy()
        rep = np.tile(grain, n // len(grain) + 1)[:n]
        crush = np.round(rep * 8) / 8
        ch[i:i + n] = crush * 0.9
    t = t_arr(0.22)
    blip = np.sign(np.sin(2 * np.pi * (800 + 3000 * rng.random()) * t * (1 + 4 * t))) * 0.08 * np.exp(-t / 0.1)
    add(blip, at, 1.0, 0.5)

# ---------- Final: fade para loop ----------
fade = np.ones(N)
fs = int((DUR - 0.5) * SR)
fade[fs:] = np.linspace(1, 0, N - fs) ** 2
fade[: int(0.02 * SR)] = np.linspace(0, 1, int(0.02 * SR))
L *= fade
R *= fade

# Master: limitador suave
mx = max(np.abs(L).max(), np.abs(R).max())
L = np.tanh(L / mx * 1.4) / np.tanh(1.4) * 0.95
R = np.tanh(R / mx * 1.4) / np.tanh(1.4) * 0.95

out = (np.stack([L, R], axis=1) * 32767).astype('<i2')
with wave.open('soundtrack.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(out.tobytes())
print('ok', out.shape[0] / SR, 's')
