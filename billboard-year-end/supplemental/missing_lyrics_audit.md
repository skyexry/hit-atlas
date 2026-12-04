# Missing lyrics audit

Base commit `9a8047decafd0d6c2dd1022464367113a687e26c`. The CSV covers all 152 distinct non-usable IDs and 155 chart appearances. Counts in the release are 42 missing, 42 unverified, 44 instrumental and 24 compound. The 2026 chart is a year-to-date estimate.

## Findings

Among the 84 missing or unverified IDs, 15 have evidence for an instrumental recording, one is a double A-side, one has an existing transcript under another ID, three have an identified artist release pending permission and 64 have candidate sources requiring further review. The existing 44 instrumental and 24 compound rows retain their project classification. Source pages are research leads. A chart credit, catalog date, lyric-viewing page or search match does not establish a right to republish a transcript. Specific edition, edit or lyric alignment may still need confirmation. Historical candidates in the original_candidate_url column are retained to document earlier checks, including false matches. The chart_source column gives the source of the first listed appearance.

The 2025 and 2026 entries for Golden share ISRC QZ8BZ2513510, Spotify track 5Cp75TUMrHF6c8xbhdligS and ReccoBeats recording 928a98cb-3bde-4781-8500-89e194589ea7. The extension source contains an empty 2025 row and a 1,458-character 2026 transcript linked to LRCLIB record 24529705. The song dialog now shows both appearances and an external lyrics link. Chart ranks, song IDs, keyword denominators and per-year emotion annotations remain tied to the original rows. No full lyrics are added.

The public dialog loads segment metadata. It displays text only when a local lyric fixture aligns to segment positions. Public segment metadata alone is insufficient to recover a transcript. Two 2024 rows, Lovin on Me and Million Dollar Baby, have 14 and 9 pilot-reused annotation segments respectively despite unavailable extension transcripts.

## Verified emotion reuse for Golden

The emotion build now uses [recording_reuse.csv](../data/emotion/recording_reuse.csv) to resolve the 2025 chart ID to the 10 segments already annotated under the 2026 ID. Both chart rows and their original core-lyrics statuses are retained. The 2025 emotion coverage rises from 91 to 92 entries, with Joy at 22.66% and Love at 21.83%. The multi-year audio view groups these appearances as one recording. The audit coverage figures above refer to the original core lyrics snapshot.

## 2024 pilot transcript provenance

