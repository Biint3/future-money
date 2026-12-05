// Calendar dates for the engine. A date is an ISO string ('2028-03-15') at the edges and a day
// number (days since 1970-01-01, UTC) inside the loop, so comparisons and differences are integers.

// Integer arithmetic on the proleptic Gregorian calendar (H. Hinnant's days_from_civil and
// civil_from_days), so the Monte Carlo loop creates no Date objects.

/** Day number of a year, month (1–12) and day. Overflow rolls on (month 13 = January next year, 29 February 2027 = 1 March). */
export function dayFrom(y: number, mo: number, d: number): number {
  y += Math.floor((mo - 1) / 12); mo = ((mo - 1) % 12 + 12) % 12 + 1;
  const yy = mo <= 2 ? y - 1 : y, era = Math.floor(yy / 400), yoe = yy - era * 400;
  const doy = Math.floor((153 * (mo + (mo > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

export function ymd(day: number): { y: number; m: number; d: number } {
  const z = day + 719468, era = Math.floor(z / 146097), doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153);
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d: doy - Math.floor((153 * mp + 2) / 5) + 1 };
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const daysInMonth = (y: number, mo: number): number => (mo === 2 && isLeap(y) ? 29 : DIM[mo - 1]);

/** Day number of an ISO date 'YYYY-MM-DD'. NaN if the text is not a real calendar date. */
export function dayOf(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return NaN;
  const y = +m[1], mo = +m[2], d = +m[3];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo) ? dayFrom(y, mo, d) : NaN;
}

export const isIsoDate = (s: unknown): s is string => typeof s === 'string' && Number.isFinite(dayOf(s));


export function isoOf(day: number): string {
  const { y, m, d } = ymd(day);
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}


/**
 * The date someone born on `birth` turns `age`. A 29 February birthday falls on 1 March in other years.
 */
export function birthday(birth: number, age: number): number {
  const b = ymd(birth);
  return dayFrom(b.y + age, b.m, b.d);
}

/** Completed years of age on a day. */
export function ageOn(birth: number, day: number): number {
  const b = ymd(birth), t = ymd(day);
  return t.y - b.y - (t.m < b.m || (t.m === b.m && t.d < b.d) ? 1 : 0);
}

/**
 * Position on a month scale: whole months since year 0 plus the share of the month that has passed.
 * The difference of two positions is the time between them in months: each calendar month counts
 * as one twelfth of a year, split by its days (so 15 March → 15 April is not exactly one month).
 */
export function monthPos(day: number): number {
  const { y, m, d } = ymd(day);
  return y * 12 + (m - 1) + (d - 1) / daysInMonth(y, m);
}

/** Time from one day to another in years on the month scale. */
export const yearsBetween = (a: number, b: number): number => (monthPos(b) - monthPos(a)) / 12;

/** Today's date as ISO, in the browser's own time zone. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
