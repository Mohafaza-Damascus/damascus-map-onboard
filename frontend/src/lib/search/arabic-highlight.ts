const DUAL_JOINING_ARABIC = new Set([
  "ب", "ت", "ث", "ج", "ح", "خ", "س", "ش", "ص", "ض", "ط", "ظ",
  "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "ي", "ئ", "ـ",
]);

const RIGHT_JOINING_ARABIC = new Set([
  "ا", "أ", "إ", "آ", "ٱ", "د", "ذ", "ر", "ز", "و", "ؤ", "ى",
]);

const BIDI_CONTROL_REGEX = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;
const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u0640]/g;
const ALEF_VARIANTS_REGEX = /[أإآٱ]/g;
const TEH_MARBUTA_REGEX = /ة/g;
const ALEF_MAKSURA_REGEX = /ى/g;
const ARABIC_INDIC_DIGITS_REGEX = /[٠-٩]/g;
const EXTENDED_ARABIC_DIGITS_REGEX = /[۰-۹]/g;
const WHITESPACE_REGEX = /\s+/g;

const ARABIC_INDIC_ZERO_CODE = 0x0660;
const EXTENDED_ARABIC_ZERO_CODE = 0x06f0;

const toAsciiDigit = (zeroCode: number) => (digit: string) =>
  String(digit.charCodeAt(0) - zeroCode);

function isArabicConnectingPair(firstChar: string, secondChar: string): boolean {
  if (!firstChar || !secondChar) return false;

  const firstConnectsForward = DUAL_JOINING_ARABIC.has(firstChar);
  const secondConnectsBackward =
    DUAL_JOINING_ARABIC.has(secondChar) || RIGHT_JOINING_ARABIC.has(secondChar);

  return firstConnectsForward && secondConnectsBackward;
}

export function normalizeForMatch(value: string): string {
  return value
    .replace(BIDI_CONTROL_REGEX, "")
    .replace(ARABIC_DIACRITICS_REGEX, "")
    .replace(ALEF_VARIANTS_REGEX, "ا")
    .replace(TEH_MARBUTA_REGEX, "ه")
    .replace(ALEF_MAKSURA_REGEX, "ي")
    .replace(ARABIC_INDIC_DIGITS_REGEX, toAsciiDigit(ARABIC_INDIC_ZERO_CODE))
    .replace(
      EXTENDED_ARABIC_DIGITS_REGEX,
      toAsciiDigit(EXTENDED_ARABIC_ZERO_CODE),
    )
    .replace(WHITESPACE_REGEX, " ")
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
  const trimmedQuery = query.trim();
  if (!text || !trimmedQuery) return null;

  const normalizedText = normalizeForMatch(text);
  const normalizedQuery = normalizeForMatch(trimmedQuery);
  if (!normalizedQuery) return null;

  let matchStart = normalizedText.indexOf(normalizedQuery);
  let matchLength = normalizedQuery.length;

  if (matchStart === -1) {
    const compactQuery = normalizedQuery.replace(WHITESPACE_REGEX, "");
    const compactText = normalizedText.replace(WHITESPACE_REGEX, "");
    if (compactText.includes(compactQuery)) {
      matchStart = 0;
      matchLength = text.length;
    }
  }

  if (matchStart === -1) return null;

  const matchEnd = Math.min(text.length, matchStart + matchLength);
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