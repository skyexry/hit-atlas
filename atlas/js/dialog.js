// The shared song dialog: pull a record from any chapter, inspect its lyric, listen, compare its sound.
import {
  FEELINGS, FEELING, GENRE_COLOR, genreBucket, COLORS,
  pct, yearLabel, el, dataUrl, showTip, hideTip, tipRow, statusText, reducedMotion,
} from "./core.js";
import { drawSongRecord, spiralPath, largeGroove } from "./record.js";
import { fetchArtwork, embedFrame, spotifyTrackUrl, spotifySearchUrl } from "./listen.js";

const SVGNS = "http://www.w3.org/2000/svg";
const FIXTURES_URL = "local/lyric-fixtures.json"; // local review files only; never published
const AUDIO_YEAR_MIN = 30; // matched entries needed before a chart-year average is shown
const AUDIO_GENRE_MIN = 8; // matched entries of one genre in that year needed for a genre average
const AUDIO = [
  { key: "valence", label: "Valence", unit: "0–1", domain: [0, 1], dom: ["0", "1"], fmt: v => v.toFixed(2) },
  { key: "energy", label: "Energy", unit: "0–1", domain: [0, 1], dom: ["0", "1"], fmt: v => v.toFixed(2) },
  { key: "danceability", label: "Danceability", unit: "0–1", domain: [0, 1], dom: ["0", "1"], fmt: v => v.toFixed(2) },
  { key: "acousticness", label: "Acousticness", unit: "0–1", domain: [0, 1], dom: ["0", "1"], fmt: v => v.toFixed(2) },
  { key: "speechiness", label: "Speechiness", unit: "0–1", domain: [0, 1], dom: ["0", "1"], fmt: v => v.toFixed(2) },
  { key: "tempo", label: "Tempo", unit: "BPM", domain: [60, 210], dom: ["60", "210"], fmt: v => String(Math.round(v)) },
  { key: "loudness", label: "Loudness", unit: "dB", domain: [-20, 0], dom: ["−20", "0"], fmt: v => v.toFixed(1) },
];
const svgEl = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.append(n);
  return n;
};
const span = (a, b) => `${(a * 100).toFixed(1)}–${(b * 100).toFixed(1)}%`;
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

const songShares = song => (song.shares
  ? FEELINGS.map((f, i) => ({ f, v: song.shares[i] })).filter(d => d.v >= 0.5).sort((a, b) => b.v - a.v)
  : []);

