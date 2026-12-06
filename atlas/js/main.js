// Hit Atlas · boot, shared state and URL hash.
import { loadAtlas, dataUrl, el, applyTheme } from "./core.js";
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

// A shared link to a chapter or chart (#origins, #sound-tiles…) lands there once the charts above it
// have drawn and the fonts have loaded, and stays there while late layout settles, unless the reader
// scrolls first.
function landOnLoad(target, beforeLanding) {
  const el = target.length > 1 && document.getElementById(decodeURIComponent(target.slice(1)));
  if (!el) return;
  const takeover = ["wheel", "touchstart", "keydown", "pointerdown"];
  let done = false;
  const ro = new ResizeObserver(() => requestAnimationFrame(land));
  function quit() { done = true; ro.disconnect(); takeover.forEach(t => window.removeEventListener(t, quit)); }
  function land() {
    if (done || location.hash !== target) return;
    beforeLanding?.();
    const root = document.documentElement;
    const off = el.getBoundingClientRect().top
      - (parseFloat(getComputedStyle(root).scrollPaddingTop) || 0)
      - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
    const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 2;
    if (Math.abs(off) > 4 && !(off > 0 && atEnd)) el.scrollIntoView({ behavior: "instant" });
  }
  takeover.forEach(t => window.addEventListener(t, quit, { passive: true }));
  document.fonts.ready.then(() => {
    land();
    ro.observe(document.querySelector("main"));
    setTimeout(quit, 3000);
  });
}

// The chapter rail: always beside the page on wide screens, and a drawer behind the Tracks button
// on narrow ones. Either way it marks the chapter being read.
function initRail() {
  const rail = document.getElementById("rail");
  const toggle = document.getElementById("rail-toggle");
  if (!rail || !toggle) return;
  const links = [...rail.querySelectorAll('a[href^="#"]')];
  const sections = links.map(a => document.getElementById(a.hash.slice(1)));
  const wide = window.matchMedia("(min-width: 1100px)");
  const isOpen = () => rail.classList.contains("is-open");
  function setOpen(open, returnFocus = true) {
    if (wide.matches) open = false;
    if (open === isOpen()) return;
    rail.classList.toggle("is-open", open);
    document.body.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      const current = rail.querySelector('a[aria-current="true"]') || links[0];
      requestAnimationFrame(() => current.focus({ preventScroll: true }));
    } else if (returnFocus && rail.contains(document.activeElement)) toggle.focus();
  }
  toggle.addEventListener("click", () => setOpen(!isOpen()));
  document.addEventListener("keydown", evt => {
    if (evt.key === "Escape" && isOpen()) { evt.preventDefault(); setOpen(false); toggle.focus(); }
  });
  document.addEventListener("pointerdown", evt => {
    if (isOpen() && !rail.contains(evt.target) && !toggle.contains(evt.target)) setOpen(false, false);
  });
  rail.addEventListener("focusout", evt => {
    const next = evt.relatedTarget;
    if (isOpen() && next && !rail.contains(next) && next !== toggle) setOpen(false, false);
  });
  rail.addEventListener("click", evt => { if (evt.target.closest("a")) setOpen(false, false); });
  wide.addEventListener("change", () => setOpen(false, false));

  // The current chapter is the last one whose top has passed a line a third of the way down the
  // page; at the very bottom, the last one. The rail marks it and tags the chapter after it as
  // next; on narrow screens the masthead names both, so the next chapter is always one tap away.
  const hereNo = document.getElementById("here-no"), hereName = document.getElementById("here-name");
  const nextLink = document.getElementById("next-link");
  const nextNo = document.getElementById("next-no"), nextName = document.getElementById("next-name");
  const numberOf = a => a.querySelector(".rail-no").textContent.trim();
  let raf = null, current = -1;
  function mark() {
    raf = null;
    const head = document.querySelector(".masthead").getBoundingClientRect().height;
    const line = head + (window.innerHeight - head) * 0.33;
    const root = document.documentElement;
    const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 2;
    let n = 0;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= line) n = i; });
    if (atEnd) n = sections.length - 1;
    if (n === current) return;
    current = n;
    links.forEach((a, i) => {
      if (i === n) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      a.toggleAttribute("data-next", i === n + 1);
    });
    hereNo.textContent = numberOf(links[n]);
    hereName.textContent = links[n].dataset.short;
    const next = links[n + 1];
    nextLink.hidden = !next;
    if (next) {
      nextLink.href = next.hash;
      nextNo.textContent = numberOf(next);
      nextName.textContent = next.dataset.short;
    }
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(mark); };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  new ResizeObserver(schedule).observe(document.querySelector("main"));
  mark();
}

// "About this chart" notes open in place, under the chart's title, so the reader's selection and
// scroll position stay put. Close returns focus to the button that opened the note.
function initAbout() {
  for (const btn of document.querySelectorAll(".about-btn")) {
    const box = document.getElementById(btn.getAttribute("aria-controls"));
    if (!box) continue;
    const set = open => {
      box.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
    };
    const close = () => { set(false); btn.focus({ preventScroll: true }); };
    btn.addEventListener("click", () => set(box.hidden));
    box.querySelector(".about-close")?.addEventListener("click", close);
    box.addEventListener("keydown", evt => {
      // Inside the song dialog, Escape closes the note first and leaves the dialog open.
      if (evt.key === "Escape") { evt.preventDefault(); evt.stopPropagation(); close(); }
    });
  }
}

async function boot() {
  const [data, world] = await Promise.all([
    loadAtlas(dataUrl("data/atlas.json")),
    d3.json(dataUrl("../billboard-year-end/site/world.geojson")),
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
      // Land with Track 01's top rule right under the masthead, so none of the Intro's readout shows
      // above it. Computed here rather than left to scroll-margin, so it holds in every browser.
      const head = document.querySelector(".masthead").getBoundingClientRect().height;
      const top = document.getElementById("heart").getBoundingClientRect().top + window.scrollY - head;
      window.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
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
  // fonts can rewrap the crate's controls before the observer reports it
  else landOnLoad(target, showcaseTargets.includes(target) ? measureControls : null);
  keepLinksOnTarget();
  const songId = new URLSearchParams(location.search).get("song");
  if (target === "#shelf" && songId) {
    const yearsToSearch = showcaseYear ? [showcaseYear] : [...years].reverse();
    for (const year of yearsToSearch) {
      const entries = data.entries.get(year);
      const entry = entries.find(item => item.song.id === songId);
      if (entry) { dialog.open(entry, entries, { source: "shelf" }); break; }
    }
  }
  window.hitAtlas = { data, store, facts, words, keywords, sound, shelf, dialog }; // handy for checking values in the console
}

function start() {
  applyTheme();
  initRail(); // works before the data arrives
  initAbout();
  if (!window.d3) {
    document.body.prepend(el("p", { class: "load-error", text: "Could not load D3. Check that billboard-year-end/site/d3.min.js is present." }));
    return;
  }
  boot().catch(err => {
    console.error(err);
    const message = location.protocol === "file:"
      ? "To open Hit Atlas locally, start the web server and open the address in START.txt."
      : "Hit Atlas could not finish opening. Reload the page to try again.";
    document.body.prepend(el("p", { class: "load-error", role: "alert", text: message }));
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
