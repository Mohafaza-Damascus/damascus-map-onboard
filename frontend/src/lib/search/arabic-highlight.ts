const DUAL_JOINING_ARABIC = new Set([
  "ب", "ت", "ث", "ج", "ح", "خ", "س", "ش", "ص", "ض", "ط", "ظ",
  "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "ي", "ئ", "ـ",
]);

const RIGHT_JOINING_ARABIC = new Set([
  "ا", "أ", "إ", "آ", "ٱ", "د", "ذ", "ر", "ز", "و", "ؤ", "ى",
]);

function isArabicConnectingPair(c1: string, c2: string): boolean {
  if (!c1 || !c2) return false;
  const c1ConnectsForward = DUAL_JOINING_ARABIC.has(c1);
  const c2ConnectsBackward =
    DUAL_JOINING_ARABIC.has(c2) || RIGHT_JOINING_ARABIC.has(c2);
  return c1ConnectsForward && c2ConnectsBackward;
}

export function normalizeForMatch(s: string): string {
  return s
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export interface HighlightMatchParts {
  before: string;
  match: string;
  after: string;
  connectsLeft: boolean;
  connectsRight: boolean;
  isMidWord: boolean;
}

export function getHighlightMatchParts(
  text: string,
  query: string,
): HighlightMatchParts | null {
  if (!text || !query.trim()) return null;

  const normText = normalizeForMatch(text);
  const normQ = normalizeForMatch(query.trim());

  let index = normText.indexOf(normQ);
  let matchLen = normQ.length;

  if (index === -1) {
    const noSpaceQ = normQ.replace(/\s+/g, "");
    const noSpaceText = normText.replace(/\s+/g, "");
    const nsIdx = noSpaceText.indexOf(noSpaceQ);
    if (nsIdx !== -1) {
      index = 0;
      matchLen = text.length;
    }
  }

  if (index === -1) return null;

  const matchStart = index;
  const matchEnd = Math.min(text.length, index + matchLen);
  const connectsLeft =
    matchStart > 0 &&
    isArabicConnectingPair(text[matchStart - 1], text[matchStart]);
  const connectsRight =
    matchEnd < text.length &&
    isArabicConnectingPair(text[matchEnd - 1], text[matchEnd]);

  return {
    before: text.substring(0, matchStart),
    match: text.substring(matchStart, matchEnd),
    after: text.substring(matchEnd),
    connectsLeft,
    connectsRight,
    isMidWord: connectsLeft || connectsRight,
  };
}