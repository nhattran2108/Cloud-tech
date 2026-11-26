import { SECTIONS, $, $$, currentSection, sectionEl, isMobile, revealInDetails } from "./catalog.mjs";
import { search, highlightRanges, normalize, tokenize } from "./search-core.mjs";

/* ---------- Index: đọc DOM đã render sẵn một lần ---------- */

let index = null;
function buildIndex() {
  return SECTIONS.map(s => {
    const blocks = new Map();
    const lastHeading = new Map();
    const content = $(".content", sectionEl(s.hash));
    for (const el of $$("details.topic > summary, .exam-tips > h3, h3, h4, p, li, tr, pre, dt, dd", content)) {
      if (el.parentElement.closest("p, li, tr, pre, dt, dd")) continue; // tránh đếm trùng phần tử lồng
      const owner = el.closest("details.topic") || el.closest(".exam-tips") || content;
      // Tiêu đề của block: <summary> của topic hoặc <h3> của khối tóm tắt
      const titleEl = owner.matches("details") ? $(":scope > summary", owner)
        : owner.matches(".exam-tips") ? $(":scope > h3", owner) : null;
      if (!blocks.has(owner)) {
        blocks.set(owner, { title: titleEl?.textContent.trim() || s.name, element: titleEl || content, parts: [] });
      }
      if (el === titleEl) continue;
      const text = el.tagName === "TR"
        ? [...el.cells].map(c => c.textContent.trim()).filter(Boolean).join(" · ")
        : el.textContent.replace(/\s+/g, " ").trim();
      if (!text) continue;
      const isHeading = /^H[34]$/.test(el.tagName);
      if (isHeading) lastHeading.set(owner, text);
      blocks.get(owner).parts.push({ text, element: el, isHeading, context: isHeading ? text : lastHeading.get(owner) || "" });
    }
    return { hash: s.hash, name: s.name, blocks: [...blocks.values()] };
  });
}

/* ---------- Render ---------- */

function highlighted(text, query) {
  const frag = document.createDocumentFragment();
  let end = 0;
  for (const [a, b] of highlightRanges(text, query)) {
    frag.append(text.slice(end, a));
    const m = document.createElement("mark");
    m.textContent = text.slice(a, b);
    frag.append(m);
    end = b;
  }
  frag.append(text.slice(end));
  return frag;
}

const el = (tag, cls, ...kids) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...kids);
  return n;
};

let activeTarget = null;

export function renderSearch() {
  clearTimeout(timer);
  index ??= buildIndex();
  const query = $("#searchInput").value;
  const page = currentSection();
  const scope = $("#searchScope");
  scope.querySelector('[value="current"]').disabled = !page;
  if (!page) scope.value = "all";
  const scopeHash = scope.value === "current" ? page.hash : "";
  $("#searchHeading").textContent = scopeHash ? `Tìm trong ${page.name}` : "Tìm trên mọi dịch vụ";
  $("#searchClear").hidden = !query;

  const box = $("#searchResults");
  box.replaceChildren();
  box.removeAttribute("aria-busy");
  const hasQuery = tokenize(query).length > 0;
  const results = hasQuery ? search(query, index, scopeHash) : [];
  $("#searchCount").textContent = hasQuery
    ? `${results.length} kết quả · ${new Set(results.map(r => r.hash)).size} dịch vụ`
    : "Nhập từ khóa để tìm";

  if (!results.length) {
    const empty = el("div", "search-empty", el("p", "", normalize(query)
      ? `Không tìm thấy kết quả cho “${query.trim()}”`
      : "Gõ tên dịch vụ hoặc từ khóa. Hỗ trợ gõ không dấu, nhiều từ khóa, và tìm cả trong các mục đang đóng."));
    if (normalize(query)) {
      const b = el("button", "", "Xóa tìm kiếm");
      b.type = "button";
      b.onclick = clearSearch;
      empty.append(b);
    }
    box.append(empty);
    return;
  }

  const groups = Map.groupBy ? Map.groupBy(results, r => r.hash) : results.reduce((m, r) => m.set(r.hash, [...(m.get(r.hash) || []), r]), new Map());
  for (const list of groups.values()) {
    const group = el("section", "search-group", el("h3", "", list[0].page, el("span", "", String(list.length))));
    for (const r of list) {
      const card = el("article", "search-card");
      const [first, ...rest] = r.items;
      const main = el("button", "search-result",
        el("span", "search-title", el("strong", "", highlighted(r.title, query)),
          r.count > 1 ? el("span", "search-count", `${r.count} khớp`) : ""));
      if (first?.context) main.append(el("span", "search-context", highlighted(`§ ${first.context}`, query)));
      if (first?.snippet) main.append(el("span", "search-snippet", highlighted(first.snippet, query)));
      wireResult(main, r.hash, r.element);
      card.append(main);
      for (const sub of rest.slice(0, 2)) {
        const b = el("button", "search-sub");
        if (sub.context) b.append(el("span", "search-sub-head", highlighted(`› § ${sub.context}`, query)));
        if (sub.snippet) b.append(el("span", "search-snippet", highlighted(sub.snippet, query)));
        wireResult(b, r.hash, sub.element);
        card.append(b);
      }
      if (r.more > 0) card.append(el("div", "search-more", `+${r.more} đoạn khớp khác trong chủ đề này`));
      group.append(card);
    }
    box.append(group);
  }
}

