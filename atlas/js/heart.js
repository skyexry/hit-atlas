// Track 01 · The heart of the chart. Linked views around one selected year.
import {
  FEELINGS, FEELING, NAMED_GENRES, GENRE_COLOR, genreBucket, COLORS,
  pct, yearLabel, el, showTip, hideTip, tipRow, anchorTip, textOn, statusText, reducedMotion,
} from "./core.js";
import { drawSongRecord, spiral, spiralPath } from "./record.js";

const SVGNS = "http://www.w3.org/2000/svg";
const FIVE = ["love", "joy", "sadness", "anger", "outside"];
const dur = () => (reducedMotion() ? 0 : 550);

export function initHeart(data, store, facts, dialog) {
  document.getElementById("heart-dek").textContent =
    "Follow one feeling across the years, then pick a year to see the songs behind it.";
  const records = crate(data, store, dialog);
  const shares = feelings(data, store);
  const views = [
    controls(data, store),
    lineChart(data, store, facts),
    records,
    shares,
    genrePie(data, store),
    genreViews(data, store),
    annualTable(data, store),
  ];
  store.subscribe((state, changed) => views.forEach(v => v.update(state, changed)));
  const crateDetails = document.getElementById("crate-disclosure");
  crateDetails.addEventListener("toggle", () => {
    if (crateDetails.open) views.forEach(v => v.resize?.(store.get()));
  });
  let raf = null, lastWidth = 0;
  new ResizeObserver(([entry]) => {
    const w = Math.round(entry.contentRect.width);
    if (w === lastWidth) return;
    lastWidth = w;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => views.forEach(v => v.resize && v.resize(store.get())));
  }).observe(document.getElementById("heart"));
  for (const [host, view] of [["crate", records], ["feel-bar", shares]]) {
    let width = 0;
    new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0 && next !== width) view.resize(store.get());
      width = next;
    }).observe(document.getElementById(host));
  }
}

const songShares = song => (song.shares
  ? FEELINGS.map((f, i) => ({ f, v: song.shares[i] })).filter(d => d.v >= 0.5).sort((a, b) => b.v - a.v)
  : []);

function entryTip(entry, est) {
  const song = entry.song;
  const nodes = [
    el("div", { class: "tt-head", text: `No. ${entry.rank} · ${entry.title}` }),
    el("div", { class: "tt-sub", text: `${entry.artist} · ${yearLabel(entry.year, est)} · ${entry.genres.join(", ")}` }),
  ];
  if (song.shares) {
    for (const d of songShares(song).slice(0, 4)) nodes.push(tipRow(d.f.color, pct(d.v, 0), d.f.label.toLowerCase()));
    if (song.sarcasm > 0) nodes.push(el("div", { class: "tt-note", text: `Sarcasm flagged in ${pct(song.sarcasm, 0)} of the lyric` }));
  } else {
    nodes.push(el("div", { class: "tt-note", text: statusText(song.status) }));
  }
  return nodes;
}

// ── Controls ────────────────────────────────────────────────────────────
function controls(data, store) {
  const years = data.years.map(y => y.year);
  const select = document.getElementById("year-select");
  for (const y of data.years) select.append(el("option", { value: y.year, text: y.est ? `${y.year} (estimate)` : String(y.year) }));
  select.addEventListener("change", () => store.set({ year: +select.value }));
  const prev = document.getElementById("year-prev"), next = document.getElementById("year-next");
  const shift = d => {
    const i = years.indexOf(store.get().year) + d;
    if (i >= 0 && i < years.length) store.set({ year: years[i] });
  };
  prev.addEventListener("click", () => shift(-1));
  next.addEventListener("click", () => shift(1));

  const chips = document.getElementById("emotion-chips");
  const all = el("button", { type: "button", class: "chip", "data-k": "" }, "All feelings");
  chips.append(all, ...FIVE.map(k => el("button", { type: "button", class: "chip", "data-k": k },
    el("i", { style: `background:${FEELING[k].color}` }), FEELING[k].label)));
  chips.addEventListener("click", evt => {
    const btn = evt.target.closest("button[data-k]");
    if (!btn) return;
    const k = btn.dataset.k || null;
    store.set({ emotion: store.get().emotion === k ? null : k });
  });
  // The crate's sort control sits in the crate header, beside the records it orders.
  const toggle = document.getElementById("crate-order");
  toggle.addEventListener("click", evt => {
    const btn = evt.target.closest("button[data-order]");
    if (btn) store.set({ order: btn.dataset.order });
  });
  return {
    update(state) {
      select.value = state.year;
      prev.disabled = state.year === years[0];
      next.disabled = state.year === years.at(-1);
      for (const b of chips.querySelectorAll("button")) b.setAttribute("aria-pressed", String((b.dataset.k || null) === state.emotion));
      for (const b of toggle.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.order === state.order));
    },
  };
}

