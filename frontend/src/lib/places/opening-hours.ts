// Sunday is 0, matching Date.getDay() in the visitor's local timezone.
export const WEEKDAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const DAY_CODES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const ENGLISH_WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

const DAYS_PER_WEEK = 7;
const MIDNIGHT_REFRESH_BUFFER_MS = 100;
const MISSING_HOURS_LABEL = 'دوام اليوم غير محدد';

const OPEN_24_HOURS_SOURCE = '24\\/7|24 hours';
const CLOSED_SOURCE = 'closed|off|مغلق';
const TIME_RANGE_SOURCE = '(\\d{1,2}):(\\d{2})\\s*[-–—]\\s*(\\d{1,2}):(\\d{2})';

const OPEN_24_HOURS_REGEX = new RegExp(`^(${OPEN_24_HOURS_SOURCE})$`, 'i');
const CLOSED_REGEX = new RegExp(`^(${CLOSED_SOURCE})$`, 'i');
const TIME_RANGE_REGEX = new RegExp(TIME_RANGE_SOURCE, 'g');
const STANDALONE_HOURS_REGEX = new RegExp(
  `^(${OPEN_24_HOURS_SOURCE}|${CLOSED_SOURCE}|${TIME_RANGE_SOURCE})$`,
  'i',
);

const DAY_CODES_PATTERN = DAY_CODES.join('|');
const SCHEDULE_RULE_REGEX = new RegExp(
  `^(${DAY_CODES_PATTERN})(?:-(${DAY_CODES_PATTERN}))?\\s+(.+)$`,
);

const normalize = (text: string) =>
  text.replace(/[أإآ]/g, 'ا').trim().toLowerCase();

const DAY_ALIASES_NORMALIZED = WEEKDAYS.map((day, index) => [
  normalize(day),
  normalize(DAY_CODES[index]),
  normalize(ENGLISH_WEEKDAYS[index]),
]);

function dayIndex(key: string): number {
  const normalizedKey = normalize(key);
  return DAY_ALIASES_NORMALIZED.findIndex((aliases) =>
    aliases.includes(normalizedKey),
  );
}

function formatClockTime(hour: number, minute: string): string {
  const displayHour = hour % 12 || 12;
  const minutePart = minute === '00' ? '' : `:${minute}`;
  const period = hour >= 12 ? 'مساءً' : 'صباحًا';
  return `${displayHour}${minutePart} ${period}`;
}

function formatTime(text: string): string {
  const trimmed = text.trim();
  if (OPEN_24_HOURS_REGEX.test(trimmed)) return 'مفتوح 24 ساعة';
  if (CLOSED_REGEX.test(trimmed)) return 'مغلق';

  return text.replace(
    TIME_RANGE_REGEX,
    (_, h1: string, m1: string, h2: string, m2: string) => {
      const startHour = Number(h1);
      const endHour = Number(h2);
      const startMinutes = startHour * 60 + Number(m1);
      const endMinutes = endHour * 60 + Number(m2);
      const nextDaySuffix = endMinutes < startMinutes ? ' (اليوم التالي)' : '';

      return `من ${formatClockTime(startHour, m1)} إلى ${formatClockTime(endHour, m2)}${nextDaySuffix}`;
    },
  );
}

function extractDayHoursFromObject(
  hours: Record<string, unknown>,
  day: number,
): string | null {
  let hasDayKey = false;

  for (const [key, value] of Object.entries(hours)) {
    const index = dayIndex(key);
    if (index === -1) continue;

    hasDayKey = true;
    if (index === day) {
      const trimmedValue = typeof value === 'string' ? value.trim() : '';
      return trimmedValue ? formatTime(trimmedValue) : MISSING_HOURS_LABEL;
    }
  }

  return hasDayKey ? MISSING_HOURS_LABEL : null;
}

export function openingHoursForDay(hours: unknown, day: number): string {
  if (!hours || day < 0 || day > 6) return MISSING_HOURS_LABEL;

  let raw: unknown = hours;
  if (typeof hours === 'object' && !Array.isArray(hours)) {
    const data = hours as Record<string, unknown>;
    const dayHours = extractDayHoursFromObject(data, day);
    if (dayHours !== null) return dayHours;

    raw = data.hours || data.regular;
  }

  if (typeof raw !== 'string') return MISSING_HOURS_LABEL;

  const trimmed = raw.trim();
  if (!trimmed) return MISSING_HOURS_LABEL;

  // Support existing seeded schedules such as "Sa-Th 09:00-19:00".
  const ruleMatch = trimmed.match(SCHEDULE_RULE_REGEX);
  if (ruleMatch) {
    const [, startCode, endCode, schedule] = ruleMatch;
    const start = DAY_CODES.indexOf(startCode);
    const end = DAY_CODES.indexOf(endCode || startCode);
    const dayOffset = (day - start + DAYS_PER_WEEK) % DAYS_PER_WEEK;
    const rangeLength = (end - start + DAYS_PER_WEEK) % DAYS_PER_WEEK;

    return dayOffset <= rangeLength && !schedule.includes(';')
      ? formatTime(schedule)
      : MISSING_HOURS_LABEL;
  }

  return STANDALONE_HOURS_REGEX.test(trimmed)
    ? formatTime(trimmed)
    : MISSING_HOURS_LABEL;
}

export function subscribeToLocalDay(changed: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;

  const refresh = () => {
    clearTimeout(timer);
    changed();
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    const delay =
      nextMidnight.getTime() - now.getTime() + MIDNIGHT_REFRESH_BUFFER_MS;
    timer = setTimeout(refresh, delay);
  };

  refresh();
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);

  return () => {
    clearTimeout(timer);
    window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', refresh);
  };
}