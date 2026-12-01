# Missing lyrics audit

Base commit `9a8047decafd0d6c2dd1022464367113a687e26c`. The CSV covers all 152 distinct non-usable IDs and 155 chart appearances. Counts in the release are 42 missing, 42 unverified, 44 instrumental and 24 compound. The 2026 chart is a year-to-date estimate.

## Findings

Among the 84 missing or unverified IDs, 15 have evidence for an instrumental recording, one is a double A-side, one has an existing transcript under another ID, three have an identified artist release pending permission and 64 have candidate sources requiring further review. The existing 44 instrumental and 24 compound rows retain their project classification. Source pages are research leads. A chart credit, catalog date, lyric-viewing page or search match does not establish a right to republish a transcript. Specific edition, edit or lyric alignment may still need confirmation. Historical candidates in the original_candidate_url column are retained to document earlier checks, including false matches. The chart_source column gives the source of the first listed appearance.

The 2025 and 2026 entries for Golden share ISRC QZ8BZ2513510, Spotify track 5Cp75TUMrHF6c8xbhdligS and ReccoBeats recording 928a98cb-3bde-4781-8500-89e194589ea7. The extension source contains an empty 2025 row and a 1,458-character 2026 transcript linked to LRCLIB record 24529705. The song dialog now shows both appearances and an external lyrics link. Chart ranks, song IDs, keyword denominators and per-year emotion annotations remain tied to the original rows. No full lyrics are added.

The public dialog loads segment metadata. It displays text only when a local lyric fixture aligns to segment positions. Public segment metadata alone is insufficient to recover a transcript. Two 2024 rows, Lovin on Me and Million Dollar Baby, have 14 and 9 pilot-reused annotation segments respectively despite unavailable extension transcripts.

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
