#!/usr/bin/env python3
"""
Sintetiza (sin samples externos, 100 % libre de derechos) la música de fondo y los efectos:

  public/audio/music.wav     cama musical "lounge festiva" (~40 s, se recorta en el video)
  public/audio/clink.wav     choque de copas
  public/audio/whoosh.wav    barrido para transiciones
  public/audio/shimmer.wav   brillo/campanitas (precio, CTA)
  public/audio/impact.wav    golpe grave suave (remate del precio)
  public/audio/neon.wav      zumbido/chispazo de neón al encenderse el logo

  npm run sfx

Para usar tu propia música, reemplazá public/audio/music.wav (o cambiá MUSIC_FILE en src/audio.ts).
Requiere: numpy
"""
from pathlib import Path
import wave

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "public" / "audio"
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(7)


def save(name: str, x: np.ndarray, peak=0.89):
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    data = (x * 32767).astype(np.int16)
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())
    print("✓", name, f"{len(x) / SR:.2f}s")


def t_axis(sec):
    return np.arange(int(sec * SR)) / SR


def fft_convolve(x, ir):
    n = len(x) + len(ir) - 1
    nfft = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(ir, nfft), nfft)[:n]


def reverb_ir(sec=2.2, decay=3.2, seed=1):
    r = np.random.default_rng(seed)
    t = t_axis(sec)
    ir = r.standard_normal(len(t)) * np.exp(-decay * t)
    # oscurecer las colas (lowpass simple acumulativo)
    ir = lowpass(ir, 5500)
    ir[0] = 1.0
    return ir / np.max(np.abs(ir))


def reverb(x, wet=0.25, sec=2.2, decay=3.2):
    l = fft_convolve(x, reverb_ir(sec, decay, 1))[: len(x)]
    r = fft_convolve(x, reverb_ir(sec, decay, 2))[: len(x)]
    norm = np.max(np.abs(l)) + 1e-9
    dry = x / (np.max(np.abs(x)) + 1e-9)
    return np.stack([dry * (1 - wet) + l / norm * wet, dry * (1 - wet) + r / norm * wet], axis=1)


def lowpass(x, cutoff):
    """Lowpass de un polo (cutoff fijo o array por muestra), vía FFT si es fijo."""
    if np.isscalar(cutoff):
        X = np.fft.rfft(x)
        f = np.fft.rfftfreq(len(x), 1 / SR)
        X *= 1 / np.sqrt(1 + (f / cutoff) ** 4)
        return np.fft.irfft(X, len(x))
    y = np.zeros_like(x)
    a = 1 - np.exp(-2 * np.pi * np.asarray(cutoff) / SR)
    acc = 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc)
        y[i] = acc
    return y


def adsr(n, a=0.01, d=0.2, s=0.6, r=0.3):
    env = np.ones(n) * s
    na, nd, nr = int(a * SR), int(d * SR), int(r * SR)
    env[:na] = np.linspace(0, 1, na)
    env[na:na + nd] = np.linspace(1, s, len(env[na:na + nd]))
    if nr:
        env[-nr:] *= np.linspace(1, 0, nr)
    return env


def note(freq, sec, kind="ep", vel=1.0):
    t = t_axis(sec)
    if kind == "ep":  # piano eléctrico (FM suave)
        mod = np.sin(2 * np.pi * freq * 2 * t) * 1.2 * np.exp(-3 * t)
        x = np.sin(2 * np.pi * freq * t + mod) * np.exp(-1.6 * t)
        x += 0.25 * np.sin(2 * np.pi * freq * 4 * t) * np.exp(-6 * t)
    elif kind == "pad":
        x = sum(np.sin(2 * np.pi * freq * d * t + rng.uniform(0, 6)) for d in (0.997, 1.0, 1.004))
        x += 0.3 * np.sin(2 * np.pi * freq * 2 * t)
        x *= adsr(len(t), 0.6, 0.5, 0.8, 0.8)
    elif kind == "bass":
        x = np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * freq * 2 * t)
        x *= adsr(len(t), 0.01, 0.3, 0.7, 0.1)
    elif kind == "bell":
        x = (np.sin(2 * np.pi * freq * t) + 0.4 * np.sin(2 * np.pi * freq * 2.76 * t)
             + 0.2 * np.sin(2 * np.pi * freq * 5.4 * t)) * np.exp(-3.5 * t)
    return x * vel


def mtof(m):
    return 440 * 2 ** ((m - 69) / 12)


def place(buf, x, at):
    i = int(at * SR)
    j = min(len(buf), i + len(x))
    buf[i:j] += x[: j - i]


