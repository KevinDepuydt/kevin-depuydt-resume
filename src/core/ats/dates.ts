export const RECENCY_YEARS = 5;

const OPEN_END = /\b(?:aujourd'?hui|today|present|présent|now|depuis|since|ongoing|en cours)(?![\p{L}])/iu;
const MONTH_YEAR = /(\d{1,2})\s*\/\s*(\d{4})/;
const YEAR = /\b(\d{4})\b/;

/** End of an experience period: a Date, 'present' when still ongoing, undefined when unreadable. */
export function parseExperienceEnd(date: string): Date | 'present' | undefined {
  const parts = date.split(/\s*[-–—]\s*/);
  const end = parts[parts.length - 1].trim();
  if (OPEN_END.test(end)) return 'present';
  const monthYear = MONTH_YEAR.exec(end);
  if (monthYear) return new Date(Number(monthYear[2]), Number(monthYear[1]) - 1, 1);
  const year = YEAR.exec(end);
  if (year) return new Date(Number(year[1]), 11, 31);
  return undefined;
}

/** True when the period is ongoing, unreadable/missing, or ended no earlier than `years` calendar years before `now`. */
export function isRecent(date: string | undefined, now: Date, years = RECENCY_YEARS): boolean {
  if (date === undefined) return true;
  const end = parseExperienceEnd(date);
  if (end === undefined || end === 'present') return true;
  // Year granularity: dates are often year-only, so compare calendar years.
  return end.getFullYear() >= now.getFullYear() - years;
}
