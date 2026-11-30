// Track 02 · Genre words: one genre's distinctive words (TF-IDF) beside its most-used words (frequency).
// Source: lyric_keywords_1959-2026.csv, condensed by build_atlas_data.py into data/keywords.json.
import { el, pct, yearLabel, GENRE_COLOR, genreBucket, showTip, hideTip, tipRow } from "./core.js";
import { shown } from "./words.js";

const KEYWORDS_URL = "data/keywords.json";
const ALL = "1959-2025";
const FEW = 10; // below this many eligible songs, one lyric can dominate a list

export function initKeywords(data, store) {
  const panel = document.getElementById("genre-words");
  const scopeBtns = [...document.querySelectorAll("#gw-scope button")];
  const chipsBox = document.getElementById("gw-genres");
  const head = document.getElementById("gw-head");
  const lists = { tfidf: document.getElementById("gw-tfidf"), freq: document.getElementById("gw-freq") };
  const note = document.getElementById("gw-note");
  let kw = null, loading = null, scope = "year", picked = null;

  function load() {
    if (!loading) {
      head.textContent = "Loading genre words…";
      loading = fetch(KEYWORDS_URL).then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
        .then(j => { kw = j; render(store.get()); })
        .catch(() => { head.textContent = "Genre words could not load."; });
    }
    return loading;
  }
  new IntersectionObserver((entries, obs) => {
    if (entries.some(e => e.isIntersecting)) { load(); obs.disconnect(); }
  }, { rootMargin: "800px 0px" }).observe(panel);

  for (const b of scopeBtns) b.addEventListener("click", () => { scope = b.dataset.scope; render(store.get()); });

  const periodKey = state => (scope === "all" ? ALL : String(state.year));
  const periodName = state => (scope === "all" ? "all published charts, 1959–2025" : yearLabel(state.year, data.yearMap.get(state.year).est));

  function chooseGenre(groups, state) {
    const names = groups.map(([g]) => g);
    if (picked && names.includes(picked)) return picked;
    if (state.genre && names.includes(state.genre)) return state.genre;
    return names[0];
  }

  function render(state) {
    const year = state.year;
    scopeBtns[0].textContent = yearLabel(year, data.yearMap.get(year).est);
    for (const b of scopeBtns) b.setAttribute("aria-pressed", String(b.dataset.scope === scope));
    if (!kw) return;
    const period = kw.periods[periodKey(state)];
    if (!period) {
      chipsBox.replaceChildren();
      head.textContent = `No genre words for ${periodName(state)}.`;
      lists.tfidf.replaceChildren(); lists.freq.replaceChildren();
      return;
    }
    const groups = Object.entries(period).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
    const genre = chooseGenre(groups, state);
    chipsBox.replaceChildren(...groups.map(([g, v]) => {
      const b = el("button", { type: "button", class: "chip", "aria-pressed": String(g === genre), "aria-label": `${g}, ${v.n} eligible songs` },
        el("i", { class: "chip-swatch", style: `background:${GENRE_COLOR[genreBucket(g)]}` }), g, el("small", { text: ` ${v.n}` }));
      b.addEventListener("click", () => { picked = g; render(store.get()); });
      return b;
    }));

    const grp = period[genre];
    const tf = grp.tfidf.map(([term, songs, occ, rate, score]) => ({ term, songs, occ, rate: rate / 1000, score: score / 1e6 }));
    const fr = grp.freq.map(([term, songs, occ, rate]) => ({ term, songs, occ, rate: rate / 1000 }));
    const inFreq = new Set(fr.map(d => d.term)), inTf = new Set(tf.map(d => d.term));
    const both = tf.filter(d => inFreq.has(d.term)).length;
    const color = GENRE_COLOR[genreBucket(genre)];

    head.replaceChildren(...[
      el("b", { text: `${genre} · ${periodName(state)}` }),
      ` · ${grp.n.toLocaleString("en-US")} eligible song${grp.n === 1 ? "" : "s"} · ${both} of ${Math.max(tf.length, fr.length)} words appear in both lists`,
      grp.n < FEW ? el("span", { class: "gw-few", text: ` · Few songs: a single lyric can dominate these lists.` }) : null,
    ].filter(Boolean));

    const rowsFor = (kind, rows) => {
      const max = kind === "tfidf" ? rows[0]?.score : rows[0]?.rate;
      const sole = kind === "tfidf" ? d => !inFreq.has(d.term) : d => !inTf.has(d.term);
      return rows.map((d, i) => {
        const value = kind === "tfidf" ? d.score : d.rate;
        const mark = sole(d) ? (kind === "tfidf" ? "◆" : "○") : "";
        const b = el("button", {
          type: "button", "data-term": d.term, "aria-current": String(state.word === d.term),
          "aria-label": `${i + 1}. ${shown(d.term)}${mark === "◆" ? ", not among the most-used words" : mark === "○" ? ", common across genres" : ""}: ` +
            (kind === "tfidf" ? `TF-IDF ${value.toFixed(4)}, ` : `${value.toFixed(1)} uses per 1,000 words, `) + `in ${d.songs} of ${grp.n} songs. Select to trace it.`,
        },
          el("span", { class: "r", text: String(i + 1) }),
          el("span", { class: "w" }, shown(d.term), mark ? el("span", { class: "mk", "aria-hidden": "true", text: ` ${mark}` }) : null),
          el("span", { class: "track", "aria-hidden": "true" }, el("span", { class: "bar", style: `width:${(value / max) * 100}%;background:${color}` })),
          el("span", { class: "v", text: kind === "tfidf" ? `${d.songs} songs` : value.toFixed(1) }));
        b.addEventListener("click", () => store.set({ word: d.term }));
        b.addEventListener("pointermove", evt => showTip([
          el("div", { class: "tt-head", text: `“${shown(d.term)}” · ${genre}` }),
          el("div", { class: "tt-sub", text: periodName(state) }),
          kind === "tfidf" ? tipRow(color, d.score.toFixed(4), "TF-IDF score") : null,
          tipRow(color, `${d.rate.toFixed(2)}`, "uses per 1,000 words"),
          tipRow(color, `${d.songs} of ${grp.n}`, `songs (${pct((d.songs / grp.n) * 100, 0)})`),
          tipRow(color, d.occ.toLocaleString("en-US"), "uses in all"),
          el("div", { class: "tt-note", text: "Click to trace this word above" }),
        ].filter(Boolean), evt.clientX, evt.clientY));
        b.addEventListener("pointerleave", hideTip);
        return el("li", {}, b);
      });
    };
    lists.tfidf.replaceChildren(...rowsFor("tfidf", tf));
    lists.freq.replaceChildren(...rowsFor("freq", fr));
    for (const ol of Object.values(lists)) rove(ol, state.word);
    note.textContent = scope === "all"
      ? "Pooled across the 67 published year-end charts; a song that charted in two years counts once. 2026 is left out because it is an estimate."
      : "Within one year, TF-IDF compares the genres charting that year, so a genre with few songs can rank one song’s words highly.";
  }

  // Each list is one tab stop; arrow keys move within it.
  function rove(ol, word) {
    const btns = [...ol.querySelectorAll("button")];
    const cur = Math.max(0, btns.findIndex(b => b.dataset.term === word));
    btns.forEach((b, i) => { b.tabIndex = i === cur ? 0 : -1; });
  }
  for (const ol of Object.values(lists)) {
    ol.addEventListener("keydown", evt => {
      const btns = [...ol.querySelectorAll("button")];
      const i = btns.indexOf(document.activeElement);
      const moves = { ArrowDown: 1, ArrowUp: -1, Home: -i, End: btns.length - 1 - i };
      if (i < 0 || !(evt.key in moves)) return;
      evt.preventDefault();
      const j = Math.max(0, Math.min(btns.length - 1, i + moves[evt.key]));
      btns[i].tabIndex = -1; btns[j].tabIndex = 0; btns[j].focus();
    });
  }

  store.subscribe((state, changed) => {
    if (changed.has("word") && kw) {
      // Keep focus where it is: only the current-word marks change.
      for (const b of panel.querySelectorAll(".gw-list button")) b.setAttribute("aria-current", String(b.dataset.term === state.word));
    }
    if (changed.has("year") || changed.has("genre")) render(state);
  });
  render(store.get());
  return { load, state: () => ({ scope, picked }) };
}
