// Sinh site tĩnh nhiều chứng chỉ vào dist/. Không cần dependency.
//   dist/index.html                     ← landing: danh sách provider và chứng chỉ
//   dist/<provider>/<cert>/index.html   ← một trang cho mỗi chứng chỉ
// Cách dùng: node build.mjs
import { readFile, writeFile, mkdir, cp, rm, access } from "node:fs/promises";
import { join } from "node:path";

const ROOT = new URL(".", import.meta.url).pathname;
const DIST = join(ROOT, "dist");
const CONTENT = join(ROOT, "content");

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const exists = p => access(p).then(() => true, () => false);
const readJson = async p => JSON.parse(await readFile(p, "utf8"));
const jsonForScript = v => JSON.stringify(v).replace(/</g, "\\u003c");
const fill = (tpl, vars) => tpl.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => {
  if (!(k in vars)) throw new Error(`Template thiếu biến ${k}`);
  return vars[k];
});
const SLUG = /^[a-z0-9-]+$/;

/** Chữ viết tắt cho dịch vụ không có icon: "CodePipeline, …" → "CP", "Chiến lược triển khai" → "CL". */
function monogram(name) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const caps = (words[0] || "").match(/\p{Lu}/gu) || [];
  const letters = caps.length >= 2 ? caps : words.slice(0, 2).map(w => w[0]);
  return letters.slice(0, 2).join("").toUpperCase();
}

const iconHtml = (s, base, size) => s.icon
  ? `<img class="service-icon" src="${base}assets/icons/${esc(s.icon)}" alt="" width="${size}" height="${size}" decoding="async">`
  : `<span class="service-icon monogram" style="--size:${size}px" aria-hidden="true">${esc(s.mono)}</span>`;

/* ---------- Đọc và kiểm tra nội dung ---------- */

const site = await readJson(join(CONTENT, "site.json"));
const certs = [];
for (const provider of site.providers) {
  if (!SLUG.test(provider.id)) throw new Error(`provider id không hợp lệ: ${provider.id}`);
  for (const slug of provider.certs) {
    if (!SLUG.test(slug)) throw new Error(`cert slug không hợp lệ: ${provider.id}/${slug}`);
    const dir = join(CONTENT, provider.id, slug);
    const cert = await readJson(join(dir, "cert.json"));
    const domainIds = new Set(cert.domains.map(d => d.id));
    const seen = new Set();
    let topics = 0;
    for (const s of cert.sections) {
      const where = `${provider.id}/${slug}/${s.hash}`;
      if (!SLUG.test(s.hash) || seen.has(s.hash)) throw new Error(`hash không hợp lệ hoặc trùng: ${where}`);
      seen.add(s.hash);
      if (!domainIds.has(s.domain)) throw new Error(`domain "${s.domain}" không có trong cert.json: ${where}`);
      if (s.icon && !(await exists(join(ROOT, "public/icons", s.icon)))) throw new Error(`thiếu icon ${s.icon}: ${where}`);
      const file = join(dir, "sections", `${s.hash}.html`);
      s.body = (await exists(file)) ? (await readFile(file, "utf8")).trim() : "";
      s.topics = (s.body.match(/<details class="topic"/g) || []).length;
      s.mono = monogram(s.name);
      topics += s.topics;
    }
    certs.push({ provider, slug, ...cert, topics, url: `${provider.id}/${slug}/` });
  }
}

/* ---------- Trang chứng chỉ ---------- */

const certTpl = await readFile(join(ROOT, "src/cert.html"), "utf8");
const BASE = "../../";

function examDomainsHtml(cert) {
  if (!cert.domains.some(d => d.weight)) return "";
  // weight: số (17.5) hoặc khoảng [min, max] như exam guide của Microsoft ("20–25%")
  const hi = w => (Array.isArray(w) ? w[1] : w) || 0;
  const label = w => (Array.isArray(w) ? `${w[0]}–${w[1]}` : w);
  const max = Math.max(...cert.domains.map(d => hi(d.weight)));
  const rows = cert.domains.map((d, i) => `
        <li><span class="ed-num">${i + 1}</span><span class="ed-label">${esc(d.label)}</span>
          <span class="ed-bar"><span style="width:${((hi(d.weight) / max) * 100).toFixed(1)}%"></span></span><span class="ed-weight">${label(d.weight)}%</span></li>`).join("");
  const guide = cert.guide ? `<a href="${esc(cert.guide)}" target="_blank" rel="noopener noreferrer">Exam guide chính thức ↗</a>` : "";
  return `      <details class="exam-domains" open>
        <summary>Domain trong đề thi ${guide}</summary>
        <ol>${rows}
        </ol>
      </details>`;
}

function noticeHtml(cert) {
  const n = cert.notice;
  if (!n) return "";
  const more = n.url ? ` <a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">Chi tiết ↗</a>` : "";
  return `      <p class="cert-notice" role="note"><strong>${esc(n.badge || "Lưu ý")}:</strong> ${esc(n.text)}${more}</p>`;
}

