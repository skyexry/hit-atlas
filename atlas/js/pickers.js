// Compact selectors for chart years and for the origin / artist lists.
import { el, yearLabel } from "./core.js";

function picker(id, label, prepare) {
  const trigger = document.getElementById(id);
  const panel = el("div", { id: id + "-menu", class: "atlas-picker", popover: "auto", role: "group", "aria-label": label });
  trigger.after(panel);
  trigger.setAttribute("popovertarget", panel.id);

  function position() {
    if (!panel.matches(":popover-open")) return;
    const r = trigger.getBoundingClientRect(), edge = 8;
    if (r.bottom < 0 || r.top > innerHeight) { panel.hidePopover(); return; }
    const below = innerHeight - r.bottom - edge, above = r.top - edge;
    const up = below < panel.scrollHeight + 6 && above > below;
    panel.style.maxHeight = Math.max(40, (up ? above : below) - 4) + "px";
    panel.style.left = Math.max(edge, Math.min(r.left, innerWidth - panel.offsetWidth - edge)) + "px";
    panel.style.top = (up ? r.top - panel.offsetHeight - 4 : r.bottom + 4) + "px";
  }
  panel.addEventListener("beforetoggle", evt => {
    if (evt.newState === "open") prepare();
  });
  panel.addEventListener("toggle", evt => {
    if (evt.newState === "open") {
      position();
      window.addEventListener("scroll", position, true);
      window.addEventListener("resize", position);
    } else {
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    }
  });
  function choose() { panel.hidePopover(); trigger.focus({ preventScroll: true }); }
  function display(text) {
    trigger.textContent = text;
    trigger.setAttribute("aria-label", label + ": " + text);
  }
  return { panel, trigger, choose, display, position };
}

function button(text, selected, click) {
  const b = el("button", { type: "button", text, "aria-pressed": String(selected) });
  b.addEventListener("click", click);
  return b;
}

export function yearPicker(id, label, years, onSelect, { allLabel, onOpen } = {}) {
  const decadeOf = year => Math.floor(year / 10) * 10;
  const decades = [...new Set(years.map(y => decadeOf(y.year)))];
  let selected = allLabel ? "all" : years[0].year;
  const ui = picker(id, label, () => {
    onOpen?.();
    showDecade(selected === "all" ? decades.at(-1) : decadeOf(selected));
  });
  const decadeButtons = el("div", { class: "picker-grid" });
  const yearButtons = el("div", { class: "picker-grid" });
  if (allLabel) ui.panel.append(button(allLabel, true, () => pick("all")));
  if (decades.length > 1) ui.panel.append(el("fieldset", {}, el("legend", { text: "Decade" }), decadeButtons));
  ui.panel.append(el("fieldset", {}, el("legend", { text: "Year" }), yearButtons));
  for (const d of decades) decadeButtons.append(button(d + "s", false, () => showDecade(d)));
  function pick(value) { ui.choose(); onSelect(value); }
  function showDecade(d) {
    [...decadeButtons.children].forEach((b, i) => b.setAttribute("aria-pressed", String(decades[i] === d)));
    if (allLabel) ui.panel.firstElementChild.setAttribute("aria-pressed", String(selected === "all"));
    yearButtons.replaceChildren(...years.filter(y => decadeOf(y.year) === d).map(y => {
      const b = button(yearLabel(y.year, y.est), y.year === selected, () => pick(y.year));
      if (y.est) b.setAttribute("aria-label", y.year + " (estimate)");
      return b;
    }));
    ui.position();
  }
  function update(value) {
    const year = years.find(y => y.year === value);
    ui.display(value === "all" ? allLabel : yearLabel(value, year?.est));
    if (selected !== value && ui.panel.matches(":popover-open")) {
      selected = value;
      showDecade(value === "all" ? decades.at(-1) : decadeOf(value));
    } else selected = value;
  }
  update(selected);
  return update;
}

const normalize = s => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function searchPicker(id, label, onSelect, allOption) {
  const perPage = 6;
  let options = [], selected, page = 0;
  const ui = picker(id, label, () => { input.value = ""; page = 0; render(); });
  const input = el("input", { type: "search", autofocus: true, autocomplete: "off", placeholder: "Search by name", "aria-label": "Search " + label.toLowerCase() });
  const results = el("div", { class: "picker-results" });
  const count = el("span", { role: "status" });
  const prev = el("button", { type: "button", text: "‹", "aria-label": "Previous results" });
  const next = el("button", { type: "button", text: "›", "aria-label": "Next results" });
  const pager = el("div", { class: "picker-pager" }, count, prev, next);
  const allButton = allOption && button(allOption.text, false, () => {
    ui.choose(); onSelect(allOption.value);
  });
  if (allButton) ui.panel.append(allButton);
  ui.panel.append(input, results, pager);
  input.addEventListener("input", () => { page = 0; render(); });
  prev.addEventListener("click", () => { page--; render(); if (prev.disabled) next.focus(); });
  next.addEventListener("click", () => { page++; render(); if (next.disabled) prev.focus(); });
  function render() {
    const q = normalize(input.value);
    const matches = options.filter(o => normalize(o.text + " " + (o.alias || "")).includes(q));
    page = Math.min(page, Math.max(0, Math.ceil(matches.length / perPage) - 1));
    const start = page * perPage, end = Math.min(start + perPage, matches.length);
    results.replaceChildren(...matches.slice(start, end).map(o => button(o.text, o.value === selected, () => {
      ui.choose(); onSelect(o.value);
    })));
    count.textContent = matches.length ? (matches.length > perPage ? (start + 1) + "–" + end + " of " + matches.length : "") : "No matches";
    prev.hidden = next.hidden = matches.length <= perPage;
    prev.disabled = page === 0;
    next.disabled = end === matches.length;
    ui.position();
  }
  return function update(items, value) {
    options = items;
    selected = value;
    const isAll = !!allOption && value === allOption.value;
    if (allButton) allButton.setAttribute("aria-pressed", String(isAll));
    ui.display(isAll ? allOption.text : items.find(o => o.value === value)?.text ?? "No matches");
    ui.trigger.disabled = items.length === 0;
    if (ui.panel.matches(":popover-open")) render();
  };
}
