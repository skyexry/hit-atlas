// Track 04 · Sad words, happy sound. How the recorded sound of 2021–2026 hits lines up with their lyrics.
import { FEELINGS, FEELING, NAMED_GENRES, GENRE_COLOR, genreBucket, COLORS, pct, yearLabel, el, showTip, hideTip, tipRow, reducedMotion } from "./core.js";
import { drawSongRecord } from "./record.js";
import { listenLink } from "./listen.js";

const SVGNS = "http://www.w3.org/2000/svg";
const FIRST_YEAR = 2021; // audio coverage is dense from here on (92% of entries matched)
// `scale` names the axis; `desc` says what the number means. All six are audio-model estimates for the
// matched recording, not measurements of how listeners feel.
const FEATURES = [
  { key: "valence", label: "Valence", adj: "positive-sounding", low: "sounds sadder", high: "sounds happier", mid: 0.5, fmt: v => v.toFixed(2), unit: "", fixed: [0, 1],
    scale: "0–1 model score", desc: "Valence is a 0–1 score for how positive the recording sounds: near 0 sounds sad or tense, near 1 sounds happy." },
  { key: "energy", label: "Energy", adj: "energetic", low: "calmer", high: "more intense", mid: 0.5, fmt: v => v.toFixed(2), unit: "", fixed: [0, 1],
    scale: "0–1 model score", desc: "Energy is a 0–1 score for intensity and activity: near 0 calm, near 1 intense." },
  { key: "danceability", label: "Danceability", adj: "danceable", low: "harder to dance to", high: "easier to dance to", mid: 0.5, fmt: v => v.toFixed(2), unit: "", fixed: [0, 1],
    scale: "0–1 model score", desc: "Danceability is a 0–1 score for how easy the track is to dance to, from its tempo, rhythm, and beat strength." },
  { key: "acousticness", label: "Acousticness", adj: "acoustic", low: "electronic, produced", high: "acoustic", mid: 0.5, fmt: v => v.toFixed(2), unit: "", fixed: [0, 1],
    scale: "0–1 model score", desc: "Acousticness is a 0–1 score for how likely the recording is acoustic rather than electronic or heavily produced." },
  { key: "tempo", label: "Tempo", low: "slower", high: "faster", mid: null, fmt: v => String(Math.round(v)), unit: " BPM",
    scale: "beats per minute", desc: "Tempo is the estimated speed of the beat, in beats per minute (BPM)." },
  { key: "loudness", label: "Loudness", low: "quieter master", high: "louder master", mid: null, fmt: v => v.toFixed(1).replace("-", "−"), unit: " dB",
    scale: "decibels", desc: "Loudness is the master’s average level in decibels (dB); values closer to 0 are louder." },
];
const FEATURE = Object.fromEntries(FEATURES.map(f => [f.key, f]));
const FEELING_ROWS = ["love", "joy", "sadness", "anger", "outside", "insufficient"];
const GENRE_ROWS = [...NAMED_GENRES, "Other"];
const I = k => FEELING[k].index;
const sadAngry = s => s.shares[I("sadness")] + s.shares[I("anger")];
const LAST_CHRISTMAS = "S_ada74d559d01dd80"; // Wham!, “Last Christmas”: the chapter's opening example
const joyLove = s => s.shares[I("joy")] + s.shares[I("love")];

function pearson(a, b) {
  const ma = d3.mean(a), mb = d3.mean(b);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return num / Math.sqrt(da * db);
}

