import { SECTIONS, $, $$, currentHash, sectionEl, isMobile, scrollBehavior, revealInDetails } from "./catalog.mjs";

const routeListeners = [];
export const onRoute = fn => routeListeners.push(fn);

export function route() {
  const hash = currentHash();
  if (hash && !SECTIONS.some(s => s.hash === hash)) { location.hash = ""; return; }
  $("#home").classList.toggle("active", !hash);
  for (const s of SECTIONS) sectionEl(s.hash).classList.toggle("active", s.hash === hash);
  window.scrollTo(0, 0);
  buildToc();
  setTocOpen(!$("#tocBtn").hidden && !isMobile());
  updateToggleJump();
  routeListeners.forEach(fn => fn(hash));
}

/* ---------- Mục lục (TOC) ---------- */

export function setTocOpen(open) {
  $("#tocPanel").hidden = !open;
  $("#tocBtn").setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("toc-open", open);
}

function buildToc() {
  const section = $(".section.active");
  const list = $("#tocEntries");
  list.replaceChildren();
  const topics = section ? $$(".content > details.topic", section) : [];
  $("#tocBtn").hidden = !topics.length;
  if (!topics.length) { setTocOpen(false); return; }
  $("#tocTitle").textContent = $("h2 > span:last-child", section).textContent.trim();

  topics.forEach((topic, i) => {
    const summary = $(":scope > summary", topic);
    const group = document.createElement("details");
    group.className = "toc-group";
    group.open = topic.open;
    const head = document.createElement("summary");
    head.append(tocLink(`${String(i + 1).padStart(2, "0")}  ${summary.textContent.trim()}`, summary, true));
    const children = document.createElement("div");
    children.className = "toc-children";
    for (const h of $$(".body h3, .body h4", topic)) {
      children.append(tocLink(h.textContent.trim(), h, false, h.tagName === "H4"));
    }
    group.append(head, children);
    list.append(group);
    topic.addEventListener("toggle", () => { group.open = topic.open; });
  });
}

function tocLink(text, target, isTopic, isSub = false) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "toc-link" + (isSub ? " sub" : "");
  b.textContent = text;
  b._target = target;
  b.addEventListener("click", e => {
    e.preventDefault();
    if (isTopic) target.parentElement.open = true;
    revealInDetails(target);
    if (isMobile()) { setTocOpen(false); $("#tocBtn").focus(); }
    target.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  });
  return b;
}

function updateTocActive() {
  const links = $$("#tocEntries .toc-link");
  const line = $("header.top").getBoundingClientRect().bottom + 24;
  let current = null;
  for (const l of links) {
    const t = l._target;
    if (t.getClientRects().length && t.getBoundingClientRect().top <= line) current = l;
  }
  for (const l of links) l.toggleAttribute("aria-current", l === current);
}

/* ---------- Nút "về đầu chủ đề" khi đang đọc giữa topic dài ---------- */

function updateToggleJump() {
  const btn = $("#toggleJump");
  const line = $("header.top").getBoundingClientRect().bottom + 12;
  const topic = $$(".section.active details.topic[open]").find(d => {
    const s = $(":scope > summary", d).getBoundingClientRect();
    return s.bottom < line && d.getBoundingClientRect().bottom > line;
  });
  btn.hidden = !topic;
  btn.onclick = topic ? () => {
    const s = $(":scope > summary", topic);
    s.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    s.focus({ preventScroll: true });
  } : null;
}

/* ---------- Mở/đóng tất cả topic trong section ---------- */

export function toggleAllTopics(btn) {
  const topics = $$(".content > details.topic", btn.closest(".section"));
  const open = topics.some(d => !d.open);
  topics.forEach(d => { d.open = open; });
  btn.textContent = open ? "Thu gọn tất cả" : "Mở tất cả";
}

/* ---------- Listener chung ---------- */

let ticking = false;
function onScrollOrToggle() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => { ticking = false; updateTocActive(); updateToggleJump(); });
}
window.addEventListener("scroll", onScrollOrToggle, { passive: true });
document.addEventListener("toggle", onScrollOrToggle, true);
window.addEventListener("hashchange", route);

new ResizeObserver(([entry]) => {
  document.documentElement.style.setProperty("--top-h", `${entry.target.getBoundingClientRect().height}px`);
}).observe($("header.top"));
