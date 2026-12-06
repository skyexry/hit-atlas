# Hit Atlas

**Where did our love go?** For 44 straight years, love led the lyric feelings on Billboard’s Year-End Hot 100. Yet a song can spend its whole chorus asking about love and still sound heartbroken. Hit Atlas lets you follow that tension from a whole decade down to a single groove.

[**▶ Explore Hit Atlas**](https://skyexry.github.io/hit-atlas/atlas/) &nbsp; / &nbsp; [Open the record shelf](https://skyexry.github.io/hit-atlas/atlas/#shelf)

[![A vinyl record with a groove for every Billboard year. As the opening story moves through the decades, different bands of color light up.](assets/hit-atlas-trailer.gif)](https://skyexry.github.io/hit-atlas/atlas/)

## Start with one record

In 1964, the Supremes reached No. 10 on the year-end chart with “Where Did Our Love Go.” Open their record and follow the groove from the outside in. The blue stretches show where Astra tagged the lyrics as sad. Together they cover **73% of the lyric text**. Click a stretch to inspect its annotation.

[![The Supremes’ record, with a predominantly blue groove and a strip showing the lyric segments in order.](assets/record-up-close.jpg)](https://skyexry.github.io/hit-atlas/atlas/?song=S_794507b41f24871d#shelf)

## Five tracks to explore

| Track | What to try |
| --- | --- |
| [01 Lyric feelings](https://skyexry.github.io/hit-atlas/atlas/#heart) | Pick a year on the emotion chart, then open its crate. Which individual records account for the color you see across the year? |
| [02 Lyric words](https://skyexry.github.io/hit-atlas/atlas/?year=1979#word-explorer) | Pick the “love” bubble. Trace how often the word appears, then see which songs repeat it most. |
| [03 Lyrics vs. sound](https://skyexry.github.io/hit-atlas/atlas/#sound) | Listen to “Last Christmas,” then compare it with other hits. Of 155 songs with mostly sad or angry lyrics in the 2021–2026 sample, **64 (41%)** had an upbeat-sounding recording by the audio measure. |
| [04 Artist origins](https://skyexry.github.io/hit-atlas/atlas/?year=1983#artist-map) | In 1983, 28 of the 82 credited artists with a documented origin came from the U.K. Select the U.K. on the map to find those artists and their records. |
| [05 Record shelf](https://skyexry.github.io/hit-atlas/atlas/#shelf) | Search for a song or artist across all years. Open a sleeve to inspect the lyric segments and listen where a recording is available. |

## Behind the grooves

Hit Atlas connects **6,801 chart entries**, **6,451 distinct songs** and **53,950 annotated lyric segments**. It covers the published U.S. Billboard Year-End Hot 100 charts from 1959 through 2025, plus a year-to-date estimate for 2026.

Python scripts bring together chart ranks, lyrics, genre tags, artist origins and matched recordings. Astra annotates the feeling expressed in each lyric segment. ReccoBeats estimates properties of the recording, including *valence*, a measure of how positive the music sounds. The D3.js views let readers compare those two readings and inspect the songs behind an aggregate.

[Data dictionary and coverage](billboard-year-end/data/README.md) &nbsp; / &nbsp; [Lyric annotation method](billboard-year-end/data/emotion/README.md) &nbsp; / &nbsp; [Website source and build notes](atlas/README.md)

## Run locally

From the repository root, serve the included site and data with Python:

```sh
python3 -m http.server 8000
```

Open [Hit Atlas on localhost](http://localhost:8000/atlas/). To regenerate the site data after editing the source tables, run `python3 billboard-year-end/scripts/build_atlas_data.py`.

Created by **Skye Xi and Jiayi Chen**. The team’s original visualization and data-processing code is available under the [MIT License](LICENSE). Third-party datasets, lyrics and recordings retain their respective terms.