function footerHtml(cert) {
  const src = cert.source;
  if (!src) return "";
  const siteLink = src.site ? ` (<a href="${esc(src.site)}" target="_blank" rel="noopener noreferrer">${esc(new URL(src.site).host)}</a>)` : "";
  return `<footer class="site-footer">
  Nội dung từ <a href="${esc(src.url)}" target="_blank" rel="noopener noreferrer">${esc(src.label)}</a>${siteLink}, tác giả ${esc(src.author)}.
</footer>`;
}

function sectionHtml(s) {
  const body = s.body || `<p class="empty-note">Chưa có nội dung. Thêm file <code>sections/${esc(s.hash)}.html</code> rồi chạy lại <code>node build.mjs</code>.</p>`;
  return `
  <section class="view section" id="sec-${s.hash}" data-hash="${s.hash}">
    <div class="sec-toolbar">
      <button class="back" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>Tất cả dịch vụ</span></button>
      <button class="expand-btn" type="button">Mở tất cả</button>
    </div>
    <h2>${iconHtml(s, BASE, 40)}<span>${esc(s.name)}</span></h2>
    <div class="content">
${body}
    </div>
  </section>`;
}

/* ---------- Landing ---------- */

const LEVEL_ORDER = ["Foundational", "Associate", "Professional", "Specialty", "Expert"];

function providerHtml(provider) {
  const list = certs.filter(c => c.provider === provider)
    .sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level));
  const cards = list.map(c => {
    const status = c.topics
      ? `${c.sections.length} nhóm dịch vụ · ${c.topics} chủ đề`
      : `${c.sections.length} nhóm dịch vụ · Đang soạn`;
    return `
      <a class="cert-card${c.topics ? "" : " is-draft"}" href="${c.url}">
        <div class="cert-top"><span class="level level-${esc(c.level.toLowerCase())}">${esc(c.level)}</span>${c.notice ? `<span class="cert-flag" title="${esc(c.notice.text)}">${esc(c.notice.badge || "Lưu ý")}</span>` : ""}<span class="cert-code">${esc(c.code)}</span></div>
        <div class="cert-name">${esc(c.name)}</div>
        <div class="cert-foot"><span>${status}</span><span aria-hidden="true">→</span></div>
      </a>`;
  }).join("");
  const body = list.length
    ? `<div class="cert-grid">${cards}\n    </div>`
    : `<p class="provider-empty">Sắp có.</p>`;
  return `
  <section class="provider" id="${provider.id}" style="--provider:${esc(provider.color || "#64748B")}">
    <div class="provider-head">
      <span class="provider-badge">${esc(provider.short)}</span>
      <h2>${esc(provider.name)}</h2>
      ${list.length ? `<span class="provider-count">${list.length} chứng chỉ</span>` : ""}
    </div>
    ${body}
  </section>`;
}

/* ---------- Ghi ra dist/ ---------- */

await rm(DIST, { recursive: true, force: true });
await mkdir(join(DIST, "assets"), { recursive: true });

for (const c of certs) {
  const domainLabel = Object.fromEntries(c.domains.map(d => [d.id, d.label]));
  const data = {
    domains: c.domains.map(({ id, label }) => ({ id, label })),
    sections: c.sections.map(s => ({
      hash: s.hash, name: s.name, domain: s.domain, domainLabel: domainLabel[s.domain], desc: s.desc,
      icon: s.icon ? `${BASE}assets/icons/${s.icon}` : null, mono: s.mono,
    })),
  };
  const html = fill(certTpl, {
    TITLE: esc(`${c.provider.short} ${c.code} · ${site.title}`),
    DESCRIPTION: esc(`Sổ tay ôn thi ${c.provider.short} ${c.name} (${c.code}).`),
    BASE,
    BRAND: esc(`${c.provider.short} ${c.code}`),
    EYEBROW: esc(`${c.provider.name} · ${c.level} · ${c.code}`),
    HEADING: esc(c.heading || `${c.provider.short} ${c.name}`),
    EXAM_DOMAINS: noticeHtml(c) + examDomainsHtml(c),
    SECTIONS: c.sections.map(sectionHtml).join("\n"),
    FOOTER: footerHtml(c),
    CATALOG: jsonForScript(data),
  });
  await mkdir(join(DIST, c.url), { recursive: true });
  await writeFile(join(DIST, c.url, "index.html"), html);
  console.log(`  ${c.url.padEnd(12)} ${String(c.sections.length).padStart(3)} nhóm  ${String(c.topics).padStart(4)} chủ đề`);
}

const legacy = certs.find(c => c.provider.id === "aws" && c.slug === "saa");
const landing = fill(await readFile(join(ROOT, "src/landing.html"), "utf8"), {
  TITLE: esc(site.title),
  HEADING: esc(site.heading),
  INTRO: esc(site.intro),
  PROVIDERS: site.providers.map(providerHtml).join("\n"),
  LEGACY_HASHES: jsonForScript(legacy ? legacy.sections.map(s => s.hash) : []),
  LEGACY_TARGET: legacy ? legacy.url : "",
});
await writeFile(join(DIST, "index.html"), landing);

await cp(join(ROOT, "src/styles.css"), join(DIST, "assets/styles.css"));
await cp(join(ROOT, "src/js"), join(DIST, "assets/js"), { recursive: true });
await cp(join(ROOT, "public/icons"), join(DIST, "assets/icons"), { recursive: true });
console.log(`Đã build landing + ${certs.length} chứng chỉ → dist/`);