# ───────────────────────── MÚSICA ─────────────────────────
def music(total=40.0, bpm=104):
    beat = 60 / bpm
    bar = beat * 4
    keys = np.zeros(int(total * SR) + SR * 3)
    pads = np.zeros_like(keys)
    bass = np.zeros_like(keys)
    drums = np.zeros_like(keys)
    bells = np.zeros_like(keys)
    # Progresión festiva en Re: Dmaj9 – Bm9 – Gmaj9 – A6/9
    prog = [
        (50, [62, 66, 69, 73, 76]),
        (47, [62, 66, 69, 71, 74]),
        (43, [62, 66, 67, 71, 74]),
        (45, [61, 64, 66, 69, 71]),
    ]
    n_bars = int(total / bar) + 1
    for b in range(n_bars):
        root, chord = prog[b % 4]
        t0 = b * bar
        # pad sostenido
        for m in chord[:4]:
            place(pads, note(mtof(m), bar + 0.6, "pad", 0.16), t0)
        # piano eléctrico sincopado
        for k, off in enumerate([0, 1.5, 2.5, 3.5]):
            voicing = chord if k % 2 == 0 else chord[1:]
            for m in voicing:
                place(keys, note(mtof(m), 1.6, "ep", 0.22 if k == 0 else 0.15), t0 + off * beat)
        # bajo
        for off, m in [(0, root), (1.5, root), (2.5, root + 7), (3.5, root + 12)]:
            place(bass, note(mtof(m - 12 + 12), beat * 0.9, "bass", 0.55), t0 + off * beat)
        # batería suave (después de la intro)
        if b >= 1:
            for q in range(4):
                tq = t0 + q * beat
                kt = t_axis(0.35)
                kick = np.sin(2 * np.pi * (50 + 90 * np.exp(-25 * kt)) * kt) * np.exp(-9 * kt)
                place(drums, kick * 0.9, tq)
                for e in (0.5,):
                    hh = rng.standard_normal(int(0.06 * SR))
                    hh = hh - lowpass(hh, 7000)
                    place(drums, hh * np.exp(-60 * t_axis(0.06)) * 0.22, tq + e * beat)
                if q in (1, 3):  # palmas/snap suaves
                    cl = rng.standard_normal(int(0.18 * SR))
                    cl = lowpass(cl, 3800) - lowpass(cl, 900)
                    place(drums, cl * np.exp(-22 * t_axis(0.18)) * 0.5, tq)
        # campanitas festivas cada 2 compases
        if b % 2 == 1:
            for i, m in enumerate([chord[-1] + 12, chord[-2] + 12, chord[-3] + 12, chord[-1] + 24]):
                place(bells, note(mtof(m), 1.5, "bell", 0.07), t0 + 2 * beat + i * beat / 4)
    mix_mono = keys * 0.9 + pads * 0.7 + bass * 0.55 + drums * 0.55 + bells
    mix = reverb(mix_mono[: int(total * SR)], wet=0.22)
    # leve ancho estéreo de las campanitas y teclas
    shift = int(0.012 * SR)
    mix[shift:, 1] = mix[shift:, 1] * 0.85 + mix[:-shift, 1] * 0.15
    fade = int(1.5 * SR)
    mix[:fade] *= np.linspace(0, 1, fade)[:, None]
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
    save("music.wav", mix, 0.8)


# ───────────────────────── EFECTOS ─────────────────────────
def clink():
    out = np.zeros(int(1.8 * SR))
    for at, vel in [(0.0, 1.0), (0.045, 0.35)]:
        t = t_axis(1.6)
        x = np.zeros_like(t)
        for f, d, a in [(2380, 2.2, 1), (3912, 3.0, 0.7), (5530, 4.5, 0.45), (7290, 6, 0.3), (1610, 2.6, 0.25)]:
            x += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-d * t)
        click = rng.standard_normal(int(0.004 * SR)) * 0.6
        x[: len(click)] += click
        place(out, x * vel, at)
    save("clink.wav", reverb(out, 0.3, 1.6, 3.5), 0.8)


def whoosh(sec=0.9):
    t = t_axis(sec)
    n = rng.standard_normal(len(t))
    env = np.sin(np.pi * np.clip(t / sec, 0, 1)) ** 2
    cutoff = 400 + 5200 * env
    x = lowpass(n, cutoff) - lowpass(n, cutoff * 0.25) * 0.7
    x *= env
    pan = np.linspace(-0.8, 0.8, len(t))
    save("whoosh.wav", np.stack([x * (1 - pan) / 2, x * (1 + pan) / 2], 1), 0.6)


def shimmer():
    out = np.zeros(int(2.4 * SR))
    for i, m in enumerate([86, 90, 93, 98, 102, 105]):
        place(out, note(mtof(m), 1.6, "bell", 1 - i * 0.08), i * 0.06)
    sparkle = rng.standard_normal(len(out))
    sparkle = (sparkle - lowpass(sparkle, 8000)) * np.exp(-3 * t_axis(2.4)) * 0.15
    save("shimmer.wav", reverb(out + sparkle, 0.4, 2.2, 2.5), 0.7)


def impact():
    t = t_axis(1.4)
    f = 42 + 60 * np.exp(-14 * t)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-3.2 * t)
    n = lowpass(rng.standard_normal(len(t)), 1800) * np.exp(-14 * t) * 0.6
    save("impact.wav", reverb(x + n, 0.25, 1.8, 3), 0.85)


def neon():
    t = t_axis(1.0)
    hum = (np.sign(np.sin(2 * np.pi * 120 * t)) * 0.3 + np.sin(2 * np.pi * 240 * t) * 0.5)
    hum = lowpass(hum, 2500)
    gate = np.zeros_like(t)
    for a, b in [(0, 0.08), (0.14, 0.22), (0.27, 1.0)]:
        gate[int(a * SR): int(b * SR)] = 1
    gate = lowpass(gate, 60)
    zap = rng.standard_normal(len(t)) * np.exp(-40 * t) * 0.8
    tail = np.ones_like(t)
    tail[int(0.5 * SR):] = np.linspace(1, 0, len(t) - int(0.5 * SR))
    save("neon.wav", (hum * gate * 0.5 + zap) * tail, 0.5)


if __name__ == "__main__":
    music()
    clink()
    whoosh()
    shimmer()
    impact()
    neon()