function wireResult(button, hash, target) {
  button.type = "button";
  button._target = target;
  if (target === activeTarget) button.setAttribute("aria-current", "location");
  button.onclick = () => goTo(hash, target);
}

function goTo(hash, target) {
  const reveal = () => {
    revealInDetails(target);
    activeTarget = target;
    $$("#searchResults [aria-current]").forEach(b => b.removeAttribute("aria-current"));
    $$("#searchResults button").forEach(b => { if (b._target === target) b.setAttribute("aria-current", "location"); });
    if (isMobile()) closeSearch();
    target.scrollIntoView({ block: "start" });
    target.getAnimations().forEach(a => a.cancel());
    target.animate(
      [{ backgroundColor: "#FEF9C3", outline: "2px solid #EAB308", outlineOffset: "3px" },
       { backgroundColor: "#FEF9C3", outline: "2px solid #EAB308", outlineOffset: "3px", offset: 0.8 },
       { backgroundColor: "transparent", outline: "2px solid transparent", outlineOffset: "3px" }],
      { duration: 1800 });
  };
  if (currentSection()?.hash === hash) reveal();
  else { window.addEventListener("hashchange", reveal, { once: true }); location.hash = `#/${hash}`; }
}

/* ---------- Mở / đóng / debounce ---------- */

let timer;
function scheduleSearch() {
  clearTimeout(timer);
  const query = $("#searchInput").value;
  const box = $("#searchResults");
  box.scrollTop = 0;
  $("#searchClear").hidden = !query;
  if (!normalize(query)) { renderSearch(); return; }
  box.replaceChildren(...Array.from({ length: 3 }, () => el("div", "search-skeleton")));
  box.setAttribute("aria-busy", "true");
  $("#searchCount").textContent = "Đang tìm…";
  timer = setTimeout(renderSearch, 220);
}

export function openSearch() {
  $("#searchPanel").hidden = false;
  document.body.classList.add("search-open");
  renderSearch();
  $("#searchInput").focus();
  $("#searchInput").select();
}

export function closeSearch() {
  clearTimeout(timer);
  $("#searchPanel").hidden = true;
  document.body.classList.remove("search-open");
  $("#searchBtn").focus();
}

export function clearSearch() {
  $("#searchInput").value = "";
  renderSearch();
  $("#searchInput").focus();
}

export function toggleSearch() {
  if ($("#searchPanel").hidden) openSearch();
  else if (!$("#searchInput").value.trim()) closeSearch();
  else $("#searchInput").focus();
}

export const isSearchOpen = () => !$("#searchPanel").hidden;

$("#searchInput").addEventListener("input", scheduleSearch);
$("#searchScope").addEventListener("change", scheduleSearch);
$("#searchInput").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    renderSearch();
    $(".search-result")?.click();
  }
});
document.addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (k === "f" || k === "k")) { e.preventDefault(); openSearch(); }
  else if (e.key === "Escape" && isSearchOpen()) { e.preventDefault(); closeSearch(); }
});
