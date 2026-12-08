"""Export aligned segments from the public lyrics CSV. The review file supplies boundaries."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "atlas/data/reader-lyrics"


def align(text, parts):
    # Ignore whitespace when finding passages; retain the original transcript's line breaks.
    positions = [i for i, char in enumerate(text) if not char.isspace()]
    compact = "".join(text[i] for i in positions)
    cursor = 0
    segments = []
    for part in parts:
        needle = "".join(part["text"].split())
        matched = ""
        if needle:
            start = compact.find(needle, cursor)
            if start < 0:
                return None
            cursor = start + len(needle)
            matched = text[positions[start]:positions[cursor - 1] + 1]
            # Restore verified display line breaks in transcripts supplied as a single line.
            if "\n" not in matched and "\n" in part["text"]:
                lines = []
                at = 0
                for line in part["text"].splitlines():
                    count = len("".join(line.split()))
                    if count:
                        lines.append(text[positions[start + at]:positions[start + at + count - 1] + 1])
                    at += count
                matched = "\n".join(lines)
        segments.append({"start": part["start"], "end": part["end"], "text": matched})
    return segments


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("review", type=Path)
    review = json.loads(parser.parse_args().review.read_text())["songs"]
    published = json.loads((ROOT / "atlas/data/atlas.json").read_text())["songs"]
    ends = {s["id"]: s["x"] for s in published if "x" in s}
    shards = defaultdict(dict)
    with (ROOT / "billboard-year-end/data/lyrics.csv").open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            sid = row["song_id"]
            if sid not in review or not row["lyrics"]:
                continue
            parts = review[sid]["segments"]
            boundaries = ends.get(sid, [])
            if len(parts) != len(boundaries) or any(
                abs(p["start"] - a / 1000) > .0011 or abs(p["end"] - b / 1000) > .0011
                for p, a, b in zip(parts, [0, *boundaries], boundaries)
            ):
                continue
            segments = align(row["lyrics"], parts)
            if segments and any(p["text"] for p in segments):
                shards[sid[2:4]][sid] = {"source": {"name": "Hit Atlas matched lyric transcript", "url": row["source_url"]}, "segments": segments}
    OUT.mkdir(exist_ok=True)
    for i in range(256):
        key = f"{i:02x}"
        (OUT / f"{key}.json").write_text(json.dumps(shards[key], ensure_ascii=False, separators=(",", ":"))+"\n")
    print("Aligned songs:", sum(map(len, shards.values())))


if __name__ == "__main__":
    main()
