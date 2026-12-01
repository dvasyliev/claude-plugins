"""Puts the soundtrack on the silent render: the music plus a sound at each cue of cues.json.

Usage (from the video folder): python3 sound/mix.py silent.mp4 promo.mp4
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
SOUNDS = {"swish": 2.0, "click": 0.35, "pop": 0.3}  # file name → volume


def filter_graph(cues: list[tuple[str, float]], length: float) -> str:
    """Input 0 is the video, 1 the music, then one input per sound in SOUNDS order."""
    parts = [f"[1:a]volume=0.5,afade=t=in:d=0.6,afade=t=out:st={length - 2.8}:d=2.8,atrim=0:{length}[m]"]
    labels: list[str] = []
    for i, (name, volume) in enumerate(SOUNDS.items(), start=2):
        times = [t for kind, t in cues if kind == name]
        if not times:
            continue
        parts.append(f"[{i}:a]volume={volume},asplit={len(times)}" + "".join(f"[{name}{j}]" for j in range(len(times))))
        for j, t in enumerate(times):
            ms = int(t * 1000)
            parts.append(f"[{name}{j}]adelay={ms}|{ms}[{name}d{j}]")
            labels.append(f"[{name}d{j}]")
    parts.append(f"[m]{''.join(labels)}amix=inputs={len(labels) + 1}:normalize=0,alimiter=limit=0.9[a]")
    return ";".join(parts)


def duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True,
        capture_output=True,
        text=True,
    )
    return float(out.stdout)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("video")
    parser.add_argument("out")
    args = parser.parse_args()
    data = json.loads((HERE / "cues.json").read_text())
    length = data["length"]
    music = HERE / "music.mp3"
    have = duration(music)
    if have < length:
        sys.exit(f"music is {have:.0f} s, the video needs {length:.0f} s")
    inputs = ["-i", args.video, "-i", str(music)]
    for name in SOUNDS:
        inputs += ["-i", str(HERE / f"{name}.mp3")]
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", filter_graph(data["cues"], length)]
        + ["-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", str(length), args.out],
        check=True,
        timeout=300,
    )


if __name__ == "__main__":
    main()