The two pilot annotations use the [Melo 2024 CSV at the audited revision](https://github.com/tmelo-uea/billboard-hot100-lyrics/blob/fd81d096e96f5d8c62cb18440f92540b614a876c/billboard-year-end-2024-lyrics.csv). The rank, title and artist match for both entries. Reading the CSV with its original line breaks and running `song_locations` in [score_lyric_sections.py](../scripts/score_lyric_sections.py) reproduces every section number, chunk number, section label, marker, and start and end percentage in both the [pilot table](../data/emotion/top10_2021-2025_segments.csv) and the [full segment table](../data/emotion/segment_emotions.csv).

| 2024 entry | Pilot boundaries reproduced | Matched audio recording in Hit Atlas | Independent transcript check |
| --- | ---: | --- | --- |
| No. 5 · Jack Harlow, “Lovin on Me” · `S_d527a60305d60d9c` | 14 of 14 | [Explicit single, 2:18](https://open.spotify.com/track/00IamJEng3dtyn2tCMpWj6), ISRC `USAT22311371` | LRCLIB record [4634459](https://lrclib.net/api/get/4634459) produces 11 segments with different boundaries. |
| No. 8 · Tommy Richman, “Million Dollar Baby” · `S_425ecd704b6617c4` | 9 of 9 | [Standard single, 2:35](https://open.spotify.com/track/1f2a19aOJiVONnxjRxkucq), ISRC `QM24S2402528`. The [artist's release](https://tommyrichman.bandcamp.com/album/million-dollar-baby) also lists a separate VHS mix. | LRCLIB record [9089046](https://lrclib.net/api/get/9089046) produces 11 segments with different boundaries. |

The Melo CSV contains rank, title, artist and text, with no edition or recording ID. The position match identifies the input that Astra annotated. Verification that the entire text corresponds to the matched audio edition still requires a recording-linked transcript. Keep the existing model annotations and Skye Emotion Scores as pilot evidence. A different transcript needs its own alignment check before it can be shown against these positions. The core lyrics statuses remain `unverified` and `missing`, respectively.

## Recording and classification follow-up

- **Without You / Never Forget You** (`S_8a4446f0b426faee`). The U.S. chart entry represents one two-track Columbia release. Keep it as one chart entry and treat it as compound in the next data revision. The release evidence identifies both tracks separately. Use the album tracks only as separate reference recordings, with the original single edition checked before attaching either transcript. [Catalog and label scans](https://www.mariahcareynetwork.com/music/singles/withoutyou.html) · [Columbia release listing](https://www.allmusic.com/album/release/without-you-mr0000144450) · [Columbia album track list](https://music.apple.com/us/album/music-box/1706160663).
- **Miami Vice Theme** (`S_8d4329f104010da7`). Jan Hammer identifies the original MCA Hot 100 single as an instrumental. This supports changing its current `missing` status to `instrumental` in the next data revision. [Artist biography](https://janhammer.com/biography).
- **Be My Baby** (`S_9fc6ab82415c5a7c`). The Library of Congress identifies the Ronettes' 1963 chart recording as Philles 116. The instrumental on the reverse is a separate track. The recording is identified, with transcript alignment and redistribution permission pending. [National Recording Registry](https://blogs.loc.gov/now-see-hear/2023/08/be-my-baby-at-60/).
- **I Will Remember You** (`S_3733c9880d020a17`). The artist's discography identifies a 1999 live recording on `Mirrorball` as a candidate. Confirm it against the charted single and use a version-specific transcript before changing the status. [Artist discography](https://www.sarahmclachlan.com/discography/mirrorball/).

The audit CSV retains its original classifications as a snapshot. The remaining candidate matches and instrumental proposals require recording-level review. Full-text publication for the rights-pending recordings, including Golden, requires an affirmative redistribution grant.

## Validation

- Joined 6,451 distinct song IDs across songs, metrics, emotion status and atlas song data. Checked all 6,801 chart year/rank/song links against the decoded atlas export, including both entries at rank 100 in 1969.
- Recounted usable entries for each of 68 years against coverage.csv. Coverage stays at 6,299/6,451 song records and 6,646/6,801 chart entries.
- Compared available Spotify track IDs and ISRCs between usable and unavailable IDs. Golden is the only overlapping recording found by those identifiers. Recording identifiers are incomplete across the corpus.
- Rebuilt all 69 keyword periods with the repository's keyword_views function. The serialized output matched published keywords.json blob 93c7037b89fb2bf86fbebd0234f14cd89acb866e.
- JavaScript syntax passed. Exercised the changed dialog logic with the two real Golden entries and two unrelated Handy Man records, verifying link visibility and the other year's rank.
- Downloaded both original lyric tables and verified their Git blob IDs against the pinned commit. The unified lyrics.csv has 6,451 unique rows. Every usable row has nonempty text, a source and positive token count. All 108 missing, unverified and compound rows have empty text. All 44 instrumental rows contain only instrumental markers. Original source and match fields are retained in the audit CSV.
- Historical verifier passed for 65 years, 6,501 entries, 6,196 song units, 2,756 artists and the searchable word indices. Extension verifier passed on 300 entries and 48 weekly charts. The repository LICENSE limits the MIT grant to original visualization and processing code. No affirmative redistribution grant was established for the third-party lyrics in this review.

## Review

Use the per-row verification_result and basis columns to review changes to the source classifications separately. The patch changes the dialog and introduces this audit. It does not write to the release tables or run the emotion annotation pipeline.