// ── Line chart with leader ribbon and coverage strip ───────────────────────
function lineChart(data, store, facts) {
  const years = data.years;
  const svgNode = document.getElementById("lines");
  const svg = d3.select(svgNode);
  const root = svg.append("g");
  const gGrid = root.append("g").attr("class", "grid");
  const gEras = root.append("g");
  const gRibbon = root.append("g");
  const gAxis = root.append("g").attr("class", "axis");
  const gCov = root.append("g");
  const gBand = root.append("g");
  const gLines = root.append("g").attr("fill", "none").attr("stroke-linejoin", "round").attr("stroke-linecap", "round");
  const gEnd = root.append("g");
  const gDots = root.append("g");
  const gCursor = root.append("g").attr("pointer-events", "none");
  const overlay = root.append("rect").attr("fill", "transparent").style("cursor", "pointer");
  let x, y, innerW, innerH, bw, narrow;
  const at = k => FEELING[k].index;
  const pub = years.filter(d => !d.est);
  const lastPub = pub.at(-1), est = years.find(d => d.est);

  svgNode.setAttribute("tabindex", "0");
  const desc = document.getElementById("lines-desc");
  desc.textContent = `Line chart of lyric feeling shares from ${years[0].year} to ${years.at(-1).year}. Love led every year from ${facts.run1.from} to ${facts.run1.to}; joy led from ${facts.run2.from} to ${facts.run2.to}, peaking at ${pct(facts.joyPeak.shares[at("joy")])} in ${facts.joyPeak.year}; in ${facts.era3[0].year}–${facts.era3.at(-1).year} the lead stayed within ${facts.era3MaxMargin.toFixed(1)} points. Use the left and right arrow keys to change the selected year. All values are in the table view below.`;

  function layout() {
    const W = svgNode.parentNode.clientWidth;
    if (W < 120) return; // not laid out yet (background tab); the resize observer retries
    narrow = W < 640;
    const m = { top: 62, right: narrow ? 70 : 104, bottom: 70, left: narrow ? 34 : 42 };
    const H = narrow ? 330 : 420;
    innerW = W - m.left - m.right; innerH = H - m.top - m.bottom;
    svg.attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H);
    root.attr("transform", `translate(${m.left},${m.top})`);
    x = d3.scaleLinear([years[0].year, years.at(-1).year], [0, innerW]);
    y = d3.scaleLinear([0, 50], [innerH, 0]);
    bw = innerW / (years.length - 1);
    drawStatic();
  }

  function drawStatic() {
    // Grid + y labels
    const ticks = [0, 10, 20, 30, 40, 50];
    gGrid.selectAll("line").data(ticks).join("line").attr("x1", -6).attr("x2", innerW).attr("y1", d => y(d)).attr("y2", d => y(d));
    gGrid.selectAll("text").data(ticks).join("text").attr("x", -10).attr("y", d => y(d)).attr("dy", "0.32em")
      .attr("text-anchor", "end").attr("class", "axis-tick").style("font-size", "11px").style("fill", COLORS.ink2)
      .text(d => (d === 50 ? "50%" : d));

    // Eras
    const eras = [
      { from: facts.run1.from, to: facts.run1.to, label: narrow ? `Love · ${facts.run1.years.length}` : `Love leads · ${facts.run1.years.length} charts in a row` },
      { from: facts.run2.from, to: facts.run2.to, label: narrow ? `Joy · ${facts.run2.years.length}` : `Joy leads · ${facts.run2.years.length} in a row` },
      { from: facts.era3[0].year, to: facts.era3.at(-1).year, label: narrow ? "No leader" : "No clear leader" },
    ];
    const eg = gEras.selectAll("g.era").data(eras).join(enter => {
      const g = enter.append("g").attr("class", "era");
      g.append("line").attr("class", "era-rule");
      g.append("line").attr("class", "era-rule tick-a");
      g.append("line").attr("class", "era-rule tick-b");
      g.append("text").attr("class", "era-label");
      return g;
    });
    eg.select("line.era-rule:not(.tick-a):not(.tick-b)").attr("x1", d => x(d.from) - bw / 2).attr("x2", d => x(d.to) + bw / 2).attr("y1", -32).attr("y2", -32);
    eg.select(".tick-a").attr("x1", d => x(d.from) - bw / 2).attr("x2", d => x(d.from) - bw / 2).attr("y1", -32).attr("y2", -27);
    eg.select(".tick-b").attr("x1", d => x(d.to) + bw / 2).attr("x2", d => x(d.to) + bw / 2).attr("y1", -32).attr("y2", -27);
    eg.select("text").attr("x", d => x(d.from) - bw / 2).attr("y", -38).text(d => d.label);

    // Leader ribbon
    gRibbon.selectAll("rect").data(years).join("rect")
      .attr("x", d => x(d.year) - bw / 2 + 0.5).attr("width", Math.max(1, bw - 1.2))
      .attr("y", -22).attr("height", 11).attr("rx", 1)
      .attr("fill", d => FEELING[d.leader.key].color)
      .attr("fill-opacity", d => (d.est ? 0.45 : 1))
      .attr("stroke", d => (d.est ? FEELING[d.leader.key].color : null))
      .attr("stroke-dasharray", d => (d.est ? "2 1.5" : null));

    // X axis
    const xt = years.map(d => d.year).filter(v => v % 10 === 0);
    gAxis.attr("transform", `translate(0,${innerH})`);
    gAxis.selectAll("line.tk").data(xt).join("line").attr("class", "tk").attr("x1", d => x(d)).attr("x2", d => x(d)).attr("y1", 0).attr("y2", 5).attr("stroke", COLORS.rule);
    gAxis.selectAll("text.tl").data([...xt, est.year]).join("text").attr("class", "tl")
      .attr("x", d => x(d)).attr("y", 18).attr("text-anchor", "middle")
      .text(d => (d === est.year ? (narrow ? "’26e" : "2026 est.") : d));
    gAxis.selectAll("line.base").data([0]).join("line").attr("class", "base").attr("x1", 0).attr("x2", innerW).attr("stroke", COLORS.ink2);

    // Coverage strip
    const cy0 = innerH + 32, ch = 12;
    gCov.selectAll("rect.bg").data(years).join("rect").attr("class", "bg")
      .attr("x", d => x(d.year) - bw / 2 + 0.5).attr("width", Math.max(1, bw - 1.2)).attr("y", cy0).attr("height", ch).attr("fill", COLORS.paper3);
    gCov.selectAll("rect.fg").data(years).join("rect").attr("class", "fg")
      .attr("x", d => x(d.year) - bw / 2 + 0.5).attr("width", Math.max(1, bw - 1.2))
      .attr("y", d => cy0 + ch * (1 - d.annotated / d.songs)).attr("height", d => ch * d.annotated / d.songs).attr("fill", COLORS.coverage);
    const lo = d3.min(years, d => d.annotated / d.songs);
    gCov.selectAll("text").data([0]).join("text").attr("class", "cov-label").attr("x", 0).attr("y", cy0 + ch + 13)
      .text(narrow ? `Gray bars: songs annotated (${Math.round(lo * 100)}–100%)` : `Gray bars: share of each year’s songs with annotated lyrics (${Math.round(lo * 100)}–100%)`);

    // Lines
    const line = d3.line().x(d => x(d.year)).y(d => y(d.v));
    const series = FIVE.map(k => ({
      k,
      solid: pub.map(d => ({ year: d.year, v: d.shares[at(k)] })),
      dash: [lastPub, est].map(d => ({ year: d.year, v: d.shares[at(k)] })),
    }));
    gLines.selectAll("path.solid").data(series, d => d.k).join("path").attr("class", "solid").attr("d", d => line(d.solid));
    gLines.selectAll("path.dash").data(series, d => d.k).join("path").attr("class", "dash").attr("stroke-dasharray", "4 4").attr("d", d => line(d.dash));

    // End labels with simple collision dodging
    const ends = FIVE.map(k => ({ k, y: y(est.shares[at(k)]) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].ly = Math.max(ends[i].y, (ends[i - 1].ly ?? ends[i - 1].y) + 14);
    ends[0].ly = ends[0].y;
    const eg2 = gEnd.selectAll("g").data(ends, d => d.k).join(enter => {
      const g = enter.append("g");
      g.append("line").attr("stroke", COLORS.rule);
      g.append("text").attr("class", "end-label");
      return g;
    });
    eg2.select("line").attr("x1", innerW + 3).attr("x2", innerW + 9).attr("y1", d => d.y).attr("y2", d => d.ly);
    eg2.select("text").attr("x", innerW + 12).attr("y", d => d.ly).attr("dy", "0.32em").text(d => FEELING[d.k].label);

    overlay.attr("x", -bw / 2).attr("y", -26).attr("width", innerW + bw).attr("height", innerH + 26);
    update(store.get(), new Set(["year", "emotion"]));
  }

  function nearestYear(evt) {
    const [px] = d3.pointer(evt, root.node());
    const v = Math.round(x.invert(px));
    return Math.max(years[0].year, Math.min(years.at(-1).year, v));
  }
  function showCursor(yr, evt) {
    const d = data.yearMap.get(yr);
    gCursor.selectAll("line").data([yr]).join("line").attr("class", "cursor-line").attr("x1", x(yr)).attr("x2", x(yr)).attr("y1", -22).attr("y2", innerH);
    const rows = FIVE.map(k => ({ k, v: d.shares[at(k)] })).sort((a, b) => b.v - a.v);
    showTip([
      el("div", { class: "tt-head", text: d.est ? `${yr} · estimate` : String(yr) }),
      el("div", { class: "tt-sub", text: `${FEELING[d.leader.key].label} leads by ${d.leader.margin.toFixed(1)} pts` }),
      ...rows.map(r => tipRow(FEELING[r.k].color, pct(r.v), FEELING[r.k].label.toLowerCase())),
      el("div", { class: "tt-note", text: `${d.annotated} of ${d.songs} songs annotated · click to open` }),
    ], evt.clientX, evt.clientY);
  }
  function openCrate() {
    const details = document.getElementById("crate-disclosure");
    details.open = true;
    const summary = document.getElementById("crate-summary");
    summary.focus({ preventScroll: true });
    details.scrollIntoView({ block: "start", behavior: reducedMotion() ? "instant" : "smooth" });
    hideTip();
  }
  let dragging = false;
  overlay.on("pointermove", evt => {
    const yr = nearestYear(evt);
    if (dragging && yr !== store.get().year) store.set({ year: yr });
    showCursor(yr, evt);
  }).on("pointerleave", () => { gCursor.selectAll("*").remove(); hideTip(); })
    .on("pointerdown", evt => { dragging = true; overlay.node().setPointerCapture?.(evt.pointerId); store.set({ year: nearestYear(evt) }); })
    .on("pointerup pointercancel", () => { dragging = false; })
    .on("click", openCrate);
  svgNode.addEventListener("keydown", evt => {
    if (evt.key === "Enter") { evt.preventDefault(); openCrate(); return; }
    const ys = years.map(d => d.year), i = ys.indexOf(store.get().year);
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, Home: -i, End: ys.length - 1 - i };
    if (evt.key in moves) { evt.preventDefault(); const j = Math.max(0, Math.min(ys.length - 1, i + moves[evt.key])); store.set({ year: ys[j] }); }
  });

  function update(state, changed) {
    if (!x) return;
    const sel = data.yearMap.get(state.year);
    if (changed.has("year")) {
      gBand.selectAll("rect").data([state.year]).join("rect").attr("class", "select-band")
        .attr("x", x(state.year) - bw / 2).attr("width", bw).attr("y", -22).attr("height", innerH + 22);
      const pill = gBand.selectAll("g.pill").data([state.year]).join(enter => {
        const g = enter.append("g").attr("class", "pill");
        g.append("rect").attr("rx", 9).attr("height", 18).attr("y", 5).attr("fill", COLORS.ink);
        g.append("text").attr("y", 14).attr("dy", "0.32em").attr("text-anchor", "middle").attr("fill", COLORS.paper).style("font-size", "11.5px").style("font-weight", 800);
        return g;
      }).attr("transform", `translate(${x(state.year)},${innerH})`);
      const label = sel.est ? `${state.year} est.` : String(state.year);
      pill.select("text").text(label);
      const pw = label.length * 7 + 14;
      pill.select("rect").attr("x", -pw / 2).attr("width", pw);
      gAxis.selectAll("text.tl").attr("opacity", d => (Math.abs(x(d) - x(state.year)) < 34 ? 0 : 1));
      gDots.selectAll("circle").data(FIVE, k => k).join("circle").attr("r", 4.5).attr("stroke", COLORS.paper).attr("stroke-width", 2)
        .attr("cx", x(state.year)).attr("cy", k => y(sel.shares[at(k)]))
        .attr("fill", k => (sel.est ? COLORS.paper : FEELING[k].color))
        .attr("stroke", k => (sel.est ? FEELING[k].color : COLORS.paper));
      svgNode.setAttribute("aria-label", `Feelings over time. Selected ${label}: ` + FIVE.map(k => `${FEELING[k].label} ${pct(sel.shares[at(k)])}`).join(", "));
    }
    const f = state.emotion;
    const color = k => (!f || f === k ? FEELING[k].color : COLORS.muted);
    const width = k => (f === k ? 3 : k === "outside" ? 1.5 : 2);
    gLines.selectAll("path").attr("stroke", d => color(d.k)).attr("stroke-width", d => width(d.k))
      .attr("opacity", d => (!f || f === d.k ? 1 : 0.9));
    gLines.selectAll("path").filter(d => d.k === f).raise();
    gRibbon.selectAll("rect").attr("opacity", d => (!f || d.leader.key === f ? 1 : 0.18));
    gDots.selectAll("circle").attr("opacity", k => (!f || f === k ? 1 : 0.25));
  }

  return { update, resize: layout, init: layout() };
}

