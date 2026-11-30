// Track 05 · The shelf. Every chart entry as a 45 in its sleeve, newest first, searchable by title or artist.
// Matched recordings get their picture sleeve (Spotify cover art); every other single gets a die-cut company
// sleeve printed with its title, artist, rank, and year. The list is virtualized: only visible rows exist.
import { el, yearLabel } from "./core.js";
import { drawSongRecord } from "./record.js";
import { fetchArtwork } from "./listen.js";

const NS = "http://www.w3.org/2000/svg";
const MIN_CELL = 150; // narrowest shelf slot, px
const GAP_X = 14, GAP_Y = 18, HEAD = 48, OVERSCAN = 600;
const SLEEVE = 0.8; // sleeve width as a share of the slot; the record peeks out of the rest

const norm = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();

export function initShelf(data, dialog) {
  const section = document.getElementById("shelf");
  const win = document.getElementById("shelf-window");
  const inner = document.getElementById("shelf-inner");
  const input = document.getElementById("shelf-q");
  const jump = document.getElementById("shelf-jump");
  const count = document.getElementById("shelf-count");
  const all = [...data.years].reverse().flatMap(y => data.entries.get(y.year));
  const keyOf = new Map(all.map(e => [e, norm(`${e.title} ${e.artist}`)]));
  let list = all, query = "", rows = [], cols = 2, cell = MIN_CELL, total = 0, version = 0;
  let focusK = 0, started = false, raf = 0;
  const live = new Map(); // row index → element

  const pictures = all.filter(e => e.spotify).length;
  document.getElementById("shelf-note").textContent = `Picture sleeves use Spotify cover art for the ${pictures} entries whose recordings Hit Atlas matched. The record peeking out of each sleeve is the song’s lyric record from Track 01, with plain grooves where the lyric isn’t annotated.`;
  jump.replaceChildren(el("option", { value: "", text: "Jump to a year" }),
    ...[...data.years].reverse().map(y => el("option", { value: y.year, text: yearLabel(y.year, y.est) })));

  // ── Layout: year headers and rows of slots ──
  function layout(anchorK = null) {
    const W = win.clientWidth - 2;
    if (W < 200) return false;
    cols = Math.max(2, Math.floor((W + GAP_X) / (MIN_CELL + GAP_X)));
    cell = (W - GAP_X * (cols - 1)) / cols;
    const rowH = cell * SLEEVE + GAP_Y;
    rows = [];
    let y = 0, i = 0;
    while (i < list.length) {
      const year = list[i].year;
      let j = i;
      // Browsing groups the shelf by year; search results run as one grid (each sleeve prints its year).
      if (query) j = list.length;
      else {
        while (j < list.length && list[j].year === year) j++;
        rows.push({ type: "head", year, n: j - i, top: y, h: HEAD });
        y += HEAD;
      }
      for (let k = i; k < j; k += cols) {
        rows.push({ type: "slots", from: k, to: Math.min(j, k + cols), top: y, h: rowH });
        y += rowH;
      }
      i = j;
    }
    total = Math.max(y, 1);
    inner.style.height = `${total}px`;
    version += 1;
    for (const node of live.values()) node.remove();
    live.clear();
    if (anchorK != null) {
      const r = rowOf(anchorK);
      if (r >= 0) win.scrollTop = rows[r].top - HEAD;
    }
    render();
    return true;
  }

  const rowOf = k => rows.findIndex(r => r.type === "slots" && k >= r.from && k < r.to);
  function firstVisible() {
    const top = win.scrollTop;
    let lo = 0, hi = rows.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (rows[mid].top <= top) lo = mid; else hi = mid - 1; }
    return lo;
  }

  function render() {
    if (!rows.length) {
      for (const node of live.values()) node.remove();
      live.clear();
      return;
    }
    const top = win.scrollTop - OVERSCAN, bottom = win.scrollTop + win.clientHeight + OVERSCAN;
    const first = firstVisible();
    let a = first;
    while (a > 0 && rows[a].top > top) a--;
    let b = first;
    while (b < rows.length - 1 && rows[b + 1].top < bottom) b++;
    for (const [r, node] of live) if (r < a || r > b) { node.remove(); live.delete(r); }
    for (let r = a; r <= b; r++) if (!live.has(r)) { const node = buildRow(rows[r]); inner.append(node); live.set(r, node); }
  }

  function buildRow(row) {
    if (row.type === "head") {
      const y = data.yearMap.get(row.year);
      return el("div", { class: "shelf-head", style: `transform:translateY(${row.top}px);height:${row.h}px` },
        el("span", { class: "shelf-year", text: yearLabel(row.year, y.est) }),
        el("span", { class: "shelf-n", text: query ? `${row.n} match${row.n === 1 ? "" : "es"}` : `${row.n} records` }));
    }
    const node = el("div", { class: "shelf-row", style: `transform:translateY(${row.top}px);height:${row.h}px` });
    for (let k = row.from; k < row.to; k++) node.append(buildSlot(list[k], k, k - row.from));
    return node;
  }

  function buildSlot(entry, k, col) {
    const y = data.yearMap.get(entry.year);
    const S = cell * SLEEVE;
    const label = `${entry.title} by ${entry.artist}, No. ${entry.rank} in ${yearLabel(entry.year, y.est)}`;
    const btn = el("button", {
      type: "button", class: "shelf-item", "data-k": k, tabindex: k === focusK ? 0 : -1, "aria-label": label,
      style: `left:${col * (cell + GAP_X)}px;width:${cell}px;height:${S}px;--s:${S}px`,
    });
    // The record inside: Hit Atlas's lyric record, peeking out of the sleeve.
    const disc = document.createElementNS(NS, "svg");
    disc.setAttribute("viewBox", "-50 -50 100 100");
    disc.setAttribute("class", "shelf-disc");
    disc.setAttribute("aria-hidden", "true");
    const g = document.createElementNS(NS, "g");
    disc.append(g);
    drawSongRecord(g, entry.song, { size: "small" });
    const sleeve = el("span", { class: "shelf-sleeve" },
      el("span", { class: "sl-top" }, el("b", { text: `No. ${entry.rank}` }), el("span", { text: yearLabel(entry.year, y.est) })),
      el("span", { class: "sl-label" }, el("b", { text: entry.title }), el("span", { text: entry.artist })));
    btn.append(el("span", { class: "shelf-discwrap", "aria-hidden": "true" }, disc), sleeve);
    if (entry.spotify) {
      const v = version;
      fetchArtwork(entry.spotify).then(art => {
        if (!art || v !== version || !btn.isConnected) return;
        const img = el("img", { src: art.src, alt: "", loading: "lazy", decoding: "async" });
        img.addEventListener("load", () => sleeve.classList.add("is-picture"), { once: true });
        sleeve.prepend(img);
        // The picture also becomes the record's centre label, as on a picture-label 45.
        const clip = document.createElementNS(NS, "clipPath");
        clip.id = `shelf-clip-${entry.year}-${entry.rank}`;
        const c = document.createElementNS(NS, "circle");
        c.setAttribute("r", 18);
        clip.append(c);
        const im = document.createElementNS(NS, "image");
        im.setAttribute("href", art.src);
        for (const [a2, v2] of [["x", -18], ["y", -18], ["width", 36], ["height", 36], ["clip-path", `url(#${clip.id})`], ["preserveAspectRatio", "xMidYMid slice"]]) im.setAttribute(a2, v2);
        disc.append(clip, im);
      });
    }
    btn.addEventListener("click", () => { focusK = k; dialog.open(entry, list, { source: "shelf" }); });
    btn.addEventListener("focus", () => { focusK = k; for (const b of inner.querySelectorAll(".shelf-item[tabindex='0']")) if (b !== btn) b.tabIndex = -1; btn.tabIndex = 0; });
    return btn;
  }

  // ── Keyboard: arrows move through the shelf like a grid; the window scrolls to follow ──
  function moveTo(k) {
    if (!list.length) return;
    k = Math.max(0, Math.min(list.length - 1, k));
    const r = rowOf(k);
    const row = rows[r];
    const head = rows[r - 1] && rows[r - 1].type === "head" ? HEAD : 0;
    if (row.top - head < win.scrollTop) win.scrollTop = row.top - head;
    else if (row.top + row.h > win.scrollTop + win.clientHeight) win.scrollTop = row.top + row.h - win.clientHeight;
    focusK = k;
    render();
    const btn = inner.querySelector(`.shelf-item[data-k="${k}"]`);
    if (btn) { btn.tabIndex = 0; btn.focus({ preventScroll: true }); }
  }
  function verticalTarget(k, dir, steps = 1) {
    let r = rowOf(k);
    const col = k - rows[r].from;
    let target = r;
    for (let s = 0; s < steps; s++) {
      let t = target + dir;
      while (t >= 0 && t < rows.length && rows[t].type !== "slots") t += dir;
      if (t < 0 || t >= rows.length) break;
      target = t;
    }
    const row = rows[target];
    return Math.min(row.to - 1, row.from + col);
  }
  win.addEventListener("keydown", evt => {
    const btn = evt.target.closest(".shelf-item");
    if (!btn) return;
    const k = +btn.dataset.k;
    const moves = {
      ArrowRight: () => k + 1, ArrowLeft: () => k - 1,
      ArrowDown: () => verticalTarget(k, 1), ArrowUp: () => verticalTarget(k, -1),
      PageDown: () => verticalTarget(k, 1, 4), PageUp: () => verticalTarget(k, -1, 4),
      Home: () => 0, End: () => list.length - 1,
    };
    if (!(evt.key in moves)) return;
    evt.preventDefault();
    moveTo(moves[evt.key]());
  });

  // ── Search and jump ──
  function filter(q) {
    query = norm(q);
    const terms = query.split(" ").filter(Boolean);
    list = terms.length ? all.filter(e => { const s = keyOf.get(e); return terms.every(t => s.includes(t)); }) : all;
    focusK = 0;
    win.scrollTop = 0;
    count.textContent = terms.length
      ? (list.length ? `${list.length.toLocaleString("en-US")} record${list.length === 1 ? "" : "s"} match “${q.trim()}”` : `No records match “${q.trim()}”. Try part of a title or an artist’s name.`)
      : `${all.length.toLocaleString("en-US")} records, newest first`;
    win.classList.toggle("is-empty", !list.length);
    layout();
  }
  let timer = 0;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => filter(input.value), 120); });
  document.getElementById("shelf-search").addEventListener("submit", evt => {
    evt.preventDefault();
    clearTimeout(timer);
    filter(input.value);
    if (list.length) moveTo(0);
  });
  jump.addEventListener("change", () => {
    const yr = +jump.value;
    if (!yr) return;
    if (query && !list.some(e => e.year === yr)) { input.value = ""; filter(""); }
    const k = list.findIndex(e => e.year === yr);
    const r = query ? rowOf(k) : rows.findIndex(row => row.type === "head" && row.year === yr);
    if (r >= 0) { win.scrollTop = rows[r].top; render(); focusK = k; }
    jump.value = "";
  });
  win.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); }, { passive: true });

  let lastW = 0;
  new ResizeObserver(() => {
    const w = win.clientWidth;
    if (!started || w === lastW) return;
    lastW = w;
    const r = firstVisible();
    const anchor = rows[r] ? (rows[r].type === "slots" ? rows[r].from : (rows[r + 1] || rows[r]).from ?? null) : null;
    layout(anchor);
  }).observe(win);

  // Build when the chapter comes near; nothing renders before that.
  new IntersectionObserver((entries, obs) => {
    if (!entries.some(e => e.isIntersecting)) return;
    obs.disconnect();
    started = true;
    lastW = win.clientWidth;
    filter(input.value);
  }, { rootMargin: "600px 0px" }).observe(section);

  return { filter: q => { input.value = q; filter(q); }, moveTo, state: () => ({ shown: list.length, cols, rows: rows.length, live: live.size }) };
}