// ── Local lyric fixtures, checked against the published annotation ─────────
let fixturesPromise = null;
async function localLyricFixture(songId) {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return null;
  if (!fixturesPromise) {
    fixturesPromise = fetch(FIXTURES_URL, { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .catch(() => null);
  }
  const fixtures = await fixturesPromise;
  if (!fixtures) return null;
  if (fixtures.songs?.[songId]) return fixtures.songs[songId];
  if (fixtures.perSong === false || (fixtures.ids && !fixtures.ids.includes(songId))) return null;
  try {
    const response = await fetch(`local/lyrics/${encodeURIComponent(songId)}.json`);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
const readerShards = new Map();
let excerptsPromise;
async function loadLyricFixture(songId, reviewSongs) {
  if (reviewSongs.has(songId)) return reviewSongs.get(songId);
  const local = await localLyricFixture(songId);
  if (local) return local;
  excerptsPromise ??= fetch(dataUrl("data/lyric-excerpts.json"))
    .then(response => {
      if (!response.ok) throw new Error("Lyric excerpts unavailable");
      return response.json();
    }).catch(() => { excerptsPromise = null; return {}; });
  const excerpt = (await excerptsPromise)[songId];
  if (excerpt) return excerpt;
  const shard = songId.slice(2, 4);
  if (!readerShards.has(shard)) {
    const request = fetch(dataUrl(`data/reader-lyrics/${shard}.json`))
      .then(response => {
        if (!response.ok) throw new Error("Lyric text unavailable");
        return response.json();
      })
      .catch(() => { readerShards.delete(shard); return {}; });
    readerShards.set(shard, request);
  }
  return (await readerShards.get(shard))[songId] ?? null;
}
// A transcript lines up when it has the same segments at the same lyric positions.
// Published positions are rounded to 0.1%, so boundaries may differ by up to 0.11 points.
function alignment(song, fixture) {
  if (!fixture) return { ok: false, kind: "none" };
  const a = song.segments, b = fixture.segments;
  if (!Array.isArray(b) || typeof fixture.source?.name !== "string")
    return { ok: false, kind: "mismatch", reason: "Incomplete transcript" };
  if (a.length !== b.length) return { ok: false, kind: "mismatch", reason: `The local transcript splits into ${b.length} segments; the annotation has ${a.length}` };
  for (let i = 0; i < a.length; i++) {
    const part = b[i];
    if (!part || !Number.isFinite(part.start) || !Number.isFinite(part.end) ||
        part.start < 0 || part.end > 1 || part.end <= part.start || typeof part.text !== "string") {
      return { ok: false, kind: "mismatch", reason: `Invalid transcript at segment ${i + 1}` };
    }
    if (Math.abs(a[i].start - b[i].start) > 0.0011 || Math.abs(a[i].end - b[i].end) > 0.0011) {
      return { ok: false, kind: "mismatch", reason: `Segment ${i + 1} spans ${span(b[i].start, b[i].end)} in the local transcript but ${span(a[i].start, a[i].end)} in the annotation` };
    }
  }
  return { ok: true, kind: "aligned" };
}

export function createSongDialog(data, store) {
  const dlg = document.getElementById("song-dialog");
  const rec = document.getElementById("sd-record");
  const $ = id => document.getElementById(id);
  const groove = largeGroove();
  let list = [], idx = 0, source = "crate", inspectorRequest = 0;
  // Inspector state: one selection shared by the record, the strip, and the turn buttons.
  // annOpen: the reader's own choice for "Annotation details" on this song (null until they toggle it).
  const ins = { song: null, entry: null, mode: "segment", index: 0, fixture: null, align: { ok: false, kind: "none" }, labels: [], annOpen: null };
  let reviewSongs = new Map();
  const reviewInput = $("sd-review-file"), reviewStatus = $("sd-review-status");
  reviewInput.addEventListener("change", async () => {
    const file = reviewInput.files[0];
    if (!file) return;
    reviewInput.disabled = true;
    reviewStatus.textContent = "Checking the lyric file…";
    try {
      const library = JSON.parse(await file.text()).songs;
      const next = new Map();
      for (const song of data.songs) {
        if (song.annotationSourceId || !song.segments) continue;
        const fixture = library?.[song.id];
        if (fixture && alignment(song, fixture).ok) next.set(song.id, fixture);
      }
      if (!next.size) throw new Error("No matching songs");
      reviewSongs = next;
      reviewStatus.textContent = `Loaded lyrics for ${next.size.toLocaleString("en-US")} songs in this tab.`;
      if (dlg.open && ins.entry) await mountInspector(ins.entry, ins.mode, ins.index);
    } catch {
      reviewStatus.textContent = "Choose a Hit Atlas lyric review JSON file with matching segment boundaries.";
    } finally {
      reviewInput.value = "";
      reviewInput.disabled = false;
    }
  });
  let hitLayer = null, selPath = null, groovePaths = [];
  // Step through the lyric one segment (or turn) at a time, beside what is being read.
  const pager = { box: $("sd-pager"), prev: $("sd-ins-prev"), next: $("sd-ins-next") };
  pager.prev.addEventListener("click", () => select(ins.mode, ins.index - 1));
  pager.next.addEventListener("click", () => select(ins.mode, ins.index + 1));

  // ── Section labels: published transcript markers first; a local fixture only fills gaps ──
  function sectionLabels(song, fixture, aligned) {
    let current = null;
    return song.segments.map((s, i) => {
      const f = aligned ? fixture.segments[i] : null;
      let l = null;
      if (s.label) l = { text: s.label, source: "transcript", start: s.labelStart };
      else if (f && f.label) l = { text: f.label, source: f.labelSource === "inferred" ? "inferred" : "transcript", start: true };
      if (!l) { current = null; return null; }
      if (l.start) { current = l; return l; }
      return { ...l, continues: !!current && current.text === l.text };
    });
  }

  function range() {
    const segs = ins.song.segments;
    if (ins.mode === "segment") { const s = segs[ins.index]; return { start: s.start, end: s.end, matching: [s] }; }
    const start = groove.bounds[ins.index], end = groove.bounds[ins.index + 1];
    return { start, end, matching: segs.filter(s => s.start < end && s.end > start) };
  }

  function select(mode, index, { focus = false, announce = true } = {}) {
    if (!ins.song || !ins.song.segments) return;
    const max = mode === "segment" ? ins.song.segments.length - 1 : groove.turns - 1;
    const changedMode = mode !== ins.mode || !hitLayer.childElementCount;
    ins.mode = mode;
    ins.index = Math.max(0, Math.min(max, index));
    if (changedMode) buildHits();
    paint(focus, announce);
  }

  function buildHits() {
    hitLayer.replaceChildren();
    const spans = ins.mode === "segment"
      ? ins.song.segments.map(s => [s.start, s.end])
      : groove.bounds.slice(0, -1).map((b, i) => [b, groove.bounds[i + 1]]);
    spans.forEach(([a, b], i) => {
      const hit = svgEl("path", { class: "sd-hit", d: spiralPath(groove.sp, a, b), "aria-hidden": "true" }, hitLayer);
      hit.addEventListener("click", () => select(ins.mode, i));
      hit.addEventListener("pointermove", evt => {
        const segs = ins.mode === "segment" ? [ins.song.segments[i]] : ins.song.segments.filter(s => s.start < b && s.end > a);
        showTip([
          el("div", { class: "tt-head", text: ins.mode === "segment" ? `${labelText(i)} · ${span(a, b)}` : `Turn ${i + 1} of ${groove.turns} · ${span(a, b)}` }),
          ...segs.slice(0, 4).map(s => tipRow(FEELING[s.cat].color, cap(s.astra || "insufficient evidence"), labelText(s.i))),
          el("div", { class: "tt-note", text: "Click to read this part" }),
        ], evt.clientX, evt.clientY);
      });
      hit.addEventListener("pointerleave", hideTip);
    });
  }

  const labelText = i => (ins.labels[i] ? ins.labels[i].text : `Segment ${i + 1}`);

  function paint(focus, announce) {
    const { start, end, matching } = range();
    const set = new Set(matching.map(s => s.i));
    groovePaths.forEach(p => p.classList.toggle("is-muted", !set.has(+p.dataset.i)));
    selPath.setAttribute("d", spiralPath(groove.sp, start, end));
    // Mode buttons, turn buttons, strip
    for (const b of document.querySelectorAll("#sd-modes button")) b.setAttribute("aria-pressed", String(b.dataset.mode === ins.mode));
    $("sd-ins-h").textContent = ins.mode === "segment" ? "Lyric segment" : "Full turn · one rotation of the record";
    $("sd-turns").hidden = ins.mode !== "turn";
    [...$("sd-turns").querySelectorAll("button")].forEach((b, i) => {
      const on = ins.mode === "turn" && i === ins.index;
      b.setAttribute("aria-pressed", String(on));
      b.tabIndex = (ins.mode === "turn" ? on : i === 0) ? 0 : -1;
    });
    const stripBtns = [...$("sd-strip").querySelectorAll("button")];
    stripBtns.forEach((b, i) => {
      b.setAttribute("aria-pressed", String(set.has(i)));
      b.tabIndex = (ins.mode === "segment" ? i === ins.index : i === matching[0].i) ? 0 : -1;
    });
    if (focus) {
      const target = ins.mode === "segment" ? stripBtns[ins.index] : $("sd-turns").querySelectorAll("button")[ins.index];
      target?.focus();
    }
    // At either end, the pager button that can still move keeps the focus.
    const unit = ins.mode === "segment" ? "segment" : "turn";
    const last = ins.mode === "segment" ? ins.song.segments.length - 1 : groove.turns - 1;
    const had = document.activeElement;
    pager.prev.disabled = ins.index <= 0;
    pager.next.disabled = ins.index >= last;
    pager.prev.setAttribute("aria-label", `Previous ${unit}`);
    pager.next.setAttribute("aria-label", `Next ${unit}`);
    if (had === pager.next && pager.next.disabled && !pager.prev.disabled) pager.prev.focus();
    if (had === pager.prev && pager.prev.disabled && !pager.next.disabled) pager.next.focus();
    placeRange(start, end);
    renderInspector(start, end, matching);
    if (announce) {
      $("sd-ins-status").textContent = ins.mode === "segment"
        ? `${labelText(ins.index)}, ${cap(matching[0].astra || "insufficient evidence")}, ${span(start, end)} of the lyric`
        : `Turn ${ins.index + 1}, ${matching.length} segment${matching.length > 1 ? "s" : ""}, ${span(start, end)} of the lyric`;
    }
  }

  // The main label first: Astra's own word, with the feeling it counts toward when the two differ.
  function mainChip(s) {
    const primary = FEELING[s.cat];
    const shown = s.astra ? cap(s.astra) : "Insufficient evidence";
    const differs = s.astra && primary.label.toLowerCase() !== s.astra;
    return el("span", { class: "emo-chip primary", style: `--tone:${primary.color}` },
      el("i"), shown, differs ? el("small", { text: ` · counts as ${primary.label.toLowerCase()}` }) : null);
  }

  // A section name where the transcript has one; otherwise the segment's number.
  function segName(i, { count = true } = {}) {
    const l = ins.labels[i], n = ins.song.segments.length;
    if (!l) return el("div", { class: "ins-title" }, el("span", { class: "sec-name" }, el("span", { class: "sec-text", text: `Segment ${i + 1} of ${n}` })));
    return el("div", { class: "ins-title" },
      el("span", { class: `sec-name${l.source === "inferred" ? " inferred" : ""}` }, el("span", { class: "sec-text", text: l.text + (l.continues ? " (continued)" : "") })),
      count ? el("span", { class: "ins-count", text: `Segment ${i + 1} of ${n}` }) : null);
  }
  const segNameText = i => (ins.labels[i] ? ins.labels[i].text + (ins.labels[i].continues ? " (continued)" : "") : `Segment ${i + 1}`);

  function lyricBlock(s) {
    if (!ins.align.ok) return null;
    const text = ins.fixture.segments[s.i].text;
    if (!text.trim()) return el("p", { class: "ins-unavailable", text: "No readable lyrics in this segment." });
    return el("p", { class: "ins-lyric", style: `--tone:${FEELING[s.cat].color}`, text });
  }

  // When the lines can't be shown, say so in plain words where they would be, and point to where
  // a reader can find the words to check the label (a search, labeled as one).
  function fallbackNote() {
    if (ins.align.ok) return null;
    if (ins.align.kind === "mismatch") {
      return el("p", { class: "ins-unavailable" }, "This transcript has different segment boundaries. Only Astra’s labels are shown.");
    }
    const q = encodeURIComponent(`${ins.entry.title} ${ins.entry.artist}`);
    return el("p", { class: "ins-unavailable" },
      "No matched text is loaded for this song. ",
      el("a", { href: `https://genius.com/search?q=${q}`, target: "_blank", rel: "noopener", text: "Find lyrics on Genius ↗" }), ".");
  }

  // Astra's note, where it left one (a few hundred segments): beside the label, so the reader can
  // weigh the label, the note and the lines together.
  const astraNote = sg => (sg.rationale ? el("p", { class: "ins-why" }, el("b", { text: "Astra’s note: " }), sg.rationale) : null);

  // Everything else Astra recorded, and where the names and lines come from, under one disclosure.
  function annotationDetails(segs) {
    const withNote = ins.mode !== "segment"; // a single segment shows its note above
    const rowsFor = sg => {
      const dl = el("dl", { class: "ann-list" });
      const add = (dt, ...dd) => dl.append(el("dt", { text: dt }), el("dd", {}, ...dd));
      add("Also labeled", ...(sg.secondary.length
        ? sg.secondary.map(o => el("span", { class: "emo-chip", style: `--tone:${FEELING[o.cat].color}` }, el("i"), cap(o.astra)))
        : ["No secondary labels"]));
      add("Sarcasm", sg.sarcasm ? "Flagged; this part of the groove is dotted" : "Not flagged");
      if (withNote && sg.rationale) add("Astra’s note", sg.rationale);
      const l = ins.labels[sg.i];
      add("Section name", !l ? "None in the transcript, so the segment is numbered" : l.source === "inferred" ? "Inferred from repeated lines (shown in italics)" : "Marked in the transcript");
      return dl;
    };
    const blocks = segs.length === 1 ? [rowsFor(segs[0])]
      : segs.map(sg => el("div", { class: "ann-block" }, el("p", { class: "ann-seg", text: segNameText(sg.i) }), rowsFor(sg)));
    const src = ins.fixture?.source;
    const source = ins.align.ok
      ? [`${src.name}. ${src.excerpt ? "Only the matching excerpt is shown." : (src.alignment || "Segment boundaries match the annotation") + "."} `,
        /^https?:\/\//i.test(src.url || "") ? el("a", { href: src.url, target: "_blank", rel: "noopener", text: "Source ↗" }) : null]
      : ins.align.kind === "mismatch" ? [`Hidden. ${ins.align.reason}.`] : ["Positions are shares of the lyric’s characters."];
    const summary = el("summary", { text: "Annotation details" });
    const details = el("details", { class: "ann-details" }, summary, ...blocks,
      el("dl", { class: "ann-list ann-source" }, el("dt", { text: "Lyric lines" }), el("dd", {}, ...source)));
    // Closed until the reader opens it; after that, their choice holds for this song.
    details.open = ins.annOpen ?? false;
    summary.addEventListener("click", () => { ins.annOpen = !details.open; });
    return details;
  }

  function renderInspector(start, end, matching) {
    const box = $("sd-inspector");
    const parts = [];
    if (ins.mode === "segment") {
      const sg = matching[0];
      parts.push(el("header", { class: "ins-head" }, segName(sg.i),
        el("p", { class: "ins-pos", text: `${span(start, end)} of the lyric` }),
        el("div", { class: "ins-chips" }, el("span", { class: "ins-label-k", text: "Astra’s label" }), mainChip(sg))));
      parts.push(lyricBlock(sg), astraNote(sg), fallbackNote());
    } else {
      parts.push(el("header", { class: "ins-head" },
        el("div", { class: "ins-title" }, el("span", { class: "sec-name", text: `Turn ${ins.index + 1} of ${groove.turns}` }),
          el("span", { class: "ins-count", text: `crosses ${matching.length} segment${matching.length > 1 ? "s" : ""}` })),
        el("p", { class: "ins-pos", text: `${span(start, end)} of the lyric · one rotation of the record; outer turns hold more of the lyric than inner ones` })));
      for (const sg of matching) {
        parts.push(el("article", { class: "ins-frag", style: `--tone:${FEELING[sg.cat].color}` },
          segName(sg.i),
          el("p", { class: "ins-pos", text: `${span(sg.start, sg.end)} of the lyric` }),
          el("div", { class: "ins-chips" }, mainChip(sg)),
          lyricBlock(sg)));
      }
      parts.push(fallbackNote());
    }
    parts.push(annotationDetails(matching));
    box.replaceChildren(...parts.filter(Boolean));
  }

  function buildStrip(song) {
    const strip = $("sd-strip"), secs = $("sd-sections"), turns = $("sd-turns");
    strip.replaceChildren(); secs.replaceChildren(); turns.replaceChildren();
    if (!song.segments) {
      strip.append(el("div", { class: "sd-strip-empty", text: statusText(song.status) }));
      return;
    }
    song.segments.forEach((s, i) => {
      const l = ins.labels[i];
      const b = el("button", {
        type: "button", class: `sd-seg${s.sarcasm ? " sarc" : ""}`,
        style: `flex-basis:${(s.end - s.start) * 100}%;--tone:${FEELING[s.cat].color}`,
        "aria-label": `${labelText(i)}${l && l.source === "inferred" ? " (inferred)" : ""}, ${cap(s.astra || "insufficient evidence")}${s.sarcasm ? ", sarcasm flagged" : ""}, ${span(s.start, s.end)}`,
      });
      b.addEventListener("click", () => select("segment", i));
      b.addEventListener("keydown", evt => stripKey(evt, i));
      b.addEventListener("pointermove", evt => showTip([
        el("div", { class: "tt-head", text: `${labelText(i)} · ${span(s.start, s.end)}` }),
        tipRow(FEELING[s.cat].color, cap(s.astra || "insufficient evidence"), s.secondary.length ? `also ${s.secondary.map(o => o.astra).join(", ")}` : ""),
        s.sarcasm ? el("div", { class: "tt-note", text: "Sarcasm flagged" }) : null,
      ].filter(Boolean), evt.clientX, evt.clientY));
      b.addEventListener("pointerleave", hideTip);
      strip.append(b);
      // Section names above the strip where there is room; every start gets a tick.
      if (l && l.start) {
        secs.append(el("span", {
          class: `sd-sec${l.source === "inferred" ? " inferred" : ""}`, "data-i": i,
          "data-name": l.text.replace("Pre-Chorus", "Pre").replace("Post-Chorus", "Post"),
        }));
      }
    });
    fitSections();
    turns.append(el("span", { class: "micro", text: "Turn" }));
    for (let i = 0; i < groove.turns; i++) {
      const b = el("button", { type: "button", "aria-label": `Turn ${i + 1}, ${span(groove.bounds[i], groove.bounds[i + 1])} of the lyric` }, String(i + 1));
      b.addEventListener("click", () => select("turn", i));
      b.addEventListener("keydown", evt => turnKey(evt, i));
      turns.append(b);
    }
  }

  // Strip geometry: lyric position → x inside the strip, following the buttons (gaps included).
  function stripX(p) {
    const segs = ins.song.segments, btns = $("sd-strip").children;
    let k = segs.findIndex(s => p <= s.end);
    if (k < 0) k = segs.length - 1;
    const s = segs[k], b = btns[k];
    const f = s.end > s.start ? Math.min(1, Math.max(0, (p - s.start) / (s.end - s.start))) : 0;
    return b.offsetLeft + f * b.offsetWidth;
  }
  function placeRange(start, end) {
    const bar = $("sd-range");
    if (!ins.song || !ins.song.segments || !$("sd-strip").children.length) { bar.hidden = true; return; }
    const x0 = stripX(start), x1 = stripX(end);
    bar.hidden = false;
    bar.style.left = `${x0}px`;
    bar.style.width = `${Math.max(3, x1 - x0)}px`;
  }
  // Every section start keeps its tick; a name prints only where it clears the previous one.
  function fitSections() {
    const secs = $("sd-sections");
    const box = secs.getBoundingClientRect();
    if (!box.width || !ins.song || !ins.song.segments) return;
    const btns = $("sd-strip").children;
    let lastRight = -Infinity;
    for (const t of secs.children) {
      t.style.left = `${btns[+t.dataset.i].offsetLeft}px`;
      t.classList.remove("end");
      t.textContent = t.dataset.name;
      let r = t.getBoundingClientRect();
      if (r.right > box.right) { t.classList.add("end"); r = t.getBoundingClientRect(); }
      if (r.left < lastRight + 6) t.textContent = "";
      else lastRight = r.right;
    }
    const sel = ins.song.segments.length ? range() : null;
    if (sel) placeRange(sel.start, sel.end);
  }
  new ResizeObserver(() => fitSections()).observe($("sd-sections"));

  function stripKey(evt, i) {
    const n = ins.song.segments.length;
    const moves = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -i, End: n - 1 - i };
    if (evt.key in moves) { evt.preventDefault(); select("segment", i + moves[evt.key], { focus: true }); }
  }
  function turnKey(evt, i) {
    const moves = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -i, End: groove.turns - 1 - i };
    if (evt.key in moves) { evt.preventDefault(); select("turn", i + moves[evt.key], { focus: true }); }
  }

  // Switching modes keeps the reader in the same place in the lyric.
  function switchMode(mode) {
    if (!ins.song || !ins.song.segments || mode === ins.mode) return;
    if (mode === "turn") {
      const s = ins.song.segments[ins.index];
      const mid = (s.start + s.end) / 2;
      select("turn", Math.max(0, groove.bounds.findIndex((v, i) => i > 0 && mid < v) - 1));
    } else {
      const a = groove.bounds[ins.index];
      select("segment", Math.max(0, ins.song.segments.findIndex(s => s.end > a)));
    }
  }
  for (const b of document.querySelectorAll("#sd-modes button")) b.addEventListener("click", () => switchMode(b.dataset.mode));
  rec.addEventListener("keydown", evt => {
    if (!ins.song?.segments || $("sd-modes").hidden) return;
    const moves = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (evt.key in moves) { evt.preventDefault(); select(ins.mode, ins.index + moves[evt.key]); }
    if (evt.key === "t" || evt.key === "T") switchMode(ins.mode === "turn" ? "segment" : "turn");
  });

  // The strip key names only the kinds of section names this song has.
  function setKey() {
    const kinds = new Set(ins.labels.filter(Boolean).map(l => l.source));
    $("sd-key-names").hidden = !kinds.size;
    $("sd-key-transcript").hidden = !kinds.has("transcript");
    $("sd-key-inferred").hidden = !kinds.has("inferred");
    $("sd-key-dot").hidden = kinds.size < 2;
  }

  async function mountInspector(entry, mode = "segment", index = 0) {
    const request = ++inspectorRequest;
    const song = entry.song;
    ins.song = song; ins.entry = entry; ins.mode = "segment"; ins.index = 0; ins.annOpen = null;
    $("sd-key-sarcasm").hidden = !song.segments?.some(s => s.sarcasm);
    const box = $("sd-inspector"), lead = $("sd-ins-lead");
    $("sd-ins-h").textContent = "Lyric segment";
    $("sd-modes").hidden = true;
    $("sd-turns").hidden = true;
    $("sd-range").hidden = true;
    pager.box.hidden = true;
    lead.hidden = true;
    $("sd-review").hidden = true;
    if (!song.segments) {
      ins.labels = [];
      buildStrip(song);
      setKey();
      box.replaceChildren(el("div", { class: "ins-unavailable" }, el("b", { text: "Nothing to inspect on this record." }), ` ${statusText(song.status)}.`));
      return;
    }
    $("sd-strip").replaceChildren();
    $("sd-sections").replaceChildren();
    $("sd-key-names").hidden = true;
    box.replaceChildren(el("p", { class: "fine", text: "Loading lyric segments…" }));
    const fixture = await loadLyricFixture(song.annotationSourceId || song.id, reviewSongs);
    if (request !== inspectorRequest || !dlg.open) return;
    $("sd-modes").hidden = false;
    pager.box.hidden = false;
    ins.fixture = fixture;
    ins.align = alignment(song, ins.fixture);
    ins.labels = sectionLabels(song, ins.fixture, ins.align.ok);
    // How the labels were made, and what the reader can do with them, before the first segment.
    const n = song.segments.length;
    lead.textContent = `Astra read the whole lyric, then labeled ${n === 1 ? "its one segment" : `each of its ${n} segments`}. ` + (ins.align.ok
      ? "Select a part of the record or the strip to read its lines and judge the label for yourself."
      : "Select a part of the record or the strip to see how Astra labeled it.");
    if (fixture?.source?.excerpt && ins.align.ok) lead.textContent = "Select a segment to read a matching excerpt from the public-domain hymn.";
    $("sd-review").hidden = ins.align.ok && !fixture.source.excerpt && !reviewSongs.size;
    lead.hidden = false;
    buildStrip(song);
    setKey();
    hitLayer.replaceChildren();
    select(mode, index, { announce: false });
  }

  // ── Render ──
  function render(entry) {
    const song = entry.song;
    const est = data.yearMap.get(entry.year).est;
    $("sd-rank").replaceChildren(`No. ${entry.rank}`, el("small", { text: yearLabel(entry.year, est) }));
    $("sd-title").textContent = entry.title;
    $("sd-artist").textContent = entry.artist;
    $("sd-genres").replaceChildren(...entry.genres.map(gn => el("span", { class: "g-chip" },
      el("i", { style: `background:${GENRE_COLOR[genreBucket(gn)]}` }), gn)));

    rec.replaceChildren();
    const g = svgEl("g", { transform: "translate(200,200)" }, rec);
    drawSongRecord(g, song, { size: "large", rank: entry.rank, year: entry.year, est });
    groovePaths = [...g.querySelectorAll(".grooves path[data-i]")];
    selPath = svgEl("path", { class: "sd-selection", fill: "none" });
    g.insertBefore(selPath, g.querySelector(".grooves"));
    hitLayer = svgEl("g", { class: "sd-hits" }, g);
    rec.setAttribute("tabindex", song.segments ? "0" : "-1");
    $("sd-record-desc").textContent = song.segments
      ? `Record for ${entry.title}: ${song.segments.length} lyric segments from the outer edge to the label. ` + songShares(song).map(d => `${d.f.label} ${pct(d.v, 0)}`).join(", ") + ". Use the strip below or the arrow keys to select a segment."
      : `${entry.title}: ${statusText(song.status)}.`;
    mountInspector(entry);

    const feel = $("sd-feel");
    if (song.shares) {
      const outside = d3.rollups(song.segments.filter(s => s.cat === "outside"), v => d3.sum(v, s => (s.end - s.start) * 100), s => s.astra)
        .sort((a, b) => b[1] - a[1]);
      feel.replaceChildren(...[
        thinBar(song.shares),
        el("ul", { class: "sd-feel-list" }, ...FEELINGS.map((f, i) => ({ f, v: song.shares[i] })).filter(d => d.v > 0).sort((a, b) => b.v - a.v).map(d =>
          el("li", {}, el("i", { style: `background:${d.f.color}` }),
            el("span", {}, d.f.label, d.f.key === "outside" && outside.length ? el("span", { class: "orig", text: ` · ${outside.map(([k, v]) => `${k} ${pct(v, 0)}`).join(", ")}` }) : null),
            el("span", { class: "pct", text: pct(d.v) })))),
        song.sarcasm > 0 ? el("p", { class: "fine", text: `Sarcasm is flagged in ${pct(song.sarcasm, 0)} of the lyric (dotted on the record and the strip).` }) : null,
      ].filter(Boolean));
    } else {
      feel.replaceChildren(el("p", { class: "fine", text: `${statusText(song.status)}. This record is shown with plain grooves and is left out of the year’s averages.` }));
    }

    renderListen(entry);
    renderAudio(entry);
    // Both chart credits identify the same HUNTR/X recording.
    const goldenIds = ["S_56c613d46f1c8488", "S_466ca4212f2682e0"];
    const related = goldenIds.includes(song.id)
      ? data.songs.find(other => other.id !== song.id && goldenIds.includes(other.id))
      : null;
    if (related) {
      feel.append(externalLink("https://music.apple.com/us/song/1867308470", "Read Golden’s lyrics on Apple Music", "opens in a new tab"));
    }
    const others = [...song.appearances, ...(related?.appearances || [])].filter(a => a.year !== entry.year);
    $("sd-history").textContent = others.length ? `Also on the chart: ${others.map(a => `${yearLabel(a.year, data.yearMap.get(a.year).est)} (No. ${a.rank})`).join(", ")}` : "";
    $("sd-prev").disabled = idx === 0;
    $("sd-next").disabled = idx === list.length - 1;
    const toCrate = $("sd-crate");
    toCrate.hidden = source === "crate";
    toCrate.textContent = `Open the ${yearLabel(entry.year, est)} crate`;
  }

  // ── Listen: one area. Cover and an in-page preview button, or the player that replaces both. ──
  // "Play preview here" stays on this page; "Open in Spotify ↗" leaves it. Unmatched entries get a
  // search link that says it is a search, not a verified match.
  function renderListen(entry) {
    const box = $("sd-listen");
    if (!entry.spotify) {
      box.replaceChildren(el("div", { class: "lc lc-none" },
        el("div", { class: "lc-actions" },
          el("p", { class: "lc-title", text: "No matched recording" }),
          el("p", { class: "lc-note", text: "Hit Atlas couldn’t verify this entry’s recording, so there’s no preview here." }),
          externalLink(spotifySearchUrl(entry.title, entry.artist), "Search Spotify", "search results, not a verified match; opens in a new tab"))));
      return;
    }
    const cover = el("div", { class: "lc-cover", "aria-hidden": "true" }, coverGlyph(entry.song));
    const preview = el("button", { type: "button", class: "lc-preview" },
      el("span", { class: "lc-play", "aria-hidden": "true", text: "▶" }), "Play preview here");
    const card = el("div", { class: "lc" }, cover, el("div", { class: "lc-actions" },
      el("p", { class: "lc-title", text: "Matched recording" }),
      preview,
      el("p", { class: "lc-note", text: "Plays on this page: a short preview, or the full track if you’re signed in to Spotify." }),
      externalLink(spotifyTrackUrl(entry.spotify), "Open in Spotify", "opens in a new tab")));
    preview.addEventListener("click", () => {
      document.dispatchEvent(new CustomEvent("hit-atlas:audio", { detail: { source: "dialog" } }));
      const frame = embedFrame(entry.spotify, entry.title);
      const close = el("button", { type: "button", class: "lc-close" }, "Close player");
      // The player carries its own cover, title, and play control, so it replaces ours rather than sitting beside it.
      card.replaceChildren(el("div", { class: "lc-player" },
        el("div", { class: "lc-frame" }, el("p", { class: "lc-wait", text: "Loading the Spotify player… If it stays empty, use Open in Spotify." }), frame),
        el("div", { class: "lc-under" }, externalLink(spotifyTrackUrl(entry.spotify), "Open in Spotify", "opens in a new tab"), close)));
      card.classList.add("is-playing");
      close.addEventListener("click", () => { renderListen(entry); $("sd-listen").querySelector(".lc-preview")?.focus(); });
      close.focus();
    });
    box.replaceChildren(card);
    fetchArtwork(entry.spotify).then(art => {
      if (!art || list[idx] !== entry || !cover.isConnected) return;
      const img = el("img", { src: art.src, alt: "", width: 112, height: 112 });
      img.addEventListener("load", () => { cover.replaceChildren(img); cover.classList.add("has-art"); }, { once: true });
    });
  }
  function externalLink(href, text, note) {
    return el("a", { class: "lc-link", href, target: "_blank", rel: "noopener" },
      text, el("span", { class: "lc-arrow", "aria-hidden": "true", text: " ↗" }), el("span", { class: "sr-only", text: ` (${note})` }));
  }
  // Until (or unless) the cover art arrives, the song's own lyric record stands in for it.
  function coverGlyph(song) {
    const svg = svgEl("svg", { viewBox: "-50 -50 100 100", class: "lc-glyph" });
    drawSongRecord(svgEl("g", {}, svg), song, { size: "small" });
    return svg;
  }

  // ── Sound: the matched recording against its chart year and one of its genres ──
  // Averages count every matched entry of that chart year once, including this one, in original units.
  let audioGenre = null; // the reader's genre choice, kept while browsing records
  function renderAudio(entry) {
    const box = $("sd-audio");
    if (!entry.audio) {
      const y = data.yearMap.get(entry.year);
      box.replaceChildren(el("p", { class: "fine", style: "margin:0", text: `No matched ReccoBeats recording for this entry. ${y.audio && y.audio.matched ? `${y.audio.matched} of ${y.entries} entries in ${yearLabel(entry.year, y.est)} ${y.audio.matched === 1 ? "has" : "have"} one;` : "Audio matching"} coverage is dense only for 2020–2026.` }));
      return;
    }
    const y = data.yearMap.get(entry.year);
    const yl = yearLabel(entry.year, y.est);
    const pool = data.entries.get(entry.year).filter(e => e.audio);
    const yearOk = pool.length >= AUDIO_YEAR_MIN;
    const genres = entry.genres.map(g => ({ g, members: pool.filter(e => e.genres.includes(g)) }));
    const usable = genres.filter(d => d.members.length >= AUDIO_GENRE_MIN);
    const want = [audioGenre, store.get().genre].find(g => g && usable.some(d => d.g === g));
    const chosen = yearOk ? (usable.find(d => d.g === want) || usable[0] || null) : null;
    const mean = (es, k) => d3.mean(es, e => e.audio[k]);

    const chips = el("span", { class: "ac-genres", role: "group", "aria-label": "Genre to compare with" }, ...genres.map(d => {
      const ok = yearOk && d.members.length >= AUDIO_GENRE_MIN;
      const b = el("button", {
        type: "button", class: "chip chip-sm", "aria-pressed": String(chosen === d), disabled: !ok,
        title: ok ? null : `Only ${d.members.length} matched ${d.g} entries in ${yl}; at least ${AUDIO_GENRE_MIN} are needed`,
      }, el("i", { class: "chip-swatch", style: `background:${GENRE_COLOR[genreBucket(d.g)]}` }), d.g, el("small", { text: ` ${d.members.length}` }));
      b.addEventListener("click", () => { audioGenre = chosen === d ? "" : d.g; renderAudio(entry); });
      return b;
    }));
    const key = el("div", { class: "ac-key" },
      el("span", { class: "ac-k" }, el("i", { class: "ac-dot", "aria-hidden": "true" }), "This song"),
      yearOk
        ? el("span", { class: "ac-k" }, el("i", { class: "ac-tick", "aria-hidden": "true" }), `${yl} average · ${pool.length} of ${y.entries} entries matched`)
        : el("span", { class: "ac-k ac-off", text: `No ${yl} average: only ${pool.length} of ${y.entries} entries ${pool.length === 1 ? "has" : "have"} matched audio (${AUDIO_YEAR_MIN} needed)` }),
      yearOk ? el("span", { class: "ac-k" }, el("i", { class: "ac-dia", style: chosen ? `background:${GENRE_COLOR[genreBucket(chosen.g)]}` : null, "aria-hidden": "true" }),
        chosen ? `${chosen.g} in ${yl} · ${chosen.members.length} entries` : "Genre average", chips) : null);

    const head = el("tr", {},
      el("th", { scope: "col", class: "ac-c-m", text: "Measure" }),
      el("th", { scope: "col", class: "ac-c-s", "aria-hidden": "true" }),
      el("th", { scope: "col", class: "ac-c-v", text: "This song" }),
      el("th", { scope: "col", class: "ac-c-v", text: yearOk ? `${yl} avg` : "Year avg" }),
      el("th", { scope: "col", class: "ac-c-g", text: chosen ? `${chosen.g} avg` : "Genre avg" }));
    const rows = AUDIO.map(m => {
      const v = entry.audio[m.key];
      const yv = yearOk ? mean(pool, m.key) : null;
      const gv = chosen ? mean(chosen.members, m.key) : null;
      return el("tr", {},
        el("th", { scope: "row" }, m.label, el("small", { text: ` ${m.unit}` })),
        el("td", { class: "ac-strip", "aria-hidden": "true" }, audioStrip(m, v, yv, gv, chosen ? GENRE_COLOR[genreBucket(chosen.g)] : null)),
        el("td", { class: "ac-v ac-song", text: m.fmt(v) }),
        el("td", { class: "ac-v", text: yv == null ? "—" : m.fmt(yv) }),
        el("td", { class: "ac-v", text: gv == null ? "—" : m.fmt(gv) }));
    });
    box.replaceChildren(...[
      el("p", { class: "fine ac-lede", text: "ReccoBeats measures of the matched recording. Averages count each matched entry of the chart year once, including this one." }),
      key,
      el("table", { class: "ac-table" }, el("caption", { class: "sr-only", text: `${entry.title}: audio measures compared with ${yearOk ? `the ${yl} average` : "no year average"}${chosen ? ` and the ${chosen.g} average` : ""}` }),
        el("thead", {}, head), el("tbody", {}, ...rows)),
      y.est ? el("p", { class: "fine", text: "2026 is a partial-year estimate, and its matched audio leans toward higher-ranked songs." }) : null,
    ].filter(Boolean));
  }

  // One measure on its own scale: song dot, year tick, genre diamond.
  function audioStrip(m, v, yv, gv, gColor) {
    const W = 160, H = 26, pad = 6;
    const xs = d3.scaleLinear(m.domain, [pad, W - pad]).clamp(true);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "ac-svg" });
    svgEl("line", { x1: pad, x2: W - pad, y1: 9, y2: 9, class: "ac-base" }, svg);
    m.dom.forEach((label, i) => {
      svgEl("text", { x: i ? W - pad : pad, y: 24, "text-anchor": i ? "end" : "start", class: "ac-dom" }, svg).textContent = label;
    });
    if (yv != null) svgEl("line", { x1: xs(yv), x2: xs(yv), y1: 2, y2: 16, class: "ac-yr" }, svg);
    if (gv != null) svgEl("rect", { x: xs(gv) - 4.5, y: 4.5, width: 9, height: 9, transform: `rotate(45 ${xs(gv)} 9)`, class: "ac-gen", fill: gColor }, svg);
    svgEl("circle", { cx: xs(v), cy: 9, r: 5, class: "ac-song-dot" }, svg);
    if (v < m.domain[0] || v > m.domain[1]) svgEl("text", { x: xs(v), y: 24, "text-anchor": "middle", class: "ac-dom", text: null }, svg).textContent = "off scale";
    return svg;
  }

  function thinBar(shares) {
    const svg = svgEl("svg", { viewBox: "0 0 300 10", "aria-hidden": "true" });
    svg.style.cssText = "width:100%;height:10px;display:block";
    let acc = 0;
    shares.forEach((v, i) => {
      if (v <= 0) return;
      const w = (v / 100) * 300;
      svgEl("rect", { x: acc + 1, width: Math.max(0, w - 2), height: 8, y: 1, rx: 4, fill: FEELINGS[i].color }, svg);
      acc += w;
    });
    return svg;
  }

  $("sd-crate").addEventListener("click", () => {
    const entry = list[idx];
    dlg.close();
    store.set({ year: entry.year, emotion: null, genre: null });
    // Land the crate just below the masthead and Track 01's sticky controls.
    const panel = document.querySelector(".panel-crate");
    const controls = document.querySelector("#heart .controls");
    const offset = document.querySelector(".masthead").offsetHeight + (controls ? controls.offsetHeight : 0) + 10;
    window.scrollTo({ top: panel.getBoundingClientRect().top + window.scrollY - offset, behavior: reducedMotion() ? "auto" : "smooth" });
  });
  $("sd-prev").addEventListener("click", () => { if (idx > 0) { idx -= 1; render(list[idx]); } });
  $("sd-next").addEventListener("click", () => { if (idx < list.length - 1) { idx += 1; render(list[idx]); } });
  dlg.addEventListener("close", () => {
    hideTip();
    if (list[idx] && $("sd-listen").querySelector("iframe")) renderListen(list[idx]);
  });
  dlg.addEventListener("click", evt => {
    const a = evt.target.closest('a[href^="#"]');
    if (a && !evt.defaultPrevented && evt.button === 0 && !evt.metaKey && !evt.ctrlKey && !evt.shiftKey && !evt.altKey) {
      const target = a.hash.length > 1 && document.getElementById(decodeURIComponent(a.hash.slice(1)));
      // Close first; the link then navigates as usual, and main.js re-lands it once the scroll settles.
      if (target) { dlg.close(); return; }
    }
    const r = dlg.getBoundingClientRect();
    const outside = evt.clientX < r.left || evt.clientX > r.right || evt.clientY < r.top || evt.clientY > r.bottom;
    if (evt.target === dlg && outside) dlg.close();
  });

  return {
    open(entry, entries, opts = {}) {
      list = entries; idx = Math.max(0, entries.indexOf(entry)); source = opts.source || "crate";
      render(entry);
      if (!dlg.open) dlg.showModal();
    },
    // For checks in the console: current inspector state.
    inspect: () => ({ mode: ins.mode, index: ins.index, align: ins.align, labels: ins.labels }),
    select,
  };
}