// ── Crate of records ────────────────────────────────────────────────────
function crate(data, store, dialog) {
  const host = document.getElementById("crate");
  const sub = document.getElementById("crate-sub");
  const bigYear = document.getElementById("big-year");
  const svg = document.createElementNS(SVGNS, "svg");
  svg.setAttribute("role", "group");
  host.append(svg);
  const legend = document.getElementById("legend-record");
  legend.setAttribute("viewBox", "-60 -60 120 120");
  let cols = 10, items = [], ordered = [], focusPos = 0, year = null;
  const CELL = 100;

  // Legend record: a neutral groove with start and end marks.
  (() => {
    const g = document.createElementNS(SVGNS, "g");
    legend.append(g);
    drawSongRecord(g, { segments: null }, { rank: 1 });
    const sp = spiral(44.5, 21.5, 5);
    const p = document.createElementNS(SVGNS, "path");
    p.setAttribute("d", spiralPath(sp, 0, 0.22)); p.setAttribute("stroke", FEELING.love.color);
    p.setAttribute("stroke-width", 3.5); p.setAttribute("fill", "none");
    g.insertBefore(p, g.querySelector(".label"));
    const a = document.createElementNS(SVGNS, "path");
    a.setAttribute("d", "M0,-58 L0,-47 M-4,-52 L0,-47 L4,-52");
    a.setAttribute("stroke", COLORS.ink); a.setAttribute("fill", "none"); a.setAttribute("stroke-width", 1.6);
    legend.append(a);
  })();

  const mainOrder = ["love", "joy", "sadness", "anger", "outside", "insufficient"];
  function sortEntries(entries, mode) {
    if (mode !== "feeling") return entries.slice();
    const g = e => (e.song.shares ? mainOrder.indexOf(e.song.main) : 99);
    return entries.slice().sort((a, b) => g(a) - g(b)
      || (b.song.shares && a.song.shares ? b.song.shares[FEELING[b.song.main].index] - a.song.shares[FEELING[a.song.main].index] : 0)
      || a.rank - b.rank);
  }
  const posOf = i => ({ x: (i % cols) * CELL + CELL / 2, y: Math.floor(i / cols) * CELL + CELL / 2 });
  function sizeSvg(n) {
    const rows = Math.ceil(n / cols);
    svg.setAttribute("viewBox", `0 0 ${cols * CELL} ${rows * CELL}`);
  }

  function build(state) {
    year = data.yearMap.get(state.year);
    const entries = data.entries.get(state.year);
    svg.replaceChildren();
    svg.setAttribute("aria-label", `${entries.length} records for ${yearLabel(state.year, year.est)}, use arrow keys to move between them`);
    items = entries.map(entry => {
      const g = document.createElementNS(SVGNS, "g");
      g.setAttribute("class", "rec");
      g.setAttribute("role", "button");
      g.setAttribute("tabindex", "-1");
      const shares = songShares(entry.song).slice(0, 3).map(d => `${d.f.label} ${pct(d.v, 0)}`).join(", ");
      g.setAttribute("aria-label", `No. ${entry.rank}, ${entry.title} by ${entry.artist}. ${entry.song.shares ? shares : statusText(entry.song.status)}`);
      const hit = document.createElementNS(SVGNS, "circle");
      hit.setAttribute("class", "hit"); hit.setAttribute("r", 50);
      const inner = document.createElementNS(SVGNS, "g");
      drawSongRecord(inner, entry.song, { rank: entry.rank, focus: state.emotion });
      const ring = document.createElementNS(SVGNS, "circle");
      ring.setAttribute("class", "focus-ring"); ring.setAttribute("r", 49.6);
      g.append(hit, inner, ring);
      svg.append(g);
      const item = { entry, g };
      g.addEventListener("pointerenter", evt => { g.classList.add("is-hover"); showTip(entryTip(entry, year.est), evt.clientX, evt.clientY); });
      g.addEventListener("pointermove", evt => showTip(entryTip(entry, year.est), evt.clientX, evt.clientY));
      g.addEventListener("pointerleave", () => { g.classList.remove("is-hover"); hideTip(); });
      g.addEventListener("click", () => { hideTip(); dialog.open(entry, ordered.map(o => o.entry)); });
      g.addEventListener("focus", () => anchorTip(entryTip(entry, year.est), g));
      g.addEventListener("blur", hideTip);
      g.addEventListener("keydown", evt => onKey(evt, item));
      return item;
    });
    focusPos = 0;
    place(state, false);
    const counts = d3.rollup(entries.filter(e => e.song.shares), v => v.length, e => e.song.main);
    const annotated = entries.filter(e => e.song.shares).length;
    sub.replaceChildren(
      `${entries.length} entries${entries.length > 100 ? " (two tied at No. 100)" : ""} · ${annotated} with annotated lyrics. Songs by main feeling: `,
      ...mainOrder.filter(k => counts.get(k)).flatMap((k, i) => [i ? ", " : "", el("b", { text: String(counts.get(k)) }), ` ${FEELING[k].label.toLowerCase()}`]));
    document.getElementById("crate-summary").textContent = `Browse the ${yearLabel(state.year, year.est)} records`;
    bigYear.replaceChildren(String(state.year), year.est ? el("small", { text: "estimate · through Nov 28" }) : el("small", { text: "Year-End Hot 100" }));
  }

  const colsFor = w => (w < 520 ? 5 : 10);
  function place(state, animate) {
    cols = colsFor(host.clientWidth);
    ordered = sortEntries(items.map(i => i.entry), state.order).map(e => items.find(i => i.entry === e));
    sizeSvg(ordered.length);
    ordered.forEach((it, i) => {
      const p = posOf(i);
      it.pos = i;
      if (animate && dur()) {
        d3.select(it.g).transition().duration(dur()).delay(i * 4).attr("transform", `translate(${p.x},${p.y})`);
      } else {
        it.g.setAttribute("transform", `translate(${p.x},${p.y})`);
      }
    });
    ordered.forEach((it, i) => it.g.setAttribute("tabindex", i === focusPos ? "0" : "-1"));
  }

  function onKey(evt, item) {
    const n = ordered.length;
    const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -item.pos, End: n - 1 - item.pos };
    if (evt.key in moves) {
      evt.preventDefault();
      const j = Math.max(0, Math.min(n - 1, item.pos + moves[evt.key]));
      focusPos = j;
      ordered.forEach((it, i) => it.g.setAttribute("tabindex", i === j ? "0" : "-1"));
      ordered[j].g.focus();
    } else if (evt.key === "Enter" || evt.key === " ") {
      evt.preventDefault();
      hideTip();
      dialog.open(item.entry, ordered.map(o => o.entry));
    }
  }

  function applyFocus(state) {
    for (const it of items) {
      for (const p of it.g.querySelectorAll(".grooves path[data-cat]")) {
        p.setAttribute("opacity", !state.emotion || p.dataset.cat === state.emotion ? 1 : 0.16);
      }
    }
  }
  function applyGenre(state) {
    for (const it of items) {
      const match = state.genre && it.entry.genres.some(g => genreBucket(g) === state.genre);
      it.g.classList.toggle("is-genre", !!match);
      it.g.style.opacity = state.genre && !match ? 0.28 : "";
    }
  }

  return {
    update(state, changed) {
      if (changed.has("year")) build(state);
      else if (changed.has("order")) place(state, true);
      if (changed.has("emotion") && !changed.has("year")) applyFocus(state);
      if (changed.has("genre") || changed.has("year")) applyGenre(state);
    },
    resize(state) {
      if (colsFor(host.clientWidth) !== cols && items.length) place(state, false);
    },
  };
}

