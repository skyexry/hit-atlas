// Hit Atlas · boot, shared state and URL hash.
import { loadAtlas, el, applyTheme } from "./core.js";
import { initOpening, storyFacts } from "./opening.js";
import { initHeart } from "./heart.js";
import { createSongDialog } from "./dialog.js";
import { initOrigins } from "./origins.js";
import { initWords } from "./words.js";
import { initKeywords } from "./keywords.js";
import { initSound } from "./sound.js";
import { initShelf } from "./shelf.js";

function createStore(initial) {
  const state = { ...initial };
  const subs = new Set();
  return {
    get: () => state,
    set(patch) {
      const changed = new Set();
      for (const [k, v] of Object.entries(patch)) if (state[k] !== v) { state[k] = v; changed.add(k); }
      if (changed.size) subs.forEach(fn => fn(state, changed));
    },
    subscribe(fn) { subs.add(fn); fn(state, new Set(Object.keys(state))); },
  };
}

function hashYear(years) {
  const m = location.hash.match(/^#heart(?:\/|-)(\d{4})$/);
  return m && years.includes(+m[1]) ? +m[1] : null;
}

// README cards open a specific chart and, where applicable, its featured year.
const showcaseTargets = ["#chart-crate", "#word-explorer", "#artist-map", "#sound-tiles"];

// In-page links. Track 02 loads its genre words only as the reader nears them, which can push
// later targets (Track 05, Data & method) down while a smooth scroll is under way. Once the
// scroll settles, land on the target again, unless the reader has taken over in the meantime.
function keepLinksOnTarget() {
  const takeover = ["wheel", "touchstart", "keydown", "pointerdown"];
  document.addEventListener("click", evt => {
    const a = evt.target.closest('a[href^="#"]');
    if (!a || evt.defaultPrevented || evt.button !== 0 || evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey) return;
    const target = a.hash.length > 1 && document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (!target) return;
    const t0 = performance.now();
    let cancelled = false, lastY = NaN, since = t0;
    const cancel = () => { cancelled = true; };
    const stop = () => takeover.forEach(t => window.removeEventListener(t, cancel));
    takeover.forEach(t => window.addEventListener(t, cancel, { passive: true }));
    const step = now => {
      if (cancelled || now - t0 > 6000) return stop();
      const y = Math.round(window.scrollY);
      if (y !== lastY) { lastY = y; since = now; }
      if (now - since < 200) return requestAnimationFrame(step); // still scrolling
      stop();
      const root = document.documentElement;
      const off = target.getBoundingClientRect().top
        - (parseFloat(getComputedStyle(root).scrollPaddingTop) || 0)
        - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
      const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 2;
      if (Math.abs(off) > 24 && !(off > 0 && atEnd)) target.scrollIntoView({ behavior: "instant" });
    };
    requestAnimationFrame(step);
  });
}

async function boot() {
  const [data, world] = await Promise.all([
    loadAtlas("data/atlas.json"),
    d3.json("../billboard-year-end/site/world.geojson"),
  ]);
  const years = data.years.map(y => y.year);
  const lastPublished = data.years.filter(y => !y.est).at(-1).year;
  const target = location.hash;
  const requestedYear = Number(new URLSearchParams(location.search).get("year"));
  const showcaseYear = years.includes(requestedYear) ? requestedYear : null;
  const chartYear = target === "#chart-crate" || target === "#word-explorer" ? showcaseYear : null;
  const store = createStore({ year: hashYear(years) ?? chartYear ?? lastPublished, emotion: null, genre: null, order: "rank", word: "love" });
  const facts = storyFacts(data);
  const dialog = createSongDialog(data, store);
  initOpening(data, {
    dialog,
    onPickYear(year) {
      store.set({ year });
      document.getElementById("heart").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    },
  });
  initHeart(data, store, facts, dialog);
  // The crate sits under Track 01's sticky controls, which wrap to two rows on mid-width screens.
  // Their height lets links to the crate land just below them (#chart-crate in atlas.css).
  const controls = document.querySelector("#heart .controls");
  const measureControls = () => document.documentElement.style.setProperty("--controls-h", `${Math.ceil(controls.getBoundingClientRect().height)}px`);
  measureControls();
  new ResizeObserver(measureControls).observe(controls);
  const words = initWords(data, store, dialog);
  const keywords = initKeywords(data, store);
  initOrigins(data, world, store, dialog, target === "#artist-map" ? showcaseYear : null);
  const sound = initSound(data, store, dialog);
  const shelf = initShelf(data, dialog);

  // Keep the selected year in the URL without adding history entries. At the crate this uses the
  // README cards' ?year= form, so a reload reopens the same year at the crate.
  store.subscribe((state, changed) => {
    if (!changed.has("year")) return;
    if (location.hash.startsWith("#heart")) history.replaceState(null, "", `#heart/${state.year}`);
    else if (location.hash === "#chart-crate") history.replaceState(null, "", `?year=${state.year}#chart-crate`);
  });
  window.addEventListener("hashchange", () => {
    const y = hashYear(years);
    if (y) store.set({ year: y });
  });
  if (hashYear(years)) document.getElementById("heart").scrollIntoView();
  if (showcaseTargets.includes(target)) {
    // Chart rendering and font loading can move the anchor below its initial position.
    document.fonts.ready.then(() => {
      measureControls(); // fonts can rewrap the controls before the observer reports it
      if (location.hash === target) document.querySelector(target).scrollIntoView({ behavior: "instant" });
    });
  }
  keepLinksOnTarget();
  window.hitAtlas = { data, store, facts, words, keywords, sound, shelf, dialog }; // handy for checking values in the console
}

function start() {
  applyTheme();
  if (!window.d3) {
    document.body.prepend(el("p", { class: "load-error", text: "Could not load D3. Check that billboard-year-end/site/d3.min.js is present." }));
    return;
  }
  boot().catch(err => {
    console.error(err);
    document.body.prepend(el("p", { class: "load-error", text: "Could not load the Hit Atlas data. Serve the repository over HTTP (for example, python3 -m http.server) and reload." }));
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
