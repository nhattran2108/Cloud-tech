const DATA = JSON.parse(document.getElementById("catalog").textContent);

export const SECTIONS = DATA.sections;
export const DOMAINS = [{ id: "all", label: "Tất cả dịch vụ" }, ...DATA.domains];

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const currentHash = () => location.hash.replace(/^#\/?/, "");
export const currentSection = () => SECTIONS.find(s => s.hash === currentHash()) || null;
export const sectionEl = hash => document.getElementById(`sec-${hash}`);

export const isMobile = () => window.innerWidth <= 820;
export const scrollBehavior = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/** Mở mọi <details> bao quanh phần tử để nó hiển thị được. */
export function revealInDetails(el) {
  for (let d = el.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
}
