// Hit Atlas · "Show more / Show fewer" under a long list (Track 02's songs, Track 05's shelf).
// A list previews its first rows and grows inside the page itself, never in an inner scroll area,
// so the wheel and trackpad always keep scrolling the page. One full-width primary button reveals
// the next batch and, once everything shows, turns into "Show fewer". A second "Show fewer" button
// appears only while further batches remain. Collapsing keeps the buttons where they were on screen
// and leaves keyboard focus on the primary button.
import { el } from "./core.js";

// How many items fill `rows` rows of a CSS grid at its current width.
export function gridRows(grid, rows) {
  const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length;
  return Math.max(1, cols) * rows;
}

export function createMore({ primary, secondary = null, labels, onChange }) {
  const bar = primary.closest(".more-bar");
  let total = 0, preview = 0, shown = 0, batch = Infinity;

  function setLabel(btn, text, dir) {
    btn.dataset.dir = dir;
    btn.replaceChildren(text, el("span", { class: "more-arrow", "aria-hidden": "true", text: dir === "more" ? "↓" : "↑" }));
  }
  function update() {
    const rest = total - shown;
    primary.hidden = total <= preview;
    if (bar) bar.hidden = primary.hidden;
    if (rest > 0) setLabel(primary, labels.more({ total, shown, rest, batch }), "more");
    else setLabel(primary, labels.fewer(), "fewer");
    primary.setAttribute("aria-expanded", String(shown > preview));
    if (secondary) {
      secondary.hidden = !(shown > preview && rest > 0);
      setLabel(secondary, labels.fewer(), "fewer");
    }
  }
  function show(n) {
    shown = n;
    onChange(shown);
    update();
  }
  function collapse() {
    const before = primary.getBoundingClientRect().top;
    show(preview);
    const shift = primary.getBoundingClientRect().top - before;
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
  }

  primary.addEventListener("click", () => (shown < total ? show(Math.min(total, shown + batch)) : collapse()));
  if (secondary) secondary.addEventListener("click", () => { collapse(); primary.focus({ preventScroll: true }); });

  return {
    // A new list: start collapsed, showing the preview.
    reset(n, previewN, batchN = Infinity) {
      total = n;
      batch = batchN;
      preview = Math.min(n, previewN);
      show(preview);
    },
    // The preview size changed (the grid gained or lost columns). A collapsed list follows it.
    resize(previewN) {
      const collapsed = shown <= preview;
      preview = Math.min(total, previewN);
      if (collapsed) show(preview);
      else update();
    },
    get shown() { return shown; },
  };
}
