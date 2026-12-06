"""Prepare private, display-only lyrics from already aligned Atlas review files."""

import argparse
import json
import re
from pathlib import Path
from tempfile import NamedTemporaryFile

from measure_lyrics import (
    EMBED_COUNTER, EMBED_LABEL, RECOMMENDATION_INLINE, RECOMMENDATION_LINE,
    RECOMMENDATION_LIST, TICKET_PROMO, UPCOMING_SHOWS,
)

SITE = Path(__file__).resolve().parents[2] / "atlas"


def clean_segments(parts):
    # Match on the whole transcript so an ad split across two segments is removed
    # on both sides. Mask in place to retain the model's original boundaries.
    texts = [part["text"] for part in parts]
    raw = " ".join(texts)
    ranges = []
    for pattern in (TICKET_PROMO, UPCOMING_SHOWS, RECOMMENDATION_LIST, RECOMMENDATION_LINE, EMBED_COUNTER):
        ranges.extend(m.span() for m in pattern.finditer(raw))
    footer = EMBED_LABEL.search(raw)
    if ranges or (footer and RECOMMENDATION_INLINE.search(raw)):
        ranges.extend(m.span() for m in RECOMMENDATION_INLINE.finditer(raw))
        if footer:
            ranges.append(footer.span())
    # A standalone recommendation line may sit at a segment boundary.
    offset = 0
    for original in texts:
        for m in RECOMMENDATION_LINE.finditer(original):
            ranges.append((offset + m.start(), offset + m.end()))
        offset += len(original) + 1
    # Genius also glues this exact navigation label directly to the next lyric.
    for m in re.finditer(r"You might also like(?=[A-Z\[(]|$)", raw):
        ranges.append(m.span())
    if not ranges:
        return
    chars = list(raw)
    for start, end in ranges:
        chars[start:end] = " " * (end - start)
    cleaned = "".join(chars)
    start = 0
    for part, original in zip(parts, texts):
        end = start + len(original)
        if cleaned[start:end] != original:
            part["text"] = re.sub(r"[ \t]{2,}", " ", cleaned[start:end]).strip()
        start = end + 1


def write_json(path, value):
    with NamedTemporaryFile("w", dir=path.parent, delete=False, encoding="utf-8") as tmp:
        json.dump(value, tmp, ensure_ascii=False, separators=(",", ":"))
        tmp.write("\n")
    Path(tmp.name).replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Verified atlas/local directory")
    args = parser.parse_args()
    out = SITE / "local"
    if out.resolve() == args.source.resolve():
        parser.error("Choose a separate source directory to preserve the original transcripts.")
    data = json.loads((SITE / "data/atlas.json").read_text())
    files = {p.stem: p for p in (args.source / "lyrics").glob("*.json")}
    curated = json.loads((args.source / "lyric-fixtures.json").read_text())["songs"]
    library = {}
    for song in data["songs"]:
        sid, ends = song["id"], song.get("x", [])
        if not ends or (sid not in files and sid not in curated):
            continue
        fixture = curated[sid] if sid in curated else json.loads(files[sid].read_text())
        parts = fixture["segments"]
        if len(parts) != len(ends) or any(
            abs(part["start"] - start / 1000) > .0011 or abs(part["end"] - end / 1000) > .0011
            for part, start, end in zip(parts, [0, *ends[:-1]], ends)
        ):
            continue
        clean_segments(parts)
        library[sid] = fixture

    if not library:
        parser.error("No aligned transcripts found.")
    out.mkdir(mode=0o700, exist_ok=True)
    (out / ".gitignore").write_text("*\n")
    (out / "lyrics").mkdir(mode=0o700, exist_ok=True)
    for sid, fixture in library.items():
        write_json(out / "lyrics" / f"{sid}.json", fixture)
    # Only present IDs may be fetched, including when an older file is still on disk.
    write_json(out / "lyric-fixtures.json", {"ids": sorted(library), "songs": {}})
    write_json(out / "lyric-review.json", {"songs": library})
    readable = sum(bool(part["text"].strip()) for f in library.values() for part in f["segments"])
    print(f"{len(library):,} lyric files, {readable:,} readable segments. Private review in {out}")


if __name__ == "__main__":
    main()
