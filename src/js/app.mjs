import { SECTIONS, DOMAINS, $, $$, sectionEl } from "./catalog.mjs";
import { route, onRoute, setTocOpen, toggleAllTopics } from "./router.mjs";
import { renderSearch, toggleSearch, closeSearch, clearSearch, isSearchOpen } from "./search.mjs";

/* ---------- Trang chủ: chip lọc + thẻ dịch vụ ---------- */

let activeDomain = "all";

function renderFilters() {
  const bar = $("#domainFilters");
  bar.replaceChildren();
  for (const d of DOMAINS) {
    const count = d.id === "all" ? SECTIONS.length : SECTIONS.filter(s => s.domain === d.id).length;
    if (!count) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.setAttribute("aria-pressed", String(activeDomain === d.id));
    b.innerHTML = `<span></span><span class="chip-count">${count}</span>`;
    b.firstChild.textContent = d.label;
    b.onclick = () => { activeDomain = d.id; renderFilters(); renderCards(); };
    bar.append(b);
  }
}

/** Icon AWS nếu có, ngược lại là ô chữ viết tắt (dùng chung cho GCP/Azure sau này). */
function serviceIcon(s, size) {
  if (s.icon) {
    const img = document.createElement("img");
    Object.assign(img, { className: "service-icon", alt: "", width: size, height: size, decoding: "async", src: s.icon });
    return img;
  }
  const span = document.createElement("span");
  span.className = "service-icon monogram";
  span.style.setProperty("--size", `${size}px`);
  span.setAttribute("aria-hidden", "true");
  span.textContent = s.mono;
  return span;
}

function renderCards() {
  const wrap = $("#cards");
  wrap.replaceChildren();
  for (const s of SECTIONS) {
    if (activeDomain !== "all" && s.domain !== activeDomain) continue;
    const topics = $$("details.topic", sectionEl(s.hash)).length;
    const card = document.createElement("a");
    card.className = "card";
    card.href = `#/${s.hash}`;
    card.innerHTML = `
      <div>
        <div class="card-top"><span class="card-icon"></span><span class="card-domain"></span></div>
        <div class="card-name"></div>
        <p class="card-desc"></p>
      </div>
      <div class="card-foot"><span></span><span aria-hidden="true">→</span></div>`;
    $(".card-icon", card).replaceWith(serviceIcon(s, 44));
    $(".card-domain", card).textContent = s.domainLabel;
    $(".card-name", card).textContent = s.name;
    $(".card-desc", card).textContent = s.desc;
    $(".card-foot span", card).textContent = topics ? `${topics} chủ đề` : "Chưa có nội dung";
    if (!topics) card.classList.add("is-empty");
    wrap.append(card);
  }
}

/* ---------- Gắn sự kiện ---------- */

$("#homeBtn").onclick = () => { location.hash = ""; };
$('.tabs [data-nav="home"]').onclick = e => { e.preventDefault(); location.hash = ""; };
$("#tocBtn").onclick = () => setTocOpen($("#tocPanel").hidden);
$("#searchBtn").onclick = toggleSearch;
$('[data-action="close-toc"]').onclick = () => { setTocOpen(false); $("#tocBtn").focus(); };
$('[data-action="close-search"]').onclick = closeSearch;
$("#searchClear").onclick = clearSearch;
for (const b of $$(".back")) b.onclick = () => { location.hash = ""; };
for (const b of $$(".expand-btn")) b.onclick = () => toggleAllTopics(b);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("#tocPanel").hidden && !isSearchOpen()) { setTocOpen(false); $("#tocBtn").focus(); }
});
// Bàn phím Mac hiển thị ⌘ thay cho Ctrl
if (/Mac|iPhone|iPad/.test(navigator.platform)) $("#searchBtn kbd").textContent = "⌘ F";

onRoute(() => { if (isSearchOpen()) renderSearch(); });

renderFilters();
renderCards();
route();