// ── Feelings this year: tall segmented bar ───────────────────────────────
function feelings(data, store) {
  const host = document.getElementById("feel-bar");
  const legend = document.getElementById("feel-legend");
  const coverage = document.getElementById("feel-coverage");
  const svg = d3.select(host).append("svg").attr("role", "img");
  function render(state) {
    const yr = data.yearMap.get(state.year);
    const W = host.clientWidth || 360, H = 30, gap = 2;
    svg.attr("viewBox", `0 0 ${W} ${H + 4}`);
    const total = yr.shares.reduce((a, b) => a + b, 0);
    let acc = 0;
    const parts = FEELINGS.map((f, i) => {
      const w = (yr.shares[i] / total) * W;
      const d = { f, v: yr.shares[i], x: acc, w };
      acc += w;
      return d;
    });
    const label = d => pct(d.v, 0);
    const fits = d => d.w - gap >= label(d).length * 7.4 + 10;
    const g = svg.selectAll("g.part").data(parts, d => d.f.key).join(enter => {
      const g2 = enter.append("g").attr("class", "part");
      g2.append("rect").attr("rx", 4).attr("y", 2).attr("height", H);
      g2.append("text").attr("class", "seg-text").attr("y", 2 + H / 2).attr("dy", "0.34em");
      return g2;
    });
    g.select("rect").attr("x", d => d.x + (d.x ? gap / 2 : 0)).attr("width", d => Math.max(0, d.w - gap))
      .attr("fill", d => d.f.color)
      .attr("opacity", d => (!state.emotion || state.emotion === d.f.key ? 1 : 0.25));
    g.select("text").attr("x", d => d.x + 8).attr("fill", d => textOn(d.f.color)).text(d => (fits(d) ? label(d) : ""))
      .attr("opacity", d => (!state.emotion || state.emotion === d.f.key ? 1 : 0.4));
    g.on("pointermove", (evt, d) => showTip([tipRow(d.f.color, pct(d.v), d.f.long || d.f.label)], evt.clientX, evt.clientY)).on("pointerleave", hideTip);
    svg.attr("aria-label", `Feelings in ${yearLabel(state.year, yr.est)}: ` + parts.map(d => `${d.f.label} ${pct(d.v)}`).join(", "));
    legend.replaceChildren(...parts.map(d => el("li", {},
      el("i", { style: `background:${d.f.color}` }), d.f.label, fits(d) ? null : el("b", { text: pct(d.v) }))));
    const gaps = yr.gaps, bits = [];
    if (gaps.instrumental) bits.push(`${gaps.instrumental} instrumental`);
    if (gaps.missing) bits.push(`${gaps.missing} missing transcript${gaps.missing > 1 ? "s" : ""}`);
    if (gaps.unverified) bits.push(`${gaps.unverified} awaiting match review`);
    if (gaps.compound) bits.push(`${gaps.compound} compound single${gaps.compound > 1 ? "s" : ""}`);
    coverage.replaceChildren(
      `Averages the ${yr.annotated} of ${yr.songs} songs with annotated lyrics, each weighted equally.`,
      bits.length ? ` Not annotated (chart entries): ${bits.join(", ")}.` : " Every song is annotated.",
      ` Sarcasm is flagged in ${pct(yr.sarcasm)} of lyric text (${yr.sarcasmSongs} songs).`,
      yr.est ? ` ${data.meta.estimateNote}` : "");
  }
  return { update: (s, c) => { if (c.has("year") || c.has("emotion")) render(s); }, resize: render };
}

