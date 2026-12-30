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
const REMOVED_CHAR_REGEX =
  /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u064B-\u065F\u0670\u0640]/;
const COMBINING_DIACRITIC_REGEX = /[\u064B-\u065F\u0670]/;
const SINGLE_WHITESPACE_REGEX = /^\s$/;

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
function normalizeWithIndexMap(value: string): {
  normalized: string;
  starts: number[];
  ends: number[];
} {
  let normalized = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let inWhitespace = false;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (REMOVED_CHAR_REGEX.test(ch)) {
      continue;
    }

    if (SINGLE_WHITESPACE_REGEX.test(ch)) {
      if (inWhitespace) {
        ends[ends.length - 1] = i + 1;
        continue;
      }
      inWhitespace = true;
      normalized += " ";
      starts.push(i);
      ends.push(i + 1);
      continue;
    }
    inWhitespace = false;
    const mapped = normalizeForMatch(ch);
    for (let j = 0; j < mapped.length; j++) {
      normalized += mapped[j];
      starts.push(i);
      ends.push(i + 1);
    }
  }

  return { normalized, starts, ends };
}

function findPrevBaseChar(text: string, fromIndex: number): string {
  for (let i = fromIndex; i >= 0; i--) {
    if (!COMBINING_DIACRITIC_REGEX.test(text[i])) return text[i];
  }
  return "";
}

function findNextBaseChar(text: string, fromIndex: number): string {
  for (let i = fromIndex; i < text.length; i++) {
    if (!COMBINING_DIACRITIC_REGEX.test(text[i])) return text[i];
  }
  return "";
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


  const normalizedQuery = normalizeForMatch(trimmedQuery);
  if (!normalizedQuery) return null;

 const { normalized: normalizedText, starts, ends } =
    normalizeWithIndexMap(text);
  const normIndex = normalizedText.indexOf(normalizedQuery);

  if (normIndex === -1) {
    const compactQuery = normalizedQuery.replace(WHITESPACE_REGEX, "");
    const compactText = normalizedText.replace(WHITESPACE_REGEX, "");
    if (compactText.includes(compactQuery)) {
     return {
        before: "",
       match: text,
        after: "",
        connectsLeft: false,
        connectsRight: false,
       isMidWord: false,
      };
    }
    return null;
  }
const matchStart = starts[normIndex];
  let matchEnd = ends[normIndex + normalizedQuery.length - 1];

  while (
    matchEnd < text.length &&
    COMBINING_DIACRITIC_REGEX.test(text[matchEnd])
  ) {
    matchEnd++;
  }
  if (matchStart === -1) return null;

  const connectsLeft = isArabicConnectingPair(
    findPrevBaseChar(text, matchStart - 1),
    text[matchStart],
  );
  const connectsRight = isArabicConnectingPair(
    findPrevBaseChar(text, matchEnd - 1),
    findNextBaseChar(text, matchEnd),
  );
  return {
    before: text.substring(0, matchStart),
    match: text.substring(matchStart, matchEnd),
    after: text.substring(matchEnd),
    connectsLeft,
    connectsRight,
    isMidWord: connectsLeft || connectsRight,
  };
}