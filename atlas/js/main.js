// Hit Atlas · boot, shared state and URL hash.
import { loadAtlas, el, applyTheme } from "./core.js";
import { initSidePanels, setSidePanel } from "./sidepanels.js";
import { initOpening, storyFacts } from "./opening.js?v=guided-views";
import { initHeart } from "./heart.js?v=side-views";
import { createSongDialog } from "./dialog.js?v=disclosure-rows";
import { initOrigins } from "./origins.js?v=side-views";
import { initWords } from "./words.js?v=side-views";
import { initKeywords } from "./keywords.js?v=side-views";
import { initSound } from "./sound.js?v=guided-views";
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

function selectReadingView(button) {
  for (const item of button.parentElement.querySelectorAll("button[aria-controls]")) {
    const selected = item === button;
    item.setAttribute("aria-pressed", String(selected));
    document.getElementById(item.getAttribute("aria-controls")).hidden = !selected;
  }
}

function revealLinkedTarget(target) {
  if (!target) return;
  const panel = target.closest(".reading-panel");
  if (panel?.hidden) selectReadingView(document.querySelector(`.reading-views [aria-controls="${panel.id}"]`));
  const side = target.closest(".side-panel");
  if (side?.hidden) setSidePanel(side);
  for (let node = target; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) node.open = true;
  }
}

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
    revealLinkedTarget(target);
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
  // page; at the very bottom, the last one.
  let raf = null;
  function mark() {
    raf = null;
    const head = document.querySelector(".masthead").getBoundingClientRect().height;
    const line = head + (window.innerHeight - head) * 0.33;
    const root = document.documentElement;
    const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 2;
    let n = 0;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= line) n = i; });
    if (atEnd) n = sections.length - 1;
    links.forEach((a, i) => (i === n ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(mark); };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  new ResizeObserver(schedule).observe(document.querySelector("main"));
  mark();

  const methods = document.getElementById("methods-panel");
  const topic = document.getElementById("methods-topic");
  const content = document.getElementById("methods-content");
  const notes = document.getElementById("notes");
  const topics = { opening: "m-opening", heart: "m-feelings", words: "m-words", origins: "m-origins", sound: "m-sound", shelf: "m-shelf" };
  for (const note of notes.querySelectorAll(".note")) {
    topic.add(new Option(note.querySelector("h3").textContent, note.id));
  }
  function showTopic() {
    const note = document.getElementById(topic.value);
    content.replaceChildren(...Array.from(note.children)
      .filter(child => child.tagName !== "H3")
      .map(child => child.cloneNode(true)));
    for (const node of content.querySelectorAll("[id]")) node.removeAttribute("id");
    for (const a of content.querySelectorAll("a")) {
      a.target = "_blank";
      a.rel = "noopener";
    }
    content.scrollTop = 0;
  }
  // Some coverage and source notes are filled in as the charts load.
  const updatedNotes = new MutationObserver(showTopic);
  topic.addEventListener("change", showTopic);
  rail.querySelector(".rail-notes a").addEventListener("click", evt => {
    if (evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey) return;
    evt.preventDefault();
    const current = links.find(a => a.hasAttribute("aria-current"));
    topic.value = topics[current?.hash.slice(1)] || "m-data";
    showTopic();
    setOpen(false);
    methods.showModal();
    updatedNotes.observe(notes, { childList: true, subtree: true });
  });
  methods.addEventListener("close", () => {
    updatedNotes.disconnect();
    if (!wide.matches) toggle.focus({ preventScroll: true });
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
      // Land with Track 01's top rule right under the masthead, so none of the Intro's readout shows
      // above it. Computed here rather than left to scroll-margin, so it holds in every browser.
      const head = document.querySelector(".masthead").getBoundingClientRect().height;
      const top = document.getElementById("heart").getBoundingClientRect().top + window.scrollY - head;
      window.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    },
  });
  initHeart(data, store, facts, dialog);
  // Each chapter's expanded heading sits below its filters, including when they wrap.
  const controlBars = document.querySelectorAll(".chapter > .controls");
  const measureControls = () => {
    for (const bar of controlBars) bar.parentElement.style.setProperty("--controls-h", `${bar.offsetHeight}px`);
  };
  measureControls();
  const barObserver = new ResizeObserver(measureControls);
  for (const bar of controlBars) barObserver.observe(bar);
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
  const entry = document.getElementById(target.slice(1));
  if (entry) {
    // Fonts and the charts above a deep link can change where a chapter starts.
    document.fonts.ready.then(() => {
      measureControls();
      if (location.hash === target) entry.scrollIntoView({ behavior: "instant" });
    });
  }
  keepLinksOnTarget();
  window.hitAtlas = { data, store, facts, words, keywords, sound, shelf, dialog }; // handy for checking values in the console
}

function start() {
  applyTheme();
  initRail(); // works before the data arrives
  initSidePanels();
  // Closing a pinned heading should return to that heading in the shortened page.
  document.addEventListener("click", evt => {
    const control = evt.target.closest(".disclosure[open] > summary, .disc-btn[aria-expanded='true']");
    if (!control) return;
    const heading = control.closest(".disclosure-h") || control;
    const top = heading.getBoundingClientRect().top;
    if (heading.parentElement.getBoundingClientRect().top >= top - 2) return;
    requestAnimationFrame(() => {
      const shift = heading.getBoundingClientRect().top - top;
      if (shift < -2) window.scrollBy({ top: shift, behavior: "instant" });
    });
  }, true);
  for (const picker of document.querySelectorAll(".reading-views")) {
    picker.addEventListener("click", evt => {
      const button = evt.target.closest("button[aria-controls]");
      if (button) selectReadingView(button);
    });
  }
  const revealHash = () => revealLinkedTarget(document.getElementById(location.hash.slice(1)));
  revealHash();
  window.addEventListener("hashchange", revealHash);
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