export function initSound(data, store, dialog) {
  const years = data.years.map(y => y.year).filter(y => y >= FIRST_YEAR);
  const last = years.at(-1);
  // view: "summary" compares each group's median and middle half; "songs" shows every song as a dot.
  const state = { range: "all", feature: "valence", group: "feeling", view: "summary" };
  const yearOf = y => data.yearMap.get(y);

  // Songs with matched audio and annotated lyrics. Across several years a song appears once,
  // at its best rank; within one year each entry is one song.
  function songsFor(range) {
    const pick = new Map();
    for (const y of range === "all" ? years : [range]) {
      for (const e of data.entries.get(y)) {
        if (!e.audio || !e.song.shares) continue;
        const recording = range === "all" ? e.song.annotationSourceId || e.song.id : e.song.id;
        const prev = pick.get(recording);
        if (!prev || e.rank < prev.rank || (e.rank === prev.rank && e.year < prev.year)) pick.set(recording, e);
      }
    }
    return [...pick.values()];
  }
  function coverage(range) {
    const ys = range === "all" ? years : [range];
    const matched = d3.sum(ys, y => yearOf(y).audio.matched), entries = d3.sum(ys, y => yearOf(y).entries);
    const withLyrics = d3.sum(ys, y => data.entries.get(y).filter(e => e.audio && e.song.shares).length);
    return { matched, entries, withLyrics };
  }
  const rangeLabel = r => (r === "all" ? `${years[0]}–${yearLabel(last, yearOf(last).est)}` : yearLabel(r, yearOf(r).est));
  // The same range in a sentence: "From 2021 through the 2026 estimate", "In the 2026 estimate", "In 2023".
  const inRange = r => (r === "all" ? `From ${years[0]} through the ${last} estimate` : yearOf(r).est ? `In the ${r} estimate` : `In ${r}`);

  // ── Facts and copy ──
  function facts(list) {
    const sad = list.filter(e => sadAngry(e.song) >= 50), happy = list.filter(e => joyLove(e.song) >= 50);
    const bright = l => l.filter(e => e.audio.valence > 0.5).length;
    let best = null;
    for (const f of ["valence", "energy", "danceability", "acousticness"]) {
      for (const k of ["joy", "love", "sadness", "anger"]) {
        const r = pearson(list.map(e => e.song.shares[I(k)]), list.map(e => e.audio[f]));
        if (!best || Math.abs(r) > Math.abs(best.r)) best = { r, k, f };
      }
    }
    return { sad, happy, sadBright: bright(sad), happyBright: bright(happy), best, n: list.length };
  }
  const allSongs = songsFor("all");
  const allFacts = facts(allSongs);
  const share = (k, n) => (n ? pct(k / n * 100, 0) : "–");
  // One example, then one finding. Valence is defined here, once, at its first mention.
  const example = allSongs.find(e => e.song.id === LAST_CHRISTMAS)
    || allFacts.sad.slice().sort((a, b) => b.audio.valence - a.audio.valence)[0];
  document.getElementById("sound-dek").replaceChildren(
    `“${example.title}” (${example.artist}) has lyrics that are `, el("b", { text: `${pct(sadAngry(example.song), 0)} sad or angry` }),
    `, yet its recording scores `, el("b", { text: example.audio.valence.toFixed(2) }),
    ` on valence, ReccoBeats’ 0–1 estimate of how positive a recording sounds. Sad words often come with bright sound: `,
    el("b", { text: share(allFacts.sadBright, allFacts.sad.length) }),
    ` of the mostly sad or angry hits from ${years[0]} through the ${last} estimate score above 0.5, against `,
    el("b", { text: share(allFacts.happyBright, allFacts.happy.length) }), " of the mostly joyful or loving ones.");

  // Data & method: coverage of the whole range, and the related-research comparison.
  const cAll = coverage("all"), est = yearOf(last);
  const mCov = document.getElementById("m-sound-coverage");
  if (mCov) {
    mCov.textContent = `ReccoBeats matched audio for ${cAll.matched} of the ${cAll.entries} chart entries from ${years[0]} through the ${last} estimate, and ${cAll.withLyrics} of those also have annotated lyrics.` +
      (est.est && est.audio ? ` The estimate matched ${est.audio.matched} of its ${est.entries} entries.` : "");
  }
  const rrSound = document.getElementById("rr-sound");
  if (rrSound) {
    rrSound.textContent = `Hit Atlas compares two separate model outputs, Astra’s lyric labels and ReccoBeats’ audio estimates, and finds them only weakly related: the strongest of 16 correlations across its ${allFacts.n} songs is r = ${allFacts.best.r.toFixed(2)}.`;
  }

  // ── The headline comparison: share of each group above 0.5 valence, recomputed for the chosen years ──
  const compareHost = document.getElementById("compare-rows");
  function drawCompare(fx, list) {
    const rows = [
      { label: "Mostly sad or angry lyrics", keys: ["sadness", "anger"], group: fx.sad, bright: fx.sadBright },
      { label: "Mostly joyful or loving lyrics", keys: ["joy", "love"], group: fx.happy, bright: fx.happyBright },
    ];
    compareHost.replaceChildren(...rows.map(r => {
      const n = r.group.length, p = n ? r.bright / n * 100 : 0;
      return el("div", { class: "cmp-row" },
        el("div", { class: "cmp-label" },
          el("span", { class: "cmp-swatch", "aria-hidden": "true" }, ...r.keys.map(k => el("i", { style: `background:${FEELING[k].color}` }))),
          el("span", {}, r.label, n < MIN_N ? el("small", { class: "cmp-few", text: n ? "Few songs: read with care" : "No songs in this selection" }) : null)),
        el("div", { class: "cmp-track", role: "img", "aria-label": n ? `${pct(p, 0)}: ${r.bright} of ${n} songs score above 0.5` : "No songs" },
          el("span", { class: "cmp-bar", style: `width:${p}%` }), el("span", { class: "cmp-half" })),
        el("div", { class: "cmp-val" }, el("b", { text: n ? pct(p, 0) : "–" }), `${r.bright} of ${n} songs`));
    }), el("div", { class: "cmp-axis", "aria-hidden": "true" }, el("span"),
      el("div", {}, ...[0, 50, 100].map(v => el("span", { style: `left:${v}%`, text: `${v}%` }))), el("span")));
    const neither = list.filter(e => sadAngry(e.song) < 50 && joyLove(e.song) < 50).length;
    document.getElementById("compare-note").textContent =
      `${inRange(state.range)}: ${list.length} songs with matched audio and annotated lyrics` +
      (state.range === "all" ? ", each counted once, at its best rank" : "") + `. ${neither} fit neither group.`;
  }

  // ── How closely lyrics and sound move together, in plain language ──
  const corrHost = document.getElementById("sound-corr");
  function drawCorr(fx) {
    if (!fx.best || fx.n < 3 || !Number.isFinite(fx.best.r)) { corrHost.hidden = true; return; }
    corrHost.hidden = false;
    const { r, k, f: fk } = fx.best;
    const feat = FEATURE[fk], feel = FEELING[k].label.toLowerCase(), a = Math.abs(r);
    // Rules of thumb, stated in Data & method; the wording below follows the same bands.
    const strength = a < 0.1 ? "barely any link" : a < 0.3 ? "a weak link" : a < 0.5 ? "a moderate link" : "a strong link";
    const degree = a < 0.3 ? "slightly " : a < 0.5 ? "somewhat " : "";
    const parts = [
      el("b", { text: "Do lyrics and sound move together? " }),
      `${inRange(state.range)}, the strongest of the 16 lyric–sound pairs we tested is ${feel} in the lyrics with ${feat.label.toLowerCase()}: `,
      el("b", { text: `r = ${r < 0 ? "−" : ""}${a.toFixed(2)}` }), ` across ${fx.n} songs. That is ${strength}. `,
      `Songs with more ${feel} in their lyrics tend to be ${degree}${r < 0 ? "less" : "more"} ${feat.adj}, but lyric ${feel} accounts for ${a < 0.5 ? "only " : ""}about `,
      el("b", { text: `${Math.max(1, Math.round(r * r * 100))}%` }), ` of the song-to-song differences in ${feat.label.toLowerCase()} (r² = ${(r * r).toFixed(2)}). `,
      // A single year has under 100 songs, where the top pick of 16 pairs runs high by chance.
      fx.n < 200 ? `With only ${fx.n} songs, picking the top pair can overstate the link. ` : "",
    ];
    if (state.feature !== fk) {
      const btn = el("button", { type: "button", class: "link-btn", text: `Show ${feat.label.toLowerCase()} in the chart` });
      btn.addEventListener("click", () => {
        state.feature = fk;
        render(true);
        featSel.focus({ preventScroll: true });
        featSel.closest(".panel").scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
      });
      parts.push(btn);
    }
    corrHost.replaceChildren(...parts);
  }

  // ── Controls ──
  const chipsHost = document.getElementById("sound-years");
  const rangeIds = ["all", ...years];
  chipsHost.append(...rangeIds.map(r => el("button", { type: "button", class: "chip", "data-range": r }, r === "all" ? rangeLabel("all") : yearLabel(r, yearOf(r).est))));
  chipsHost.addEventListener("click", evt => {
    const b = evt.target.closest("button[data-range]");
    if (!b) return;
    state.range = b.dataset.range === "all" ? "all" : +b.dataset.range;
    render(true);
  });
  const featSel = document.getElementById("sound-feature");
  featSel.append(...FEATURES.map(f => el("option", { value: f.key, text: f.label })));
  featSel.addEventListener("change", () => { state.feature = featSel.value; render(true); });
  const groupToggle = document.getElementById("sound-group");
  groupToggle.addEventListener("click", evt => {
    const b = evt.target.closest("button[data-group]");
    if (b) { state.group = b.dataset.group; render(true); }
  });
  const viewToggle = document.getElementById("sound-view");
  viewToggle.addEventListener("click", evt => {
    const b = evt.target.closest("button[data-view]");
    if (b && b.dataset.view !== state.view) { state.view = b.dataset.view; hideTip(); render(false); }
  });

  // ── Beeswarm: one row per group; x is the feature value, exact; collisions move dots vertically ──
  const svgNode = document.getElementById("sound-swarm");
  const svg = d3.select(svgNode);
  const gAxis = svg.append("g").attr("class", "axis");
  const gRef = svg.append("g");
  const gRows = svg.append("g");
  const gDots = svg.append("g");
  const gHover = svg.append("g").attr("pointer-events", "none");
  const overlay = svg.append("rect").attr("fill", "transparent");
  let placed = [], delaunay = null;

  function rowsFor(list) {
    if (state.group === "feeling") {
      return FEELING_ROWS.map(k => ({ id: k, label: FEELING[k].label, color: FEELING[k].color, items: list.filter(e => e.song.main === k) }))
        .filter(r => r.items.length);
    }
    return GENRE_ROWS.map(g => ({
      id: g, label: g, color: GENRE_COLOR[g],
      items: list.filter(e => [...new Set(e.genres.map(genreBucket))].includes(g)),
    })).filter(r => r.items.length);
  }

  function render(animate) {
    const list = songsFor(state.range);
    const f = FEATURE[state.feature];
    for (const b of chipsHost.querySelectorAll("button")) b.setAttribute("aria-pressed", String(String(state.range) === b.dataset.range));
    for (const b of groupToggle.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.group === state.group));
    for (const b of viewToggle.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.view === state.view));
    featSel.value = state.feature;
    const feat = f.label.toLowerCase(), byFeeling = state.group === "feeling", summary = state.view === "summary";
    document.getElementById("swarm-title").textContent = summary
      ? `Median ${feat} by ${byFeeling ? "the main feeling of the lyrics" : "genre"}`
      : `Every song’s ${feat}, by ${byFeeling ? "the main feeling of its lyrics" : "genre"}`;
    const groupNote = byFeeling
      ? "Rows group songs by the main feeling of their lyrics, their largest share."
      : "Rows group songs by genre tag; a song with several tags counts in each of its rows.";
    // Valence is defined once, in the chapter's opening; the other features are defined when chosen.
    const featNote = f.key === "valence" ? "" : ` ${f.desc}`;
    document.getElementById("swarm-sub").textContent = summary
      ? `${groupNote} Hover a row for its numbers.${featNote}`
      : `${groupNote} Dots move only up or down to avoid overlapping. Select a dot to open the record and listen.${featNote}`;
    const fx = facts(list);
    drawCompare(fx, list);
    const sum = summarize(list, f);
    const overlap = overlapOf(sum.rows);
    document.getElementById("sound-takeaway").replaceChildren(...takeaway(sum, f, overlap));
    drawKey(f, summary, overlap);
    summaryNode.style.display = summary ? "" : "none";
    svgNode.style.display = summary ? "none" : "";
    if (summary) drawSummary(sum, f, overlap);
    else drawSwarm(list, f, animate);
    drawCorr(fx);
    drawExceptions(list);
    drawTable(list, f, sum);
  }

  // One-line key for whichever view is showing.
  const keyHost = document.getElementById("sound-key");
  function drawKey(f, summary, overlap) {
    const item = (cls, text, style) => el("span", {}, el("i", { class: cls, style, "aria-hidden": "true" }), text);
    keyHost.replaceChildren(...(summary ? [
      item("k-dot", "Median"),
      item("k-bar", "Middle half of songs"),
      item("k-ref", "Median of all songs"),
      overlap && overlap.from != null ? item("sum-overlap", "Where the highest and lowest groups overlap") : null,
    ] : [
      item("k-dot", "One song", "width:8px;height:8px"),
      item("k-tick", "Row median"),
      f.mid != null ? item("k-ref", `${f.mid} midpoint`) : null,
    ]).filter(Boolean));
  }

  function drawSwarm(list, f, animate) {
    const W = svgNode.parentNode.clientWidth;
    if (W < 120) return;
    const narrow = W < 680;
    const m = { l: narrow ? 8 : 132, r: narrow ? 8 : 150, t: 34, b: 34 };
    const rad = narrow ? 3 : 4.2;
    const values = list.map(e => e.audio[f.key]);
    const domain = f.fixed || d3.extent(values);
    const x = d3.scaleLinear(domain, [m.l, W - m.r]);
    if (!f.fixed) x.nice();
    const rows = rowsFor(list);
    // Lay out each row's swarm on its own, then stack the rows.
    let y0 = m.t + 6;
    placed = [];
    const rowGeo = rows.map(row => {
      const nodes = row.items.map(e => ({ e, row, fx: x(e.audio[f.key]), y: ((e.song.index * 37) % 13) - 6 }));
      const sim = d3.forceSimulation(nodes).force("y", d3.forceY(0).strength(0.07))
        .force("c", d3.forceCollide(rad + 0.8).iterations(3)).stop();
      for (let i = 0; i < 180; i++) sim.tick();
      const ext = Math.max(rad * 2, d3.max(nodes, n => Math.abs(n.y)) + rad);
      const labelSpace = narrow ? 22 : 0;
      const top = y0 + labelSpace, mid = top + ext, h = labelSpace + ext * 2 + 18;
      for (const n of nodes) { n.x = n.fx; n.py = mid + n.y; placed.push(n); }
      const vals = row.items.map(e => e.audio[f.key]);
      const geo = { row, top: y0, mid, h, median: d3.median(vals), above: f.mid != null ? vals.filter(v => v > f.mid).length : null, n: vals.length };
      y0 += h;
      return geo;
    });
    const H = y0 + m.b;
    svg.attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H)
      .attr("aria-label", `${f.label} of ${list.length} songs, ${rangeLabel(state.range)}, grouped by ${state.group === "feeling" ? "main lyric feeling" : "genre"}. Values are listed in the table view.`);

    // Axis (top and bottom labels for the feature's meaning)
    gAxis.attr("transform", `translate(0,${H - m.b + 4})`).call(d3.axisBottom(x).ticks(narrow ? 5 : 8).tickSizeOuter(0)
      .tickFormat(v => (f.fixed ? d3.format(".1f")(v) : `${f.fmt(v)}`)));
    gAxis.selectAll("text.ax-note").data([0]).join("text").attr("class", "ax-note").attr("x", W - m.r).attr("y", 28).attr("text-anchor", "end")
      .text(`${f.label}${f.unit ? ` (${f.unit.trim()})` : ""}`);
    gRef.selectAll("*").remove();
    gRef.append("text").attr("class", "sw-dir").attr("x", m.l).attr("y", 14).text(`← ${f.low}`);
    gRef.append("text").attr("class", "sw-dir").attr("x", W - m.r).attr("y", 14).attr("text-anchor", "end").text(`${f.high} →`);
    if (f.mid != null) {
      gRef.append("line").attr("x1", x(f.mid)).attr("x2", x(f.mid)).attr("y1", 20).attr("y2", H - m.b).attr("stroke", COLORS.ink2).attr("stroke-dasharray", "3 3");
      gRef.append("text").attr("class", "sw-mid").attr("x", x(f.mid) + 4).attr("y", 28).text(f.mid.toFixed(1));
    }

    // Rows: label, median tick, share above the midpoint
    const rowG = gRows.selectAll("g.sw-row").data(rowGeo, d => d.row.id).join(enter => {
      const g = enter.append("g").attr("class", "sw-row");
      g.append("line").attr("class", "sw-rule");
      g.append("text").attr("class", "sw-label");
      g.append("text").attr("class", "sw-n");
      g.append("line").attr("class", "sw-median");
      g.append("text").attr("class", "sw-stat");
      return g;
    });
    rowG.select(".sw-rule").attr("x1", narrow ? m.l : 0).attr("x2", W).attr("y1", d => d.top + d.h - 4).attr("y2", d => d.top + d.h - 4).attr("stroke", COLORS.paper3);
    rowG.select(".sw-label").attr("x", narrow ? m.l : 0).attr("y", d => (narrow ? d.top + 14 : d.mid - 2)).text(d => d.row.label);
    rowG.select(".sw-n").attr("x", narrow ? m.l + d3.max(rowGeo, g => g.row.label.length) * 7.2 + 8 : 0).attr("y", d => (narrow ? d.top + 14 : d.mid + 13))
      .text(d => `${d.n} song${d.n > 1 ? "s" : ""}`);
    rowG.select(".sw-median").attr("x1", d => x(d.median)).attr("x2", d => x(d.median)).attr("y1", d => d.mid - (d.h - 18) / 2 - 2 + (narrow ? 11 : 0)).attr("y2", d => d.mid + (d.h - 18) / 2 + 2)
      .attr("stroke", COLORS.ink).attr("stroke-width", 2);
    rowG.select(".sw-stat").attr("x", narrow ? W - m.r : W - m.r + 12).attr("y", d => (narrow ? d.top + 14 : d.mid + 4)).attr("text-anchor", narrow ? "end" : "start")
      .text(d => `median ${f.fmt(d.median)}${f.mid != null ? ` · ${pct(d.above / d.n * 100, 0)} above ${f.mid}` : ""}`);

    // Dots
    const t = animate && !reducedMotion() ? 600 : 0;
    gDots.selectAll("circle").data(placed, n => `${n.row.id}|${n.e.song.id}`).join(
      enter => enter.append("circle").attr("r", 0).attr("cx", n => n.x).attr("cy", n => n.py),
      update => update,
      exit => exit.transition().duration(t / 2).attr("r", 0).remove(),
    ).attr("fill", n => n.row.color).attr("stroke", COLORS.paper).attr("stroke-width", 0.8)
      .transition().duration(t).attr("cx", n => n.x).attr("cy", n => n.py).attr("r", rad);

    // Nearest-dot hover and click (dots are small; the hit area is the whole plot)
    delaunay = d3.Delaunay.from(placed, n => n.x, n => n.py);
    overlay.attr("x", 0).attr("y", 0).attr("width", W).attr("height", H - m.b).style("cursor", "pointer");
    const nearest = evt => {
      const [px, py] = d3.pointer(evt, svgNode);
      const i = delaunay.find(px, py);
      const n = placed[i];
      return n && Math.hypot(n.x - px, n.py - py) < 14 ? n : null;
    };
    overlay.on("pointermove", evt => {
      const n = nearest(evt);
      gHover.selectAll("*").remove();
      if (!n) { hideTip(); return; }
      for (const o of placed.filter(p => p.e.song.id === n.e.song.id)) {
        gHover.append("circle").attr("cx", o.x).attr("cy", o.py).attr("r", rad + 3.5).attr("fill", "none").attr("stroke", COLORS.ink).attr("stroke-width", 2);
      }
      showTip(dotTip(n.e, f), evt.clientX, evt.clientY);
    }).on("pointerleave", () => { gHover.selectAll("*").remove(); hideTip(); })
      .on("click", evt => {
        const n = nearest(evt);
        if (!n) return;
        hideTip();
        const rowList = n.row.items.slice().sort((a, b) => a.audio[f.key] - b.audio[f.key]);
        dialog.open(n.e, rowList, { source: "sound" });
      });
  }

  // ── Summary: each group's median and middle half (25th–75th percentile), on the feature's own scale ──
  const summaryNode = document.getElementById("sound-summary");
  const MIN_N = 10; // smaller groups are drawn and flagged, but left out of the takeaway sentence
  // Differences between two medians are taken from the values as shown, so the arithmetic on screen adds up.
  const shownValue = (v, f) => +f.fmt(v).replace("−", "-");
  const gapOf = (a, b, f) => shownValue(a, f) - shownValue(b, f);
  const signed = (d, f) => (f.fmt(Math.abs(d)) === f.fmt(0) ? `±${f.fmt(0)}` : `${d > 0 ? "+" : "−"}${f.fmt(Math.abs(d))}`) + f.unit;
  const songs = n => `${n} song${n === 1 ? "" : "s"}`;

  function stats(items, f) {
    const v = items.map(e => e.audio[f.key]).sort(d3.ascending);
    return {
      n: v.length, q1: d3.quantileSorted(v, 0.25), med: d3.quantileSorted(v, 0.5), q3: d3.quantileSorted(v, 0.75),
      above: f.mid != null && v.length ? v.filter(x => x > f.mid).length / v.length : null,
    };
  }
  function summarize(list, f) {
    return {
      all: { id: "all", label: "All songs", color: COLORS.ink, ...stats(list, f) },
      rows: rowsFor(list).map(r => ({ id: r.id, label: r.label, color: r.color, ...stats(r.items, f) })),
    };
  }

  // The groups with the highest and lowest medians (10 songs or more), and where their middle halves overlap.
  function overlapOf(rows) {
    const groups = rows.filter(r => r.n >= MIN_N);
    if (groups.length < 2) return null;
    const hi = groups.reduce((a, r) => (r.med > a.med ? r : a));
    const lo = groups.reduce((a, r) => (r.med < a.med ? r : a));
    const from = Math.max(hi.q1, lo.q1), to = Math.min(hi.q3, lo.q3);
    return to > from ? { hi, lo, from, to, groups } : { hi, lo, from: null, to: null, groups };
  }

  // One sentence from the numbers: the highest and lowest group medians, the gap, and the overlap.
  function takeaway({ all, rows }, f, ov) {
    if (!ov) return [`${inRange(state.range)}, too few songs fall in each group to compare them. Switch to Every song to see each one.`];
    const { hi, lo, from, to, groups } = ov;
    const byFeeling = state.group === "feeling";
    const name = r => (r.id === "outside" ? "another feeling (Other)" : r.label.toLowerCase());
    const val = v => `${f.fmt(v)}${f.unit}`;
    return [
      `${inRange(state.range)}, `,
      el("b", { text: byFeeling ? `songs whose main lyric feeling is ${name(hi)}` : `${hi.label} songs` }),
      ` have the highest median ${f.label.toLowerCase()} (${val(hi.med)}) and `,
      el("b", { text: byFeeling ? `those led by ${name(lo)}` : `${lo.label} songs` }),
      ` the lowest (${val(lo.med)}): a gap of `,
      el("b", { text: `${f.fmt(gapOf(hi.med, lo.med, f))}${f.fixed ? " on the 0–1 scale" : f.unit}` }), ". ",
      groups.every(r => r.q1 <= all.med && all.med <= r.q3)
        ? `Every group’s middle half spans the median of all songs (${val(all.med)}), so the groups overlap heavily` +
          (from != null ? `; the shaded band marks the two groups’ shared range, ${val(from)} to ${val(to)}.` : ".")
        : from != null ? `The shaded band shows where those two groups’ middle halves overlap, from ${val(from)} to ${val(to)}.` : "Their middle halves don’t overlap.",
    ];
  }

  function drawSummary({ all, rows }, f, ov) {
    const W = summaryNode.parentNode.clientWidth;
    if (W < 120 || !all.n) return;
    const narrow = W < 680;
    const m = { l: narrow ? 8 : 132, r: narrow ? 8 : 150, t: 30, b: 44 };
    const lines = [all, ...rows];
    // 0–1 model scores keep their whole scale. Tempo and loudness have no fixed ends, so the axis fits
    // the middle halves on show: one outlier song (a −25 dB master) would otherwise squeeze every group
    // into a corner. Values sit at positions on this axis, never as lengths from zero.
    const lo = d3.min(lines, r => r.q1), hi = d3.max(lines, r => r.q3), pad = (hi - lo) * 0.15 || 1;
    const x = d3.scaleLinear(f.fixed || [lo - pad, hi + pad], [m.l, W - m.r]);
    if (!f.fixed) x.nice();
    const ROW = narrow ? 58 : 46, SEP = 12;
    const top = i => m.t + i * ROW + (i ? SEP : 0);
    const mid = i => top(i) + (narrow ? 38 : ROW / 2);
    const bottom = top(lines.length - 1) + ROW;
    const H = bottom + m.b;
    const svg = d3.select(summaryNode).attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H)
      .attr("aria-label", `Median ${f.label.toLowerCase()} ${state.group === "feeling" ? "by main lyric feeling" : "by genre"}, ${rangeLabel(state.range)}: ` +
        lines.map(r => `${r.label} ${f.fmt(r.med)}${f.unit} (${songs(r.n)})`).join("; ") + ". Each group’s middle half is in the table view.");
    svg.selectAll("*").remove();

    // Recessive grid, axis, and the scale's meaning at each end
    const ticks = x.ticks(narrow ? 5 : 8);
    svg.append("g").selectAll("line").data(ticks).join("line")
      .attr("x1", d => x(d)).attr("x2", d => x(d)).attr("y1", top(0) - 4).attr("y2", bottom).attr("stroke", COLORS.paper3);
    const axis = svg.append("g").attr("class", "axis").attr("transform", `translate(0,${bottom + 4})`)
      .call(d3.axisBottom(x).tickValues(ticks).tickSizeOuter(0).tickFormat(v => (f.fixed ? d3.format(".1f")(v) : f.fmt(v))));
    axis.append("text").attr("class", "ax-note").attr("x", W - m.r).attr("y", 32).attr("text-anchor", "end").text(`${f.label} (${f.scale})`);
    svg.append("text").attr("class", "sw-dir").attr("x", m.l).attr("y", 12).text(`← ${f.low}`);
    svg.append("text").attr("class", "sw-dir").attr("x", W - m.r).attr("y", 12).attr("text-anchor", "end").text(`${f.high} →`);

    // The overlap of the highest and lowest groups' middle halves, behind the group rows.
    if (ov && ov.from != null) {
      const band = svg.append("g").attr("class", "sm-overlap").attr("pointer-events", "none");
      const y1 = top(1) - 4, y2 = bottom;
      band.append("rect").attr("x", x(ov.from)).attr("y", y1).attr("width", Math.max(1, x(ov.to) - x(ov.from))).attr("height", y2 - y1)
        .attr("fill", COLORS.ink).attr("fill-opacity", 0.07);
      for (const v of [ov.from, ov.to]) band.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", y1).attr("y2", y2).attr("stroke", COLORS.ink3).attr("stroke-width", 1);
    }
    // All songs first, as the baseline; its median runs down through the groups.
    const hover = svg.append("g");
    svg.append("line").attr("x1", 0).attr("x2", W).attr("y1", top(1) - SEP / 2).attr("y2", top(1) - SEP / 2).attr("stroke", COLORS.rule);
    svg.append("line").attr("x1", x(all.med)).attr("x2", x(all.med)).attr("y1", mid(0) + 8).attr("y2", bottom)
      .attr("stroke", COLORS.ink3).attr("stroke-width", 1.5).attr("stroke-dasharray", "4 3");

    lines.forEach((r, i) => {
      const isAll = r.id === "all", y = mid(i);
      const nText = `${songs(r.n)}${r.n < MIN_N ? " · few, read with care" : ""}`;
      const vsAll = isAll ? "all songs shown" : `${signed(gapOf(r.med, all.med, f), f)} vs all`;
      const above = r.above != null ? `${pct(r.above * 100, 0)} above ${f.mid}` : null;
      const g = svg.append("g").attr("class", "sm-row");
      g.append("rect").attr("x", 0).attr("y", top(i)).attr("width", W).attr("height", ROW).attr("fill", "transparent");
      if (narrow) {
        const t = g.append("text").attr("class", "sw-label").attr("x", m.l).attr("y", top(i) + 15);
        t.append("tspan").text(r.label);
        t.append("tspan").attr("class", "sw-n").attr("dx", 6).text(nText);
        g.append("text").attr("class", "sw-stat").attr("x", W - m.r).attr("y", top(i) + 15).attr("text-anchor", "end")
          .text(isAll ? (above || "") : [vsAll, above].filter(Boolean).join(" · "));
      } else {
        g.append("text").attr("class", "sw-label").attr("x", 0).attr("y", y - 2).text(r.label);
        g.append("text").attr("class", "sw-n").attr("x", 0).attr("y", y + 13).text(nText);
        g.append("text").attr("class", "sw-stat").attr("x", W - m.r + 14).attr("y", y - 2).text(vsAll);
        if (above) g.append("text").attr("class", "sw-n").attr("x", W - m.r + 14).attr("y", y + 13).text(above);
      }
      g.append("rect").attr("x", x(r.q1)).attr("y", y - 5).attr("width", Math.max(2, x(r.q3) - x(r.q1))).attr("height", 10).attr("rx", 5)
        .attr("fill", r.color).attr("fill-opacity", isAll ? 0.22 : 0.34);
      g.append("circle").attr("cx", x(r.med)).attr("cy", y).attr("r", 6.5).attr("fill", r.color).attr("stroke", COLORS.paper).attr("stroke-width", 2);
      g.append("text").attr("class", "sm-val").attr("x", x(r.med)).attr("y", y - 11).attr("text-anchor", "middle").text(f.fmt(r.med));
      g.on("pointermove", evt => {
        hover.selectAll("rect").data([i]).join("rect").attr("x", 0).attr("y", top(i)).attr("width", W).attr("height", ROW).attr("fill", COLORS.paper2);
        showTip(rowTip(r, all, f), evt.clientX, evt.clientY);
      }).on("pointerleave", () => { hover.selectAll("*").remove(); hideTip(); });
    });
  }

  function rowTip(r, all, f) {
    const isAll = r.id === "all";
    return [
      el("div", { class: "tt-head", text: isAll ? "All songs shown" : r.label }),
      el("div", { class: "tt-sub", text: `${songs(r.n)} · ${rangeLabel(state.range)}` }),
      tipRow(r.color, `${f.fmt(r.med)}${f.unit}`, `median ${f.label.toLowerCase()}`),
      tipRow("transparent", `${f.fmt(r.q1)}–${f.fmt(r.q3)}${f.unit}`, "middle half of songs"),
      r.above != null ? tipRow("transparent", pct(r.above * 100, 0), `score above ${f.mid}`) : null,
      isAll ? null : tipRow("transparent", signed(gapOf(r.med, all.med, f), f), "median vs all songs"),
      el("div", { class: "tt-note", text: "The Every song view shows and opens each record" }),
    ].filter(Boolean);
  }

  function dotTip(e, f) {
    const s = e.song;
    const top = FEELINGS.map((k, i) => ({ k, v: s.shares[i] })).filter(d => d.v >= 1).sort((a, b) => b.v - a.v).slice(0, 3);
    return [
      el("div", { class: "tt-head", text: e.title }),
      el("div", { class: "tt-sub", text: `${e.artist} · No. ${e.rank}, ${yearLabel(e.year, yearOf(e.year).est)}` }),
      tipRow(COLORS.ink, f.fmt(e.audio[f.key]) + f.unit, f.label.toLowerCase()),
      ...top.map(d => tipRow(d.k.color, pct(d.v, 0), `${d.k.label.toLowerCase()} in the lyrics`)),
      el("div", { class: "tt-note", text: "Click to open the record" }),
    ];
  }

  // ── Exceptions: songs whose words and sound disagree most ──
  function drawExceptions(list) {
    const sad = list.filter(e => sadAngry(e.song) >= 60 && e.audio.valence > 0.5).sort((a, b) => b.audio.valence - a.audio.valence).slice(0, 6);
    const glad = list.filter(e => joyLove(e.song) >= 60 && e.audio.valence <= 0.5).sort((a, b) => a.audio.valence - b.audio.valence).slice(0, 6);
    fill("exc-sad", sad, e => `${pct(sadAngry(e.song), 0)} sad or angry lyrics · valence ${e.audio.valence.toFixed(2)}`);
    fill("exc-glad", glad, e => `${pct(joyLove(e.song), 0)} joyful or loving lyrics · valence ${e.audio.valence.toFixed(2)}`);
    function fill(id, items, line) {
      const host = document.getElementById(id);
      if (!items.length) { host.replaceChildren(el("li", { class: "fine", text: "No songs in this selection." })); return; }
      host.replaceChildren(...items.map(e => {
        const svg = document.createElementNS(SVGNS, "svg");
        svg.setAttribute("viewBox", "-50 -50 100 100");
        svg.setAttribute("aria-hidden", "true");
        const g = document.createElementNS(SVGNS, "g");
        svg.append(g);
        drawSongRecord(g, e.song, { rank: e.rank });
        const open = el("button", { type: "button", class: "exc-open", "aria-label": `Open ${e.title} by ${e.artist}` },
          svg,
          el("span", { class: "exc-title", text: e.title }),
          el("span", { class: "exc-artist", text: `${e.artist} · No. ${e.rank}, ${yearLabel(e.year, yearOf(e.year).est)}` }),
          el("span", { class: "exc-line", text: line(e) }));
        open.addEventListener("click", () => dialog.open(e, items, { source: "sound" }));
        return el("li", {}, open, el("div", { class: "exc-listen" }, listenLink(e)));
      }));
    }
  }

  // ── Table view ──
  function drawTable(list, f, sum) {
    const table = document.getElementById("sound-table");
    document.getElementById("sound-table-summary").textContent = `Table view: medians by group, then ${list.length} songs, ${rangeLabel(state.range)}, sorted by ${f.label.toLowerCase()}`;
    const cols = ["Group", "Songs", "25th percentile", "Median", "75th percentile", ...(f.mid != null ? [`Above ${f.mid}`] : []), "Median vs all songs"];
    document.getElementById("sound-summary-table").replaceChildren(
      el("caption", { text: `${f.label} (${f.scale}) by ${state.group === "feeling" ? "main lyric feeling" : "genre"}, ${rangeLabel(state.range)}` }),
      el("thead", {}, el("tr", {}, ...cols.map(t => el("th", { scope: "col", text: t })))),
      el("tbody", {}, ...[sum.all, ...sum.rows].map(r => el("tr", {},
        el("th", { scope: "row", text: r.label }),
        el("td", { text: String(r.n) }),
        ...[r.q1, r.med, r.q3].map(v => el("td", { text: f.fmt(v) + f.unit })),
        ...(f.mid != null ? [el("td", { text: pct(r.above * 100, 0) })] : []),
        el("td", { text: r.id === "all" ? "—" : signed(gapOf(r.med, sum.all.med, f), f) })))));
    const sorted = list.slice().sort((a, b) => b.audio[f.key] - a.audio[f.key]);
    table.replaceChildren(
      el("thead", {}, el("tr", {}, ...["Song", "Year · rank", "Main lyric feeling", ...FEATURES.map(x => x.label)].map(t => el("th", { scope: "col", text: t })))),
      el("tbody", {}, ...sorted.map(e => {
        const btn = el("button", { type: "button", class: "link-btn", text: `${e.title} — ${e.artist}` });
        btn.addEventListener("click", () => dialog.open(e, sorted, { source: "sound" }));
        return el("tr", {},
          el("th", { scope: "row" }, btn),
          el("td", { text: `${yearLabel(e.year, yearOf(e.year).est)} · ${e.rank}` }),
          el("td", { text: FEELING[e.song.main].label }),
          ...FEATURES.map(x => el("td", { text: x.fmt(e.audio[x.key]) + x.unit })));
      })));
  }

  // Resize
  let lastW = 0;
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (w === lastW) return;
    lastW = w;
    render(false);
  }).observe(document.getElementById("sound"));
  render(false);
  return { songsFor, facts };
}
