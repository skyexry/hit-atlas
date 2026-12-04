# Where Did Our Love Go? · Hit Atlas story page

A record-sleeve redesign of Hit Atlas built around one finding in the lyric emotion data. Love was the leading feeling on every Year-End chart from 1959 through 2002 (44 charts). Joy led from 2003 through 2017 (15 charts) and peaked at 47.4% in 2011. Since 2018 the lead has never been larger than 3.7 points.

This review build has an opening, five tracks and a closing Data & method section. A left rail lists them on screens 1,100 px and wider, and narrower screens open the same list from a Tracks menu. Both mark the section in view.

- **Opening.** A single record with 68 grooves, one per chart year, running from 1959 at the edge to the 2026 estimate at the label. After a one-sentence introduction, a short scroll story moves the tonearm.
  - Each step takes over when its heading reaches the reading line, and the readout, featured song and optional sound change with it.
  - Hovering over the record, or using the arrow keys on it, previews another year under a "Preview" label. Leaving the record returns to the step's year.
  - Each featured song has one "Open the record" button. Its Spotify links are in the song dialog.
- **Track 01.** Linked views around a selected year:
  - feeling lines with a leader ribbon and a coverage strip;
  - a crate of that year's 100 records, sorted by chart rank or main feeling, where each groove follows one song's lyric segments from the edge to the label;
  - beside the crate, a tall bar of the year's feelings and a genre pie with percentages;
  - at the end of the chapter, a "Genre mix across all years" disclosure. It holds a 100% stack and 14 small multiples in the pie's colors, linked to the same year and genre.
- **Track 02.** *Love is still the word. It's just said less.* "Love" was the most-used word on 59 of the 67 published charts, setting aside common function words. Its rate fell from 13.4 uses per 1,000 words (1959–1999) to 5.1 (2020–2025).
  - Word bubbles for the selected year sit at their exact "songs using the word" value on a doubling axis, and collisions push them only up or down. Size is uses per 1,000 words on one scale for every year. A play button steps through the years.
  - Three aligned trend panels show any word's uses per 1,000 words, the share of songs using it, and median song length for context.
  - Search covers the full cleaned index, which loads when the chapter comes near.
  - The songs behind a word and year preview two rows. The list's heading is a disclosure that shows all of them, and each song opens the shared dialog.
  - Genre keywords set a genre's Distinctive words (TF-IDF) beside its Most used words, for the selected year or all published charts. Selecting a word traces it above.
  - One racial slur that appears in the annual top words is masked on screen and counted in the data.
- **Track 03.** *How American is the American chart?* Three of every four credited artists with a documented origin since 1959 were born or formed in the U.S., and Britain supplied half of the rest.
  - A brushable strip shows each year's share of artists from outside the U.S., with the British part marked. It can count artists or chart entries. Era presets cover the British Invasion, the 1983 peak (51%), "Made in the USA" (1998–2011, under 20% every year), and now.
  - The map draws one vinyl record per origin, sized by distinct artists and nudged apart so none overlap. Origins too small for the basemap (Barbados, the Isle of Man, Singapore, St. Vincent) sit at their coordinates.
  - A treemap shows the selected origin's artists, sized by chart appearances and colored by main chart genre.
  - The artist panel lists the artist's songs as records. Each opens the shared song dialog, which can jump to that year's crate in Track 01.
- **Track 04.** *Do sad songs sound sad?* The chapter opens on "Last Christmas" (Wham!), whose lyrics are 73% sad or angry, yet whose recording scores 0.94 on ReccoBeats valence. From 2021 through the 2026 estimate, 41% of the mostly sad or angry hits (64 of 155) score above 0.5, against 52% of the mostly joyful or loving ones (111 of 212).
  - Two bars compare those shares and recompute when the years change.
  - An exploration chart starts on valence and can switch to energy, danceability, acousticness, tempo or loudness, grouped by main lyric feeling or by genre.
    - "Summary" shows each group's median and middle half (25th to 75th percentile), and shades the range where the highest and lowest groups overlap.
    - "Every song" shows a beeswarm whose dots open their records.
  - Under the chart, a plain-language note reads the strongest of 16 lyric–sound correlations: joy and danceability, r = 0.26 across 461 songs. That is a weak link, accounting for about 7% of the variation, and a button shows danceability in the chart.
  - Two lists of the sharpest exceptions ("Sad words, bright sound" and "Bright words, dark sound") have verified Spotify links.
  - The chapter starts in 2021 because audio is matched for 553 of the 600 entries from then on, and for only a few dozen earlier ones.
