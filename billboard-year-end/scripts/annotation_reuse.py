"""Validate explicit emotion reuse between chart IDs for the same recording."""

from collections import defaultdict


def recording_reuse(mappings, segments, audio):
    """Return destination to source IDs after validating recording evidence."""
    recordings = defaultdict(set)
    for row in audio:
        if row["status"] == "matched":
            recordings[row["song_id"]].add(
                (row["isrc"], row["spotify_url"], row["reccobeats_id"])
            )

    reuse = {}
    for row in mappings:
        destination = row["song_id"]
        source = row["annotation_song_id"]
        if destination in reuse or destination in segments or source not in segments:
            raise ValueError(f"Invalid annotation reuse from {source} to {destination}")
        source_matches = recordings[source]
        if len(source_matches) != 1 or recordings[destination] != source_matches:
            raise ValueError(f"Recording evidence differs for {destination} and {source}")
        isrc, spotify, reccobeats_id = next(iter(source_matches))
        if not (isrc and spotify and reccobeats_id) or isrc != row["isrc"]:
            raise ValueError(f"Incomplete recording evidence for {destination} and {source}")
        reuse[destination] = source
    return reuse
