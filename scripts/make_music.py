"""Builds the garden music: harp ("Whistle song") with quiet whistling ("Laketon Rd 2").

Usage: python scripts/make_music.py FOLDER_WITH_RECORDINGS OUT.m4a
Needs ffmpeg, plus: pip install numpy scipy librosa noisereduce pedalboard soundfile
"""
import subprocess, sys, tempfile
from pathlib import Path

import librosa
import noisereduce as nr
import numpy as np
import soundfile as sf
from pedalboard import Pedalboard, Reverb, time_stretch
from scipy.signal import butter, sosfiltfilt

SR = 48000
WHISTLE_DB = -13  # whistle level next to the harp
LOOP_GAP_S = 6  # quiet before it starts again
# harp sections kept, in order (seconds in the recording)
HARP = [(0.78, 24.15), (41.78, 53.50), (95.53, 110.15)]
# whistled phrases: start, end, moment that lands on the harp's third note, semitones for the WHOLE phrase
PHRASES = {"a": (0.60, 3.74, 2.57, -1.05), "b": (3.74, 6.78, 5.73, -1.25)}
# which phrase goes where (harp recording time of that third note)
ACCENTS = [("a", 13.95), ("b", 20.11), ("a", 97.03)]


def load(folder, name, tmp):
    wav = Path(tmp) / f"{name}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{folder}/{name}.m4a", "-ac", "1", "-ar", str(SR), wav], check=True)
    return sf.read(wav)[0]


def band(x, freq, kind):
    return sosfiltfilt(butter(4, freq, kind, fs=SR, output="sos"), x)


def level(x):
    x = x.copy()
    return x / np.percentile(librosa.feature.rms(y=x, frame_length=4096)[0], 95) * 0.12


def fade(x, i, o):
    x, a, b = x.copy(), int(i * SR), int(o * SR)
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def main(folder, out):
    with tempfile.TemporaryDirectory() as tmp:
        harp = level(band(load(folder, "Whistle song", tmp), 120, "high"))
        raw = band(load(folder, "Laketon Rd 2", tmp), [800, 9000], "band")
        room = raw[int(30.6 * SR):int(32.1 * SR)]  # nobody whistling: just the room
        whistle = level(nr.reduce_noise(y=raw, sr=SR, y_noise=room, stationary=True, prop_decrease=0.85))

        total = sum(b - a for a, b in HARP)
        mix, t, starts = np.zeros(int((total + LOOP_GAP_S) * SR)), 0.0, []
        for a, b in HARP:
            x = fade(harp[int((a - 0.02) * SR):int((b + 0.03) * SR)], 0.03, 1.8 if (a, b) == HARP[-1] else 0.05)
            i = int(t * SR)
            mix[i:i + len(x)] += x
            starts.append((a, b, t + 0.02))
            t += b - a
        for name, at in ACCENTS:
            a, b, hit, semis = PHRASES[name]
            x = whistle[int(a * SR):int(b * SR)].astype(np.float32)
            x = time_stretch(x[None], SR, 1.0, semis)[0].astype(float)
            x = fade(x, 0.08, 0.3) * 10 ** (WHISTLE_DB / 20)
            base = next(o + at - s for s, e, o in starts if s <= at < e)
            i = int((base - (hit - a)) * SR)
            mix[i:i + len(x)] += x
        stereo = np.stack([mix, mix]).astype(np.float32)
        stereo = Pedalboard([Reverb(room_size=0.5, damping=0.6, wet_level=0.14, dry_level=0.9, width=0.9)])(stereo, SR)
        wav = Path(tmp) / "mix.wav"
        sf.write(wav, stereo.T, SR)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-af", f"loudnorm=I=-20:TP=-3:LRA=20,aresample={SR}",
                        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out], check=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
