// Track 05 · The shelf. Every chart entry as a 45 in its sleeve: one year at a time, No. 1 first, or
// every year's matches for a title or artist search, newest first. Matched recordings get their
// picture sleeve (Spotify cover art); every other single gets a die-cut company sleeve printed with
// its title, artist, rank, and year. The shelf previews two rows and grows in the page itself, never
// in an inner scroll area (more.js).
import { el, yearLabel } from "./core.js";
import { drawSongRecord } from "./record.js";
import { fetchArtwork } from "./listen.js";
import { createMore, gridRows } from "./more.js";

const NS = "http://www.w3.org/2000/svg";
const PREVIEW_ROWS = 2;
const BATCH = 100; // records each "Show more" adds to search results; a year (about 100) opens whole

const norm = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();

export function initShelf(data, dialog) {
  const section = document.getElementById("shelf");
  const grid = document.getElementById("shelf-grid");
  const headLabel = document.getElementById("shelf-head-label");
  const headN = document.getElementById("shelf-head-n");
  const input = document.getElementById("shelf-q");
  const yearSel = document.getElementById("shelf-year");
  const prevBtn = document.getElementById("shelf-prev");
  const nextBtn = document.getElementById("shelf-next");
  const count = document.getElementById("shelf-count");
  const years = data.years.map(y => y.year);
  const newest = [...years].reverse();
  const all = newest.flatMap(y => data.entries.get(y));
  const keyOf = new Map(all.map(e => [e, norm(`${e.title} ${e.artist}`)]));
  const label = yr => yearLabel(yr, data.yearMap.get(yr).est);
  const entryOf = new WeakMap(); // shelf button → its entry, for late cover art
  let year = newest[0], query = "", typed = "", list = [], focusK = 0, started = false;

  const pictures = all.filter(e => e.spotify).length;
  document.getElementById("shelf-note").textContent = `Picture sleeves use Spotify cover art for the ${pictures} entries whose recordings Hit Atlas matched. The record peeking out of each sleeve is the song’s lyric record from Track 01, with plain grooves where the lyric isn’t annotated.`;
  yearSel.replaceChildren(...newest.map(y => el("option", { value: y, text: label(y) })));

  const more = createMore({
    primary: document.getElementById("shelf-more"),
    secondary: document.getElementById("shelf-fewer"),
    labels: {
      more: ({ total, rest }) => (!query ? `Show all ${total} records from ${label(year)}`
        : rest > BATCH ? `Show ${BATCH} more of ${total.toLocaleString("en-US")} matches` : `Show all ${total.toLocaleString("en-US")} matches`),
      fewer: () => (query ? "Show fewer matches" : "Show fewer records"),
    },
    onChange: sync,
  });

  // ── The records on show: the first n of the list ──
  function sync(n) {
    while (grid.children.length > n) grid.lastElementChild.remove();
    for (let k = grid.children.length; k < n; k++) grid.append(buildSlot(list[k], k));
    if (focusK >= n) focusK = 0;
    setTabStop();
    const allShown = n >= list.length;
    count.textContent = query
      ? (list.length
        ? `${list.length.toLocaleString("en-US")} record${list.length === 1 ? "" : "s"} match “${typed}”, newest first. ${allShown ? "All are shown." : `Showing ${n}.`}`
        : `No records match “${typed}”. Try part of a title or an artist’s name.`)
      : `${allShown ? `All ${list.length}` : `Showing ${n} of ${list.length}`} records from ${label(year)}, No. 1 first. Pick another year, or search all ${all.length.toLocaleString("en-US")} records.`;
  }

  function load() {
    list = query ? all.filter(e => { const s = keyOf.get(e); return query.split(" ").every(t => s.includes(t)); }) : data.entries.get(year);
    yearSel.value = String(year);
    prevBtn.disabled = !query && year === years[0];
    nextBtn.disabled = !query && year === years.at(-1);
    headLabel.textContent = query ? `“${typed}”` : label(year);
    headN.textContent = query ? `${list.length.toLocaleString("en-US")} match${list.length === 1 ? "" : "es"} · every year` : `${list.length} records`;
    focusK = 0;
    grid.replaceChildren();
    more.reset(list.length, gridRows(grid, PREVIEW_ROWS), query ? BATCH : Infinity);
  }

  function buildSlot(entry, k) {
    const btn = el("button", {
      type: "button", class: "shelf-item", "data-k": k, tabindex: -1,
      "aria-label": `${entry.title} by ${entry.artist}, No. ${entry.rank} in ${label(entry.year)}`,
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
      el("span", { class: "sl-top" }, el("b", { text: `No. ${entry.rank}` }), el("span", { text: label(entry.year) })),
      el("span", { class: "sl-label" }, el("b", { text: entry.title }), el("span", { text: entry.artist })));
    btn.append(el("span", { class: "shelf-discwrap", "aria-hidden": "true" }, disc), sleeve);
    if (entry.spotify) { entryOf.set(btn, entry); artWatch.observe(btn); }
    btn.addEventListener("click", () => { focusK = k; setTabStop(); dialog.open(entry, list, { source: "shelf" }); });
    btn.addEventListener("focus", () => { focusK = k; setTabStop(); });
    return btn;
  }

  // Cover art loads only for sleeves near the screen.
  const artWatch = new IntersectionObserver(items => {
    for (const it of items) {
      if (!it.isIntersecting) continue;
      artWatch.unobserve(it.target);
      addArt(it.target, entryOf.get(it.target));
    }
  }, { rootMargin: "400px 0px" });
  function addArt(btn, entry) {
    fetchArtwork(entry.spotify).then(art => {
      if (!art || !btn.isConnected) return;
      const sleeve = btn.querySelector(".shelf-sleeve"), disc = btn.querySelector(".shelf-disc");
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

  // ── Keyboard: arrows move through the records on show like a grid; the page scrolls to follow ──
  function setTabStop() {
    for (const b of grid.children) b.tabIndex = +b.dataset.k === focusK ? 0 : -1;
  }
  function focusItem(k) {
    const n = grid.children.length;
    if (!n) return;
    focusK = Math.max(0, Math.min(n - 1, k));
    setTabStop();
    grid.children[focusK].focus();
  }
  grid.addEventListener("keydown", evt => {
    const btn = evt.target.closest(".shelf-item");
    if (!btn) return;
    const k = +btn.dataset.k, n = grid.children.length, cols = gridRows(grid, 1);
    const lastRow = Math.floor((n - 1) / cols);
    const down = rows => {
      const t = k + cols * rows;
      if (t < n) return t;
      const sameCol = lastRow * cols + (k % cols); // this column in the last row, if the row reaches it
      if (sameCol < n) return sameCol;
      return Math.floor(k / cols) < lastRow ? n - 1 : k;
    };
    const up = rows => Math.max(k % cols, k - cols * rows);
    const moves = {
      ArrowRight: () => k + 1, ArrowLeft: () => k - 1, ArrowDown: () => down(1), ArrowUp: () => up(1),
      PageDown: () => down(4), PageUp: () => up(4), Home: () => 0, End: () => n - 1,
    };
    if (!(evt.key in moves)) return;
    evt.preventDefault();
    focusItem(moves[evt.key]());
  });

  // ── Search and years ──
  function search(q) {
    typed = q.trim();
    query = norm(q);
    load();
  }
  function showYear(yr) {
    if (query) { input.value = ""; query = ""; typed = ""; }
    year = yr;
    load();
  }
  let timer = 0;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => search(input.value), 120); });
  document.getElementById("shelf-search").addEventListener("submit", evt => {
    evt.preventDefault();
    clearTimeout(timer);
    search(input.value);
    if (list.length) focusItem(0);
  });
  yearSel.addEventListener("change", () => showYear(+yearSel.value));
  const step = d => { const i = years.indexOf(year) + d; if (i >= 0 && i < years.length) showYear(years[i]); };
  prevBtn.addEventListener("click", () => step(-1));
  nextBtn.addEventListener("click", () => step(1));

  // A wider or narrower shelf changes how many records fill the two preview rows.
  let lastW = 0;
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (!started || w === lastW) return;
    lastW = w;
    more.resize(gridRows(grid, PREVIEW_ROWS));
  }).observe(grid);

  // Build when the chapter comes near; nothing renders before that.
  new IntersectionObserver((entries, obs) => {
    if (!entries.some(e => e.isIntersecting)) return;
    obs.disconnect();
    started = true;
    lastW = Math.round(grid.getBoundingClientRect().width);
    search(input.value);
  }, { rootMargin: "600px 0px" }).observe(section);

  return {
    filter: q => { input.value = q; search(q); },
    year: showYear,
    focusItem,
    state: () => ({ year, query: typed, total: list.length, shown: grid.children.length, cols: gridRows(grid, 1) }),
  };
}