// ── Genres this year: pie (kept) + percentage list ───────────────────────
function genrePie(data, store) {
  const svg = d3.select("#genre-pie");
  const g = svg.append("g").attr("transform", "translate(120,120)");
  const gSlices = g.append("g"), gText = g.append("g");
  const list = document.getElementById("genre-list");
  const R = 112;
  const arc = d3.arc().innerRadius(0).outerRadius(R);
  const labelArc = d3.arc().innerRadius(R * 0.66).outerRadius(R * 0.66);
  const pie = d3.pie().sort(null).value(d => d.share);
  const order = [...NAMED_GENRES, "Other"];
  let current = [];

  function folded(yr) {
    const m = new Map(order.map(k => [k, 0]));
    const parts = [];
    for (const [name, v] of yr.genres) {
      const k = genreBucket(name);
      m.set(k, m.get(k) + v);
      if (k === "Other") parts.push([name, v]);
    }
    return { slices: order.map(name => ({ name, share: m.get(name) })), parts: parts.sort((a, b) => b[1] - a[1]) };
  }
  const toggle = name => store.set({ genre: store.get().genre === name ? null : name });

  function render(state, changed) {
    const yr = data.yearMap.get(state.year);
    const { slices, parts } = folded(yr);
    const arcs = pie(slices);
    const prev = new Map(current.map(a => [a.data.name, a]));
    current = arcs;
    const paths = gSlices.selectAll("path").data(arcs, d => d.data.name).join("path")
      .attr("class", "slice").attr("fill", d => GENRE_COLOR[d.data.name])
      .attr("stroke", COLORS.paper).attr("stroke-width", 2).attr("stroke-linejoin", "round")
      .attr("role", "button")
      .attr("aria-label", d => `${d.data.name} ${pct(d.data.share * 100)}`);
    if (changed.has("year") && dur() && prev.size) {
      paths.transition().duration(dur()).attrTween("d", function (d) {
        const p = prev.get(d.data.name) || { startAngle: d.startAngle, endAngle: d.startAngle };
        const i = d3.interpolate({ startAngle: p.startAngle, endAngle: p.endAngle }, { startAngle: d.startAngle, endAngle: d.endAngle });
        return t => arc(i(t));
      });
    } else paths.attr("d", arc);
    paths.attr("opacity", d => (!state.genre || state.genre === d.data.name ? 1 : 0.28))
      .on("click", (evt, d) => toggle(d.data.name))
      .on("pointermove", (evt, d) => showTip([tipRow(GENRE_COLOR[d.data.name], pct(d.data.share * 100), d.data.name)], evt.clientX, evt.clientY))
      .on("pointerleave", hideTip);
    gText.selectAll("text").data(arcs.filter(d => d.endAngle - d.startAngle > 0.42), d => d.data.name).join("text")
      .attr("class", "pie-pct").attr("text-anchor", "middle").attr("dy", "0.34em")
      .attr("transform", d => `translate(${labelArc.centroid(d)})`)
      .attr("fill", d => textOn(GENRE_COLOR[d.data.name]))
      .attr("opacity", d => (!state.genre || state.genre === d.data.name ? 1 : 0.3))
      .text(d => `${Math.round(d.data.share * 100)}%`);

    list.replaceChildren(...slices.map(s => {
      const btn = el("button", { type: "button", "aria-pressed": String(state.genre === s.name) },
        el("i", { style: `background:${GENRE_COLOR[s.name]}` }),
        el("span", { text: s.name }),
        el("span", { class: "pct", text: pct(s.share * 100) }));
      btn.addEventListener("click", () => toggle(s.name));
      const li = el("li", { class: s.share === 0 ? "zero" : null }, btn);
      if (s.name === "Other" && parts.length) {
        li.append(el("span", { class: "sub", text: parts.filter(p => p[1] >= 0.0005).map(([n, v]) => `${n} ${pct(v * 100)}`).join(" · ") }));
      }
      return li;
    }));
  }
  return { update: (s, c) => { if (c.has("year") || c.has("genre")) render(s, c); } };
}

