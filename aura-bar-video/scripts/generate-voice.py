#!/usr/bin/env python3
"""
Genera la locución en off (una pista por escena), sus duraciones y el tiempo de cada palabra.

  npm run voice                              # usa la config de voice-script.json
  VOICE=es-AR-ElenaNeural npm run voice      # cambia la voz sin editar el JSON

Proveedores:
  - "edge"        Voces neuronales argentinas de Microsoft (es-AR-TomasNeural / es-AR-ElenaNeural).
                  Gratis. Requiere: pip install edge-tts
  - "elevenlabs"  Voces ultra realistas. Requiere la variable ELEVENLABS_API_KEY y el voiceId
                  de una voz argentina de la Voice Library (ver voice-script.json).

Salida:
  public/voice/<escena>.mp3
  src/voice-timings.json   ← el video ajusta cada escena a la voz y sincroniza animaciones con palabras.
"""
import asyncio
import base64
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "voice-script.json").read_text(encoding="utf-8"))
OUT = ROOT / "public" / "voice"
OUT.mkdir(parents=True, exist_ok=True)
provider = os.environ.get("VOICE_PROVIDER", CFG.get("provider", "edge"))
voice = os.environ.get("VOICE", CFG.get("voice", "es-AR-TomasNeural"))


def duration(path: Path) -> float:
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True,
    )
    return float(r.stdout.strip())


def trim(path: Path, start: float):
    """Recorta `start` segundos al inicio y el silencio final, para que la voz entre justo a tiempo."""
    tmp = path.with_suffix(".tmp.mp3")
    f = "areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{start:.3f}", "-i", str(path),
                    "-af", f, "-ar", "44100", "-b:a", "192k", str(tmp)], check=True)
    tmp.replace(path)


async def edge(text: str, path: Path):
    """Sintetiza con edge-tts. Devuelve [{w, t}] con el inicio de cada palabra en segundos."""
    # Detrás de un proxy corporativo, usar su bundle de certificados si está definido.
    if os.environ.get("SSL_CERT_FILE"):
        import certifi
        certifi.where = lambda: os.environ["SSL_CERT_FILE"]
    import edge_tts

    c = edge_tts.Communicate(text, voice, rate=CFG.get("rate", "+0%"), pitch=CFG.get("pitch", "+0Hz"),
                             boundary="WordBoundary")
    words = []
    with open(path, "wb") as f:
        async for chunk in c.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({"w": chunk["text"], "t": chunk["offset"] / 1e7})
    return words


def elevenlabs(text: str, path: Path):
    """Sintetiza con ElevenLabs (endpoint con timestamps). Devuelve [{w, t}]."""
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key:
        sys.exit("Falta la variable ELEVENLABS_API_KEY")
    e = CFG["elevenlabs"]
    body = json.dumps({
        "text": text,
        "model_id": e["model"],
        "voice_settings": {"stability": e["stability"], "similarity_boost": e["similarity"],
                           "style": e["style"], "use_speaker_boost": True},
    }).encode()
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{e['voiceId']}/with-timestamps"
        "?output_format=mp3_44100_192",
        data=body, headers={"xi-api-key": key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req) as r:
        data = json.loads(r.read())
    path.write_bytes(base64.b64decode(data["audio_base64"]))
    # Reconstruir palabras a partir de los tiempos por carácter.
    al = data.get("alignment") or {}
    words, cur, t0 = [], "", None
    for ch, t in zip(al.get("characters", []), al.get("character_start_times_seconds", [])):
        if ch.isspace():
            if cur:
                words.append({"w": cur, "t": t0})
            cur, t0 = "", None
        else:
            if not cur:
                t0 = t
            cur += ch
    if cur:
        words.append({"w": cur, "t": t0})
    return words


async def main():
    timings = {}
    for scene, text in CFG["scenes"].items():
        path = OUT / f"{scene}.mp3"
        print(f"→ {scene}: {text}")
        words = elevenlabs(text, path) if provider == "elevenlabs" else await edge(text, path)
        start = max(0.0, words[0]["t"] - 0.04) if words else 0.0
        trim(path, start)
        timings[scene] = {
            "duration": round(duration(path), 3),
            "words": [{"w": w["w"], "t": round(max(0.0, w["t"] - start), 3)} for w in words],
        }
        print(f"  {timings[scene]['duration']} s, {len(words)} palabras")
    (ROOT / "src" / "voice-timings.json").write_text(
        json.dumps({"provider": provider, "voice": voice, "scenes": timings}, ensure_ascii=False, indent=1)
        + "\n", encoding="utf-8")
    print("Listo: public/voice/*.mp3 y src/voice-timings.json")


asyncio.run(main())