- **Track 05.** *Pull any record off the shelf.* All 6,801 entries as 45s. Browse one year at a time with No. 1 first, or search every year by song or artist. Two rows preview, with Show all below. Matched recordings get picture sleeves with cover art. The rest get a printed company sleeve with the song's lyric record peeking out.
- **Song dialog.** Every track opens the same dialog, and it leads with the lyric.
  - The selected segment shows its section name, or "Segment 3 of 12" where the transcript has none. Then come its position, its main emotion and, when a local review file lines up with the annotation, its lines.
  - Full-turn mode selects one rotation of the record instead.
  - An "Annotation details" disclosure holds the secondary labels, the sarcasm flag, Astra's note and where the section name and lines came from.
  - Below come the song's overall feelings, a listening card, and its audio compared with its chart year and genre.
- **Data & method.** The last section gives the coverage counts and one note per chart group, then the references. Each chart's "Method & sources" link lands on its note.

## Run locally

```sh
python3 -m http.server
```

Run this from the repository root, then open <http://localhost:8000/atlas/>. The page loads D3 from `billboard-year-end/site/d3.min.js` and the basemap from `billboard-year-end/site/world.geojson`. It works on GitHub Pages without a build step.

To preview aligned lyric text on localhost, supply the private annotation checkpoints:

```sh
python3 billboard-year-end/scripts/build_local_lyric_fixtures.py /path/to/checkpoints
```

The builder checks the transcript against its saved annotation input and published segment boundaries. For earlier pilot rows, it verifies the recorded transcript source and segment boundaries. It writes one ignored file per verified song under `atlas/local/lyrics/`, fetched when a record is opened. Existing hand-reviewed samples in `atlas/local/lyric-fixtures.json` take precedence. Keep that directory private and out of submissions and deployments. Hosted dialogs use the published annotation metadata.

## Rebuild the data

```sh
python3 billboard-year-end/scripts/build_atlas_data.py
```

This writes `atlas/data/atlas.json` (1.8 MB, about 0.6 MB gzipped) from the published CSVs.

The script re-derives every song and annual share from the 53,950 segments and stops if any value differs from `song_emotion_summary.csv`, `annual_emotion_summary.csv`, or `analysis_coverage.csv`. It also reconciles each year's distinct artists and known origins with `coverage.csv`, each year's English-lyric count with `lyric_year_words.csv`, and each year's matched-audio count with `analysis_coverage.csv`.

Three artist records that are fragments of parsed credits ("the", "cast", ":") are left out of the origin views. All story numbers on the page are computed from this file in the browser rather than typed into the HTML.

Track 02 reads the cleaned exports from commit `ceb32a5`. The annual word rows and lyric lengths go into `atlas.json`, and the page fetches `billboard-year-end/data/lyric_term_index.json` (5.3 MB, gzip on GitHub Pages) for search and word traces. The in-browser calculation was spot-checked against `lyric_year_words.csv`, including the full annual series for “love.”

## Files

| File | Role |
| --- | --- |
| `index.html`, `atlas.css` | Page structure and the paper, vinyl, and ink identity (Fraunces and Archivo) |
| `js/core.js` | Feeling and genre palettes (CVD-validated), data decoding, tooltip |
| `js/record.js` | Spiral song records and the 68-groove chart record with tonearm |
| `js/main.js` | Boot, the shared year/feeling/genre/word state, the chapter rail and Tracks menu, and in-page link landing |
| `js/opening.js` | Story facts, scroll steps, year previews, featured songs, and the Sound toggle |
| `js/heart.js` | Track 01 feeling lines, crate, year panels, and the genre-mix disclosure |
| `js/dialog.js` | The shared song dialog: lyric segment, annotation details, listening, and sound compared |
| `js/words.js` | Track 02 word bubbles, trend panels, search, and song list |
| `js/keywords.js` | Track 02 genre keywords (Distinctive and Most used) |
| `js/origins.js` | Track 03 strip, origin map, treemap, and artist panel |
| `js/sound.js` | Track 04 valence comparison, summary and beeswarm, correlation note, exception lists, and tables |
| `js/shelf.js` | Track 05 record shelf |
| `js/more.js` | The shelf's Show all / Show fewer buttons, and the row count that sets the Track 02 song preview |
| `js/listen.js` | Spotify links: verified match, otherwise a labeled search |
