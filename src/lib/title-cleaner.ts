// Lightweight heuristic title cleaner — strips spammy phrases, emojis,
// excessive caps and punctuation, and trims to a clean Title Case form.

const SPAM_PATTERNS: RegExp[] = [
  /\b(free shipping|hot sale|hot sales?|new arrivals?|big sale|flash sale|clearance|wholesale|drop ?ship(ping)?)\b/gi,
  /\b(high quality|top quality|best quality|premium quality|brand new|100% new|100%? authentic|guarantee[d]?)\b/gi,
  /\b(2020|2021|2022|2023|2024|2025|2026)\s*(new|hot|fashion|trend(ing)?)\b/gi,
  /\b(fashion|trendy|cute|cool|luxury|unisex|hot)\s+(?=\w)/gi,
  /\b(for (men|women|kids|boys|girls|ladies|female|male))\b/gi,
  /\b(mens?|womens?|ladies)['']?s?\b/gi,
  /\bdrop ?ship(ping)?\b/gi,
  /\bAliExpress\b/gi,
];

const BRACKET_NOISE = /[\[\(\{][^\]\)\}]{0,40}[\]\)\}]/g;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}★☆✨✅✔✓❤♥]/gu;
const REPEAT_PUNCT = /([!?.\-_*~])\1+/g;
const MULTI_SPACE = /\s{2,}/g;

const STOP_LOWER = new Set([
  "a","an","and","as","at","but","by","for","in","nor","of","on","or","the","to","vs","via","with",
]);

function toTitleCase(s: string): string {
  const words = s.toLowerCase().split(/\s+/);
  return words
    .map((w, i) => {
      if (i !== 0 && i !== words.length - 1 && STOP_LOWER.has(w)) return w;
      // preserve common units / sizes
      if (/^\d+(mm|cm|m|kg|g|ml|l|inch|in|pcs?)$/i.test(w)) return w.toLowerCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

export function cleanTitle(raw: string): string {
  if (!raw) return "";
  let s = raw;
  s = s.replace(EMOJI, " ");
  s = s.replace(BRACKET_NOISE, " ");
  for (const re of SPAM_PATTERNS) s = s.replace(re, " ");
  s = s.replace(/[|/\\]+/g, " ");
  s = s.replace(/[,;:]{1,}/g, ",");
  s = s.replace(REPEAT_PUNCT, "$1");
  s = s.replace(/[^a-zA-Z0-9 ,.\-&'"]/g, " ");
  s = s.replace(MULTI_SPACE, " ").trim();
  s = s.replace(/^[,\-.\s]+|[,\-.\s]+$/g, "");
  s = toTitleCase(s);
  // collapse trailing comma artifacts
  s = s.replace(/\s+,/g, ",").replace(/,+/g, ",");
  // cap length (GMC limit 150)
  if (s.length > 150) s = s.slice(0, 147).trimEnd() + "...";
  return s;
}

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ",") { cur.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        cur.push(field); rows.push(cur); cur = []; field = "";
      } else field += c;
    }
  }
  if (field.length > 0 || cur.length > 0) { cur.push(field); rows.push(cur); }
  return rows.filter((r) => r.some((v) => v.trim().length > 0));
}

export function toCSV(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const needs = /[",\n\r]/.test(v);
          const esc = v.replace(/"/g, '""');
          return needs ? `"${esc}"` : esc;
        })
        .join(","),
    )
    .join("\n");
}

// ---------------------------------------------------------------------------
// stripJunkFromTitle — safe, conservative cleanup for e-commerce titles.
// Returns the cleaned string plus a list of removed fragments for logging.
// ---------------------------------------------------------------------------

export interface StripJunkResult {
  cleaned: string;
  removed_tags: string[];
}