// ── Genre over time: one 100% stack, or 14 small multiples on one scale ──
// Both views read the shared year and genre, so switching never loses the reader's place.
function genreViews(data, store) {
  const views = { stack: genreStack(data, store), multiples: multiples(data, store) };
  const wrap = { stack: document.getElementById("genre-stack-wrap"), multiples: document.getElementById("multiples") };
  const sub = document.getElementById("genre-view-sub");
  const SUBS = {
    stack: "What was charting alongside these lyrics. Hover to read a year, and select one to open its crate above. Pick a genre in the key to follow it.",
    multiples: "One scale for every panel. Hover to read a year across all genres, and select one to open its crate above.",
  };
  let view = "stack";
  const buttons = [...document.querySelectorAll("#genre-view button")];
  function show(v) {
    view = v;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.view === v));
    wrap.stack.hidden = v !== "stack";
    wrap.multiples.hidden = v !== "multiples";
    sub.textContent = SUBS[v];
    if (v === "stack") views.stack.resize(store.get());
  }
  for (const b of buttons) b.addEventListener("click", () => show(b.dataset.view));
  // The cross-year chart lives in a closed disclosure at the end of Track 01; it lays out when opened.
  const box = document.getElementById("genre-history");
  box.addEventListener("toggle", () => { if (box.open) show(view); });
  show(view);
  return {
    update: (s, c) => { views.stack.update(s, c); views.multiples.update(s, c); },
    resize: s => { if (view === "stack") views.stack.resize(s); },
    show, view: () => view,
  };
}

