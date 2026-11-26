// Logic tìm kiếm thuần (không đụng DOM), để dễ test bằng Node.

const MARKS = /[̀-ͯ]/g;
const normChar = c => c.normalize("NFD").replace(MARKS, "").replace(/[đĐ]/g, "d").toLowerCase();

/** Bỏ dấu, viết thường, gộp khoảng trắng. */
export const normalize = text =>
  normChar(String(text ?? "")).replace(/\s+/g, " ").trim();

export const tokenize = query => [...new Set(normalize(query).split(" ").filter(t => /[a-z0-9]/.test(t)))];

/**
 * Chuẩn hóa nhưng giữ bản đồ vị trí: map[i] = [start, end) của ký tự norm thứ i trong chuỗi gốc.
 * Nhờ đó highlight được đúng trên văn bản có dấu.
 */
function normalizeWithMap(text) {
  let norm = "";
  const map = [];
  for (let i = 0; i < text.length;) {
    const ch = String.fromCodePoint(text.codePointAt(i));
    const end = i + ch.length;
    if (/\s/.test(ch)) {
      if (norm && !norm.endsWith(" ")) { norm += " "; map.push([i, end]); }
    } else {
      const n = normChar(ch);
      if (n) for (const c of n) { norm += c; map.push([i, end]); }
      else if (map.length) map[map.length - 1][1] = end; // dấu kết hợp rời → gộp vào ký tự trước
    }
    i = end;
  }
  return { norm, map };
}

const isWordChar = c => !!c && /[a-z0-9]/.test(c);

/** Các khoảng [start, end) trong `text` gốc khớp với `needle` đã chuẩn hóa. */
function rangesOf(text, needle, wholeWord = false) {
  if (!needle) return [];
  const { norm, map } = normalizeWithMap(text);
  const out = [];
  for (let at = norm.indexOf(needle); at >= 0; at = norm.indexOf(needle, at + 1)) {
    if (wholeWord && (isWordChar(norm[at - 1]) || isWordChar(norm[at + needle.length]))) continue;
    out.push([map[at][0], map[at + needle.length - 1][1]]);
  }
  return out;
}

function mergeRanges(ranges) {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const r of sorted) {
    if (out.length && r[0] <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], r[1]);
    else out.push([...r]);
  }
  return out;
}

/** Khoảng cần highlight: ưu tiên cả cụm, nếu không thì từng token (khớp nguyên từ). */
export function highlightRanges(text, query) {
  const phrase = normalize(query);
  const direct = rangesOf(text, phrase);
  if (direct.length) return direct;
  const tokens = tokenize(query);
  if (tokens.length < 2) return [];
  return mergeRanges(tokens.flatMap(t => rangesOf(text, t, true)));
}

/** Trích đoạn ~170 ký tự quanh lần khớp đầu tiên. */
export function excerpt(text, query, size = 170) {
  const clean = text.replace(/\s+/g, " ").trim();
  const first = highlightRanges(clean, query)[0];
  if (!first) return clean.length > size ? clean.slice(0, size).replace(/\s\S*$/, "") + "…" : clean;
  let start = Math.max(0, first[0] - 50);
  if (start) start = clean.lastIndexOf(" ", start) + 1;
  let end = Math.min(clean.length, Math.max(start + size, first[1] + 50));
  const sp = clean.indexOf(" ", end);
  end = sp < 0 ? clean.length : sp;
  return (start ? "…" : "") + clean.slice(start, end) + (end < clean.length ? "…" : "");
}

/** `token` xuất hiện như một từ nguyên vẹn trong chuỗi đã chuẩn hóa. */
const hasWord = (normText, token) => {
  for (let at = normText.indexOf(token); at >= 0; at = normText.indexOf(token, at + 1)) {
    if (!isWordChar(normText[at - 1]) && !isWordChar(normText[at + token.length])) return true;
  }
  return false;
};

/**
 * sources: [{ hash, name, blocks: [{ title, element, parts: [{ text, context, isHeading, element }] }] }]
 * Trả về danh sách kết quả đã xếp hạng (rank nhỏ = tốt hơn).
 */
export function search(query, sources, scopeHash = "") {
  const phrase = normalize(query);
  const tokens = tokenize(query);
  if (!tokens.length) return [];
  const results = [];

  for (const src of sources) {
    if (scopeHash && src.hash !== scopeHash) continue;
    for (const block of src.blocks) {
      const title = normalize(block.title);
      const parts = block.parts.map((p, idx) => ({ ...p, idx, norm: normalize(p.text) }));

      // 1) Khớp nguyên cụm
      const phraseParts = parts.filter(p => p.norm.includes(phrase));
      const titleHit = title.includes(phrase);
      let rank, hits;
      if (titleHit || phraseParts.length) {
        hits = phraseParts.sort((a, b) => (b.isHeading - a.isHeading) || a.idx - b.idx);
        if (title === phrase || title.replace(/^(aws|amazon) /, "") === phrase) rank = 0;
        else if (titleHit && hasWord(title, phrase)) rank = 1;
        else if (hits[0]?.isHeading) rank = 2;
        else if (hits[0] && hasWord(hits[0].norm, phrase)) rank = 3;
        else rank = 4;
      } else if (tokens.length > 1) {
        // 2) Mọi token đều có trong block (nguyên từ)
        const all = title + " " + parts.map(p => p.norm).join(" ");
        if (!tokens.every(t => hasWord(all, t))) continue;
        hits = parts
          .map(p => ({ ...p, n: tokens.filter(t => hasWord(normalize(p.text + " " + (p.context || "")), t)).length }))
          .filter(p => p.n)
          .sort((a, b) => b.n - a.n || (b.isHeading - a.isHeading) || a.idx - b.idx);
        if (tokens.every(t => hasWord(title, t))) rank = 2.5;
        else if (hits[0]?.n === tokens.length) rank = 5;
        else rank = 6;
      } else continue;

      const items = [];
      const seen = new Set();
      for (const p of hits) {
        const key = p.context || p.text.slice(0, 40);
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ element: p.element, context: p.context || "", snippet: p.isHeading ? "" : excerpt(p.text, query) });
        if (items.length >= 3) break;
      }
      results.push({
        hash: src.hash,
        page: src.name,
        title: block.title,
        element: items[0]?.element || block.element,
        rank,
        count: hits.length + (titleHit ? 1 : 0),
        items,
        more: Math.max(0, hits.length - items.length),
      });
    }
  }
  return results.sort((a, b) => a.rank - b.rank || (a.rank < 2 ? a.title.length - b.title.length : b.count - a.count));
}
