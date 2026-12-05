"""Prepare private on-demand lyric previews from verified local checkpoints."""

import argparse
import csv
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from score_lyric_sections import DATA, song_locations


def read(table):
    with (DATA / f"{table}.csv").open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def fixture_for(row, annotations, checkpoint_path, pilot_sources):
    text = row["lyrics"]
    parts = list(song_locations(row["song_id"], text))
    if checkpoint_path.is_file():
        digest = hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()
        checkpoint = json.loads(checkpoint_path.read_text(encoding="utf-8"))
        if checkpoint["source_sha256"] != digest:
            return None
        alignment = "saved model input"
    elif row["source_url"] and pilot_sources == {("atlas", row["source_url"])}:
        alignment = "pilot source and section boundaries"
    else:
        return None
    positions = [(part[1], part[3], part[6], part[7]) for part in parts]
    published = [
        (int(segment["section"]), int(segment["chunk"]), float(segment["start_pct"]), float(segment["end_pct"]))
        for segment in annotations
    ]
    if positions != published:
        return None

    url = row["source_url"]
    name = (urlsplit(url).hostname or "Atlas").removeprefix("www.")
    flattened = len(text.splitlines()) <= 1
    return {
        "source": {"url": url, "name": name, "flattened": flattened, "alignment": alignment},
        "segments": [
            {
                "start": part[6] / 100,
                "end": part[7] / 100,
                # Chunks from a single original line can contain generated wraps.
                "text": part[9].replace("\n", " ") if part[4] == part[5] else part[9],
            }
            for part in parts
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoints", type=Path, help="Directory of private annotation checkpoints")
    args = parser.parse_args()
    if not args.checkpoints.is_dir():
        parser.error("The checkpoint directory does not exist")

    local = DATA.parents[1] / "atlas" / "local"
    local.mkdir(mode=0o700, exist_ok=True)
    ignore = local / ".gitignore"
    if not ignore.exists():
        ignore.write_text("*\n", encoding="utf-8")

    annotations = defaultdict(list)
    for row in read("emotion/segment_emotions"):
        annotations[row["song_id"]].append(row)

    pilot_sources = defaultdict(set)
    for row in read("emotion/top10_2021-2025_segments"):
        pilot_sources[row["song_id"]].add((row["lyrics_source"], row["lyrics_source_url"]))

    counts = Counter()
    with TemporaryDirectory(dir=local) as temporary:
        staged = Path(temporary) / "lyrics"
        staged.mkdir(mode=0o700)
        for row in read("lyrics"):
            sid = row["song_id"]
            if row["status"] != "usable" or sid not in annotations:
                continue
            checkpoint = args.checkpoints / f"{sid}.json"
            fixture = fixture_for(row, annotations[sid], checkpoint, pilot_sources[sid])
            if fixture is None:
                counts["alignment mismatch"] += 1
                continue
            (staged / f"{sid}.json").write_text(
                json.dumps(fixture, ensure_ascii=False, separators=(",", ":")) + "\n",
                encoding="utf-8",
            )
            counts[fixture["source"]["alignment"]] += 1
        if not (counts["saved model input"] or counts["pilot source and section boundaries"]):
            raise SystemExit("No verified transcripts found. The existing preview was preserved.")
        target = local / "lyrics"
        previous = Path(temporary) / "previous"
        if target.exists():
            target.rename(previous)
        try:
            staged.rename(target)
        except OSError:
            if previous.exists():
                previous.rename(target)
            raise

    print(", ".join(f"{count:,} {key}" for key, count in sorted(counts.items())))


if __name__ == "__main__":
    main()
