// Each chart has a single reading column until a reader asks for a companion view.
export function setSidePanel(panel, open = true, moveFocus = false) {
  const pair = panel.closest(".chart-pair");
  const toggle = pair.querySelector(`.side-toggle[aria-controls="${panel.id}"]`);
  for (const next of pair.querySelectorAll(":scope > .side-panel")) {
    next.hidden = !open || next !== panel;
  }
  for (const button of pair.querySelectorAll(".side-toggle")) {
    button.setAttribute("aria-expanded", String(open && button === toggle));
  }
  if (!moveFocus) return;

  const target = open ? panel.querySelector(".side-close") : toggle;
  target.focus({ preventScroll: true });
  const rect = target.getBoundingClientRect();
  const controls = pair.closest(".chapter").querySelector(":scope > .controls");
  const ceiling = Math.max(document.querySelector(".masthead").offsetHeight, controls.getBoundingClientRect().bottom);
  if (rect.top < ceiling || rect.bottom > window.innerHeight) {
    target.scrollIntoView({ block: "start", behavior: "instant" });
  }
}

export function initSidePanels() {
  document.addEventListener("click", event => {
    const toggle = event.target.closest(".side-toggle");
    if (toggle) {
      const panel = document.getElementById(toggle.getAttribute("aria-controls"));
      setSidePanel(panel, panel.hidden, true);
    }
    const close = event.target.closest(".side-close");
    if (close) setSidePanel(close.closest(".side-panel"), false, true);
  });
}