function genreStack(data, store) {
  const years = data.years;
  const keys = [...NAMED_GENRES, "Other"];
  const lastPub = years.filter(d => !d.est).at(-1).year;
  const svgNode = document.getElementById("genre-stack");
  const svg = d3.select(svgNode);
  const rows = years.map(y => {
    const r = { year: y.year, est: y.est, other: [] };
    for (const k of keys) r[k] = 0;
    for (const [name, v] of y.genres) {
      const b = genreBucket(name);
      r[b] += v;
      if (b === "Other" && v >= 0.0005) r.other.push([name, v]);
    }
    r.other.sort((a, b) => b[1] - a[1]);
    return r;
  });
  const byYear = new Map(rows.map(r => [r.year, r]));
  const series = d3.stack().keys(keys)(rows); // Pop at the baseline, Other on top, as in the pie's order
  const root = svg.append("g");
  const gAreas = root.append("g");
  const gGuide = root.append("g").attr("pointer-events", "none");
  const gEst = root.append("g").attr("pointer-events", "none");
  const gAxis = root.append("g").attr("class", "axis");
  const gY = root.append("g").attr("class", "axis");
  const gSel = root.append("g").attr("pointer-events", "none");
  const gLabels = root.append("g").attr("pointer-events", "none"); // names stay readable over the year line
  const gHover = root.append("g").attr("pointer-events", "none");
  const overlay = root.append("rect").attr("fill", "transparent").style("cursor", "pointer");
  let x = null, y, innerW, innerH, hoverYear = null;

  // Key: one chip per band, showing the selected (or hovered) year's share; it is also the genre control.
  const keyList = document.getElementById("genre-stack-key");
  const keyYear = el("li", { class: "key-year" });
  const chips = keys.map(k => {
    const value = el("b");
    const btn = el("button", { type: "button", "aria-pressed": "false" }, el("i", { style: `background:${GENRE_COLOR[k]}` }), el("span", { text: k }), value);
    btn.addEventListener("click", () => store.set({ genre: store.get().genre === k ? null : k }));
    keyList.append(el("li", {}, btn));
    return { k, btn, value };
  });
  keyList.prepend(keyYear);

  svgNode.setAttribute("tabindex", "0");
  document.getElementById("genre-stack-desc").textContent = `Stacked area chart: the genre mix of each year's Year-End Hot 100 entries from ${years[0].year} to ${years.at(-1).year}, every year summing to 100%. ${years.at(-1).year} is an estimate. Use the left and right arrow keys to change the selected year; the key above the chart and the genre list beside the pie give its exact shares.`;

  function layout() {
    const W = svgNode.parentNode.clientWidth;
    if (W < 120) return; // hidden or not laid out yet
    const narrow = W < 640;
    const m = { top: 26, right: 8, bottom: 26, left: 40 };
    const H = narrow ? 260 : 320;
    innerW = W - m.left - m.right; innerH = H - m.top - m.bottom;
    svg.attr("viewBox", `0 0 ${W} ${H}`).attr("width", W).attr("height", H);
    root.attr("transform", `translate(${m.left},${m.top})`);
    x = d3.scaleLinear([years[0].year, years.at(-1).year], [0, innerW]);
    y = d3.scaleLinear([0, 1], [innerH, 0]);
    const area = d3.area().x(d => x(d.data.year)).y0(d => y(d[0])).y1(d => y(d[1]));
    gAreas.selectAll("path").data(series, s => s.key).join("path")
      .attr("class", "stack-area").attr("d", area).attr("fill", s => GENRE_COLOR[s.key])
      .attr("stroke", COLORS.paper).attr("stroke-width", 1).attr("stroke-linejoin", "round");
    gGuide.selectAll("line").data([0.5]).join("line").attr("x1", 0).attr("x2", innerW).attr("y1", y(0.5)).attr("y2", y(0.5))
      .attr("stroke", COLORS.paper).attr("stroke-width", 1).attr("stroke-dasharray", "2 4").attr("opacity", 0.75);
    gEst.selectAll("rect").data([0]).join("rect").attr("x", x(lastPub)).attr("width", innerW - x(lastPub)).attr("y", 0).attr("height", innerH)
      .attr("fill", COLORS.paper).attr("opacity", 0.5);
    gEst.selectAll("text").data([0]).join("text").attr("class", "stack-est").attr("x", innerW).attr("y", -8).attr("text-anchor", "end")
      .text(`${years.at(-1).year} est.`);
    gAxis.attr("transform", `translate(0,${innerH})`)
      .call(d3.axisBottom(x).tickValues(d3.range(1960, years.at(-1).year + 1, narrow ? 20 : 10)).tickFormat(d3.format("d")).tickSize(4));
    gAxis.select(".domain").remove();
    gY.selectAll("text").data([0, 0.5, 1]).join("text").attr("x", -7).attr("y", d => y(d)).attr("dy", "0.32em").attr("text-anchor", "end")
      .text(d => `${d * 100}%`);
    // Direct labels sit where each band stays thickest under the whole label.
    const step = innerW / (years.length - 1);
    const labels = series.map(s => {
      const w = s.key.length * 6.4 + 10, half = Math.ceil(w / 2 / step);
      let best = null;
      for (let i = half + 1; i < s.length - half - 2; i++) {
        let minH = Infinity;
        for (let j = i - half; j <= i + half; j++) minH = Math.min(minH, y(s[j][0]) - y(s[j][1]));
        if (!best || minH > best.minH) best = { minH, i };
      }
      const d = s[best.i];
      return { key: s.key, minH: best.minH, x: x(d.data.year), y: (y(d[0]) + y(d[1])) / 2 };
    }).filter(l => l.minH >= 15);
    gLabels.selectAll("text").data(labels, l => l.key).join("text")
      .attr("class", "stack-label").attr("x", l => l.x).attr("y", l => l.y).attr("dy", "0.34em").attr("text-anchor", "middle")
      .attr("fill", l => textOn(GENRE_COLOR[l.key])).text(l => l.key);
    overlay.attr("x", -step / 2).attr("y", -m.top).attr("width", innerW + step).attr("height", innerH + m.top);
    paint(store.get(), true);
  }

  const nearest = evt => {
    const [px] = d3.pointer(evt, root.node());
    return Math.max(years[0].year, Math.min(years.at(-1).year, Math.round(x.invert(px))));
  };
  const bandAt = (evt, yr) => {
    const [, py] = d3.pointer(evt, root.node());
    const v = y.invert(py), i = years.findIndex(d => d.year === yr);
    const hit = series.find(s => v >= s[i][0] && v < s[i][1]);
    return hit ? hit.key : null;
  };
  overlay.on("pointermove", evt => {
    hoverYear = nearest(evt);
    const r = byYear.get(hoverYear), band = bandAt(evt, hoverYear);
    gHover.selectAll("line").data([hoverYear]).join("line").attr("class", "cursor-line").attr("stroke-dasharray", "3 3")
      .attr("x1", x(hoverYear)).attr("x2", x(hoverYear)).attr("y1", -4).attr("y2", innerH);
    showTip([
      el("div", { class: "tt-head", text: r.est ? `${hoverYear} · estimate` : String(hoverYear) }),
      ...[...keys].reverse().map(k => {
        const row = tipRow(GENRE_COLOR[k], pct(r[k] * 100), k);
        if (k === band) row.classList.add("is-on");
        return row;
      }),
      r.other.length ? el("div", { class: "tt-note", text: `Other: ${r.other.map(([n, v]) => `${n} ${pct(v * 100)}`).join(", ")}` }) : null,
      el("div", { class: "tt-note", text: "Click to select this year" }),
    ].filter(Boolean), evt.clientX, evt.clientY);
    paintKey(store.get());
  }).on("pointerleave", () => {
    hoverYear = null;
    gHover.selectAll("*").remove();
    hideTip();
    paintKey(store.get());
  }).on("click", evt => store.set({ year: nearest(evt) }));
  svgNode.addEventListener("keydown", evt => {
    const ys = years.map(d => d.year), i = ys.indexOf(store.get().year);
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, Home: -i, End: ys.length - 1 - i };
    if (evt.key in moves) { evt.preventDefault(); store.set({ year: ys[Math.max(0, Math.min(ys.length - 1, i + moves[evt.key]))] }); }
  });

  function paintKey(state) {
    const yr = hoverYear ?? state.year, r = byYear.get(yr);
    keyYear.textContent = r.est ? `${yr} est.` : String(yr);
    keyYear.classList.toggle("is-hover", hoverYear != null);
    for (const c of chips) {
      c.value.textContent = pct(r[c.k] * 100);
      c.btn.setAttribute("aria-pressed", String(state.genre === c.k));
    }
  }
  function paint(state, all = false, changed = null) {
    if (!x) { paintKey(state); return; }
    const yr = state.year, r = byYear.get(yr);
    if (all || changed.has("year")) {
      gSel.selectAll("line").data([yr]).join("line").attr("x1", x(yr)).attr("x2", x(yr)).attr("y1", -4).attr("y2", innerH)
        .attr("stroke", COLORS.ink).attr("stroke-width", 2);
      const label = r.est ? `${yr} est.` : String(yr);
      const pill = gSel.selectAll("g.pill").data([yr]).join(enter => {
        const g = enter.append("g").attr("class", "pill");
        g.append("rect").attr("rx", 8).attr("height", 16).attr("y", -22).attr("fill", COLORS.ink);
        g.append("text").attr("y", -14).attr("dy", "0.34em").attr("text-anchor", "middle").attr("fill", COLORS.paper).style("font-size", "11px").style("font-weight", 800);
        return g;
      });
      const pw = label.length * 6.8 + 14;
      const px = Math.max(pw / 2, Math.min(innerW - pw / 2, x(yr)));
      pill.attr("transform", `translate(${px},0)`);
      pill.select("text").text(label);
      pill.select("rect").attr("x", -pw / 2).attr("width", pw);
      gEst.select("text").attr("opacity", Math.abs(px - innerW) < pw + 50 ? 0 : 1);
      svgNode.setAttribute("aria-label", `Genre shares stacked to 100%. Selected ${label}: ` + keys.map(k => `${k} ${pct(r[k] * 100)}`).join(", "));
    }
    gAreas.selectAll("path").attr("opacity", s => (!state.genre || state.genre === s.key ? 1 : 0.24));
    gLabels.selectAll("text").attr("opacity", l => (!state.genre || state.genre === l.key ? 1 : 0.3));
    paintKey(state);
  }
  return {
    update: (s, c) => { if (c.has("year") || c.has("genre")) paint(s, false, c); },
    resize: () => layout(),
  };
}