// Patterns are intentionally word-bounded so we don't eat real product words.
// Order matters: longer / multi-word phrases first.
const JUNK_PATTERNS: RegExp[] = [
  // Shipping
  /\b(free\s+shipping|fast\s+(delivery|shipping)|free\s+delivery|worldwide\s+shipping|ship(s|ped)?\s+from\s+[a-z]+)\b/gi,
  // Sales / promo
  /\b(hot\s+sale[s]?|big\s+sale|flash\s+sale|mega\s+sale|clearance|best\s+seller|top\s+seller|promotion|promo|discount(ed)?|cheap|wholesale|drop\s?ship(ping)?|limited\s+(time|offer)|on\s+sale)\b/gi,
  // Seasonal / year markers
  /\b(20(2[0-9]|3[0-9]))\b/g,
  /\b(new\s+arrival[s]?|newest|latest|brand\s+new|trending|trend[y]?)\b/gi,
  // Emotional filler / vague quality claims
  /\b(amazing|fantastic|awesome|incredible|stunning|gorgeous|beautiful|premium\s+quality|high\s+quality|top\s+quality|best\s+quality|super\s+quality|100%?\s+(new|authentic|original|quality)|guarantee[d]?)\b/gi,
  // "Luxury" — only when used as a generic adjective (followed by a space + word),
  // we keep it when it's the entire token (likely a brand reference).
  /\bluxury\s+(?=[a-z])/gi,
  // AliExpress brand mentions / generic gender tags often added as filler
  /\baliexpress\b/gi,
  /\bfor\s+(men|women|kids|boys|girls|ladies|female|male|unisex)\b/gi,
];

// Tokens we must NEVER strip — sizes, units, common materials.
// Used as a safety net: if a junk match overlaps these, we skip it.
const PROTECTED = /\b(\d+(\.\d+)?\s?(mm|cm|m|kg|g|ml|l|in|inch|ft|oz|lb|w|v|hz|gb|tb|mb))\b|\b(xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|4xl)\b|\b(cotton|polyester|leather|wool|silk|linen|denim|nylon|stainless\s+steel|aluminum|wood|plastic|ceramic|glass|rubber|silicone)\b/gi;

function collectProtectedRanges(s: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  PROTECTED.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = PROTECTED.exec(s)) !== null) {
    ranges.push([m.index, m.index + m[0].length]);
  }
  return ranges;
}

function overlaps(a: [number, number], ranges: Array<[number, number]>): boolean {
  for (const r of ranges) {
    if (a[0] < r[1] && r[0] < a[1]) return true;
  }
  return false;
}

export function stripJunkFromTitle(title: string): StripJunkResult {
  const removed_tags: string[] = [];
  if (!title || typeof title !== "string") {
    return { cleaned: title ?? "", removed_tags };
  }

  const original = title;
  let working = title;

  // Pass 1: remove junk phrases while protecting size / unit / material tokens.
  for (const re of JUNK_PATTERNS) {
    const protectedRanges = collectProtectedRanges(working);
    re.lastIndex = 0;
    const replacements: Array<{ start: number; end: number; match: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(working)) !== null) {
      const range: [number, number] = [m.index, m.index + m[0].length];
      if (overlaps(range, protectedRanges)) continue;
      replacements.push({ start: range[0], end: range[1], match: m[0] });
      if (m[0].length === 0) re.lastIndex++; // guard against zero-width loops
    }
    // Apply replacements right-to-left so indices stay valid.
    for (let i = replacements.length - 1; i >= 0; i--) {
      const { start, end, match } = replacements[i];
      removed_tags.push(match.trim());
      working = working.slice(0, start) + " " + working.slice(end);
    }
  }

  // Pass 2: punctuation / formatting cleanup.
  // Collapse runs of the same non-alphanumeric symbol (!!!!, ---, ***, ???).
  working = working.replace(/([^\w\s])\1{1,}/g, "$1");
  // Strip stray decorative symbols but keep useful punctuation.
  working = working.replace(/[^\w\s\-,.&'"/()+%]/g, " ");
  // Collapse repeated whitespace and trim.
  working = working.replace(/\s{2,}/g, " ").trim();
  // Tidy dangling separators left behind after removals.
  working = working.replace(/^[\s,\-.|/]+|[\s,\-.|/]+$/g, "").trim();
  working = working.replace(/\s+([,.])/g, "$1");

  // Pass 3: safety fallback — never return a near-empty string.
  if (working.length < 3) {
    return { cleaned: original.trim(), removed_tags };
  }

  return { cleaned: working, removed_tags };
}
