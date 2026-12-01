"""Take the breath off both ends of a sentence cut.

  python edges.py <list.json>        [{"in": "<cut>.wav", "out": "<cut>.edge.wav"}, ...]

split.py cuts a sentence a little wide of its first and last word, so the
breath a clone takes before it speaks, or after it stops, rides in on the cut
(measured on scene 13: a lump 35 to 45 dB under the voice, a short silence
away from the words). jwize 2026-11-28: "remove the breath before or after
sentences altogether". Walking outward from the spoken body, the first
silence of DIP seconds ends the sentence; what lies past it is silenced when
it never rises above BREATH (a breath), and kept when it does (a word).
The pause between sentences is then reclone.cjs's own clean silence.
"""
import json
import sys

import numpy as np
import soundfile as sf

FRAME, HOP = 0.02, 0.01
BODY, FLOOR, BREATH = -30.0, -50.0, -33.0   # dB under the cut's loudest frame
DIP, KEEP, RAMP = 0.06, 0.015, 0.01         # seconds


def quiet_edges(y, sr):
    n, hop = int(FRAME * sr), int(HOP * sr)
    if len(y) < 4 * n:
        return y, 0
    mono = y if y.ndim == 1 else y.mean(axis=1)
    db = np.array([20 * np.log10(np.sqrt(np.mean(mono[i:i + n] ** 2)) + 1e-9) for i in range(0, len(mono) - n, hop)])
    db -= db.max()
    loud = np.where(db >= BODY)[0]
    dip = max(1, round(DIP / HOP))

    def edge(start, step):
        """The last frame of the sentence going outward from `start`, or None when nothing is cut."""
        i, last, quiet = start, start, 0
        while 0 <= i < len(db):
            if db[i] < FLOOR:
                quiet += 1
                if quiet >= dip:
                    rest = db[i::step]
                    if rest.max() < BREATH:
                        return last
                    quiet = 0                      # a word lies past this silence: keep walking
            else:
                quiet, last = 0, i
            i += step
        return None

    gain, cut, ramp, keep = np.ones(len(mono), dtype=np.float32), 0, int(RAMP * sr), int(KEEP * sr)
    head, tail = edge(loud[0], -1), edge(loud[-1], 1)
    if head is not None:
        a = max(0, head * hop - keep)
        if a > ramp:
            gain[:a - ramp] = 0
            gain[a - ramp:a] = np.linspace(0, 1, ramp)
            cut += 1
    if tail is not None:
        b = min(len(mono), tail * hop + n + keep)
        if len(mono) - b > ramp:
            gain[b:b + ramp] = np.linspace(1, 0, ramp)
            gain[b + ramp:] = 0
            cut += 1
    return (y * (gain if y.ndim == 1 else gain[:, None])).astype(y.dtype), cut


if __name__ == "__main__":
    jobs, cut = json.load(open(sys.argv[1], encoding="utf-8")), 0
    for job in jobs:
        y, sr = sf.read(job["in"], dtype="float32")
        y, c = quiet_edges(y, sr)
        cut += c
        sf.write(job["out"], y, sr)
    print(f"edges: {len(jobs)} sentence(s), {cut} end(s) silenced", flush=True)