// ── Genre small multiples (same scale, linked hover) ─────────────────────
function multiples(data, store) {
  const host = document.getElementById("multiples");
  const REST = ["Reggae", "Alternative", "Afrobeats", "Gospel", "Blues"];
  const panels = [...NAMED_GENRES, "Folk", "Funk", "Indie", "Disco", "Latin", "Dance/Electronic", "Reggae & rest"]
    .map(name => {
      const members = name === "Reggae & rest" ? REST : [name];
      return {
        name, members, bucket: NAMED_GENRES.includes(name) ? name : "Other",
        color: GENRE_COLOR[NAMED_GENRES.includes(name) ? name : "Other"],
        values: data.years.map(y => ({ year: y.year, est: y.est, v: members.reduce((t, m) => t + (y.genres.get(m) || 0), 0) })),
      };
    });
  const maxV = d3.max(panels, p => d3.max(p.values, d => d.v));
  const W = 160, H = 64;
  const x = d3.scaleLinear([data.years[0].year, data.years.at(-1).year], [2, W - 2]);
  const y = d3.scaleLinear([0, Math.ceil(maxV * 20) / 20], [H - 2, 4]);
  const area = d3.area().x(d => x(d.year)).y0(H - 2).y1(d => y(d.v));
  const line = d3.line().x(d => x(d.year)).y(d => y(d.v));
  let hoverYear = null;

  const nodes = panels.map(p => {
    const box = el("div", { class: "mult" });
    const title = el("div", { class: "mult-title" }, el("span", { text: p.name }), el("span", { class: "v" }));
    const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H + 12}`).attr("role", "img")
      .attr("aria-label", `${p.name} share of chart entries by year, peak ${pct(d3.max(p.values, d => d.v) * 100)}`);
    svg.append("line").attr("x1", 0).attr("x2", W).attr("y1", H - 2).attr("y2", H - 2).attr("stroke", COLORS.rule);
    svg.append("path").attr("d", area(p.values)).attr("fill", p.color).attr("fill-opacity", 0.16);
    svg.append("path").attr("d", line(p.values.filter(d => !d.est))).attr("fill", "none").attr("stroke", p.color).attr("stroke-width", 1.8);
    svg.append("path").attr("d", line(p.values.slice(-2))).attr("fill", "none").attr("stroke", p.color).attr("stroke-width", 1.8).attr("stroke-dasharray", "2 2");
    const mark = svg.append("g");
    mark.append("line").attr("class", "m-line").attr("y1", 2).attr("y2", H - 2).attr("stroke", COLORS.ink).attr("stroke-width", 1);
    mark.append("circle").attr("r", 3).attr("stroke", COLORS.paper).attr("stroke-width", 1.5).attr("fill", COLORS.ink);
    svg.append("text").attr("class", "mult-hover-year").attr("y", H + 10);
    box.append(title, svg.node());
    host.append(box);
    const yearAt = evt => {
      const [px] = d3.pointer(evt, svg.node()); // viewBox units
      return Math.max(data.years[0].year, Math.min(data.years.at(-1).year, Math.round(x.invert(px))));
    };
    svg.on("pointermove", evt => { hoverYear = yearAt(evt); paint(store.get()); })
      .on("pointerleave", () => { hoverYear = null; paint(store.get()); })
      .on("click", evt => store.set({ year: yearAt(evt) }));
    svg.style("cursor", "pointer");
    return { p, box, title, svg, mark };
  });

  function paint(state) {
    const yr = hoverYear ?? state.year;
    const i = data.years.findIndex(d => d.year === yr);
    for (const n of nodes) {
      const d = n.p.values[i];
      n.title.querySelector(".v").textContent = pct(d.v * 100);
      n.mark.select("line").attr("x1", x(yr)).attr("x2", x(yr)).attr("stroke-dasharray", hoverYear != null ? "2 2" : null);
      n.mark.select("circle").attr("cx", x(yr)).attr("cy", y(d.v)).attr("fill", d.est ? COLORS.paper : COLORS.ink).attr("stroke", d.est ? COLORS.ink : COLORS.paper);
      n.svg.select(".mult-hover-year").attr("x", Math.min(W - 34, Math.max(0, x(yr) - 14))).text(yearLabel(yr, d.est));
      n.box.classList.toggle("is-dim", !!state.genre && state.genre !== n.p.bucket);
    }
  }
  return { update: (s, c) => { if (c.has("year") || c.has("genre")) paint(s); } };
}

// ── Table view ──────────────────────────────────────────────────────────
function annualTable(data, store) {
  const table = document.getElementById("annual-table");
  const head = el("tr", {}, ...["Year", ...FEELINGS.map(f => f.label), "Leader", "Songs annotated", "Largest genre"].map(t => el("th", { scope: "col", text: t })));
  const rows = data.years.map(y => {
    const top = [...y.genres].sort((a, b) => b[1] - a[1])[0];
    return el("tr", { "data-year": y.year },
      el("th", { scope: "row", text: yearLabel(y.year, y.est) }),
      ...y.shares.map(v => el("td", { text: pct(v) })),
      el("td", { text: FEELING[y.leader.key].label }),
      el("td", { text: `${y.annotated} / ${y.songs}` }),
      el("td", { text: `${top[0]} ${pct(top[1] * 100)}` }));
  });
  table.append(el("thead", {}, head), el("tbody", {}, ...rows));
  return {
    update(state, changed) {
      if (!changed.has("year")) return;
      for (const r of rows) r.style.background = +r.dataset.year === state.year ? COLORS.paper3 : "";
    },
  };
}
