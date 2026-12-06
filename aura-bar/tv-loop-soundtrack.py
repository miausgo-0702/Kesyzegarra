"""Música en loop perfecto (16 s, 120 BPM) para tv-loop-1920x1080.html.
Se sintetizan dos vueltas seguidas y se conserva la segunda, así las colas de
delay/truenos de una vuelta continúan en la siguiente sin cortes.
Uso: python3 tv-loop-soundtrack.py
"""
import numpy as np
from scipy.signal import butter, sosfilt
import wave

SR, LOOP, BEAT = 44100, 16.0, 0.5
TOT = LOOP * 2
N = int(SR * TOT)
rng = np.random.default_rng(11)
L = np.zeros(N)
R = np.zeros(N)


def ta(d):
    return np.arange(int(SR * d)) / SR


def add(sig, at, gain=1.0, pan=0.0):
    i = int(round(at * SR))
    if i >= N:
        return
    sig = sig[: N - i]
    L[i:i + len(sig)] += sig * gain * np.sqrt((1 - pan) / 2) * 1.414
    R[i:i + len(sig)] += sig * gain * np.sqrt((1 + pan) / 2) * 1.414


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, btype=kind, fs=SR, output='sos'), x)


def saw(freq, t):
    return 2 * ((np.cumsum(np.broadcast_to(freq, t.shape)) / SR) % 1) - 1


note = lambda m: 440 * 2 ** ((m - 69) / 12)
prog = [(45, [57, 60, 64]), (41, [53, 57, 60]), (43, [55, 59, 62]), (40, [52, 55, 59])]  # Am F G Em


def kick():
    t = ta(0.45)
    f = 45 + 110 * np.exp(-t / 0.035)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.18) * 2.2)


def clap():
    t = ta(0.3)
    return filt(rng.standard_normal(len(t)), 'bandpass', [900, 4500]) * np.exp(-t / 0.09) * 0.6


def hat(open_=False):
    t = ta(0.25 if open_ else 0.06)
    return filt(rng.standard_normal(len(t)), 'high', 8000) * np.exp(-t / (0.08 if open_ else 0.015)) * 0.35


def boom():
    t = ta(2.0)
    f = 30 + 90 * np.exp(-t / 0.08)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.45)
    return np.tanh((s + filt(rng.standard_normal(len(t)), 'low', 900) * np.exp(-t / 0.5) * 0.25) * 1.5)


def thunder():
    t = ta(1.6)
    crack = rng.standard_normal(len(t)) * (rng.random(len(t)) < 0.08) * np.exp(-t / 0.15)
    return filt(crack, 'high', 1500) * 0.8 + filt(rng.standard_normal(len(t)), 'low', 250) * np.exp(-t / 0.55)


sc = np.ones(N)
for b in np.arange(0, TOT, BEAT):
    i = int(round(b * SR))
    seg = 1 - 0.8 * np.exp(-ta(BEAT) / 0.09)
    sc[i:i + len(seg)] = seg[: N - i]

for rep in range(2):
    o = rep * LOOP
    for i, b in enumerate(np.arange(0, LOOP, BEAT)):
        add(kick(), o + b, 0.9)
        if i % 2:
            add(clap(), o + b, 0.5, 0.1)
        add(hat(i % 4 == 3), o + b + BEAT / 2, 0.45, 0.35)
        add(hat(), o + b + BEAT / 4, 0.2, -0.35)
        add(hat(), o + b + 3 * BEAT / 4, 0.2, -0.35)
    for at in (2, 10):  # rayos
        add(boom(), o + at, 0.75)
        add(thunder(), o + at, 0.55, -0.3 if at == 2 else 0.3)
        w = filt(rng.standard_normal(int(0.4 * SR)), 'bandpass', [1500, 6000]) * (ta(0.4) / 0.4) ** 2
        add(w, o + at - 0.4, 0.3)

# Bajo
bass = np.zeros(N)
for k, b in enumerate(np.arange(0, TOT, BEAT / 2)):
    root = prog[int((b % LOOP) // 2) % 4][0]
    t = ta(BEAT / 2)
    f = note(root - 12 + (12 if k % 4 == 3 else 0))
    s = filt(saw(f, t) + 0.5 * saw(f * 1.005, t), 'low', 700) * np.minimum(t / 0.004, 1) * np.exp(-t / 0.18)
    i = int(round(b * SR))
    bass[i:i + len(s)] += s[: N - i]
bass = np.tanh(bass * 1.5) * sc * 0.5
L += bass
R += bass

# Pad (acordes por compás, con cola que cruza al siguiente)
for bar in range(int(TOT // 2)):
    b0 = bar * 2
    chord = prog[bar % 4][1]
    t = ta(2.4)
    sl = sum(saw(note(m) * 0.997, t) for m in chord)
    sr = sum(saw(note(m) * 1.003, t) for m in chord)
    e = np.minimum(t / 0.3, 1) * np.clip((2.4 - t) / 0.4, 0, 1)
    i = int(round(b0 * SR))
    n = min(len(t), N - i)
    L[i:i + n] += (filt(sl, 'low', 1400) * e * 0.055)[:n] * sc[i:i + n]
    R[i:i + n] += (filt(sr, 'low', 1400) * e * 0.055)[:n] * sc[i:i + n]

# Arpegio con delay
arp = np.zeros(N)
pent = [0, 3, 5, 7, 10, 12, 15, 17]
pat = [0, 2, 4, 5, 7, 5, 4, 2, 0, 3, 4, 6, 7, 6, 3, 1]
for k, b in enumerate(np.arange(0, TOT, BEAT / 4)):
    m = prog[int((b % LOOP) // 2) % 4][0] + 24 + pent[pat[k % 16]]
    t = ta(BEAT / 4)
    s = np.sign(np.sin(2 * np.pi * note(m) * t)) * 0.5 + saw(note(m) * 2, t) * 0.3
    s = filt(s, 'low', 3200) * np.minimum(t / 0.002, 1) * np.exp(-t / 0.06)
    i = int(round(b * SR))
    arp[i:i + len(s)] += s[: N - i]
# El arpegio sube y baja de intensidad con un ciclo por loop
arp *= 0.6 + 0.4 * np.sin(2 * np.pi * np.arange(N) / SR / LOOP - np.pi / 2) ** 2
dl = int(BEAT * 0.75 * SR)
L += arp * 0.1
L[2 * dl:] += arp[:-2 * dl] * 0.03
R[dl:] += arp[:-dl] * 0.06
R += arp * 0.05

# Glitches (stutter) a los 6 y 14 s
for rep in range(2):
    for at in (6, 14):
        i = int((rep * LOOP + at) * SR)
        n = int(0.22 * SR)
        for ch in (L, R):
            g = ch[i:i + int(0.03 * SR)].copy()
            ch[i:i + n] = np.round(np.tile(g, n // len(g) + 1)[:n] * 8) / 8 * 0.9

# Segunda vuelta = loop perfecto
s0 = int(LOOP * SR)
L, R = L[s0:], R[s0:]
mx = max(np.abs(L).max(), np.abs(R).max())
L = np.tanh(L / mx * 1.4) / np.tanh(1.4) * 0.95
R = np.tanh(R / mx * 1.4) / np.tanh(1.4) * 0.95
out = (np.stack([L, R], 1) * 32767).astype('<i2')
with wave.open('tv-loop-soundtrack.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(out.tobytes())
print('ok', len(out) / SR, 's')
