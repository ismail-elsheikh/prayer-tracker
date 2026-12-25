// dates.js — calendar dates, Hijri (Umm al-Qura) conversion, Arabic labels.
// Everything here works on LOCAL calendar dates. A "key" is always "YYYY-MM-DD"
// built from the device's local year/month/day, never from toISOString(), so a
// timezone or DST change can never shift a record to another day.

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const PRAYER_LABELS = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export const WEEKDAYS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const WEEKDAYS_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
export const GREG_MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];
export const HIJRI_MONTHS_AR = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة',
];

export function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Local calendar date key for a Date. */
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayKey() {
  return dateKey(new Date());
}

export function parseKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

export function isValidKey(key) {
  const p = parseKey(key);
  if (!p) return false;
  const dt = new Date(p.y, p.m - 1, p.d, 12, 0, 0, 0);
  return dt.getFullYear() === p.y && dt.getMonth() === p.m - 1 && dt.getDate() === p.d;
}

/** A local Date at midday for a key. Midday avoids DST edges at 00:00 and 23:xx. */
export function keyToDate(key, hour = 12) {
  const p = parseKey(key);
  if (!p) return null;
  return new Date(p.y, p.m - 1, p.d, hour, 0, 0, 0);
}

/** Shift a key by whole days, safely across month, year and DST boundaries. */
export function addDays(key, delta) {
  const p = parseKey(key);
  if (!p) return key;
  const dt = new Date(p.y, p.m - 1, p.d + delta, 12, 0, 0, 0);
  return dateKey(dt);
}

export function daysBetween(fromKey, toKey) {
  const a = keyToDate(fromKey);
  const b = keyToDate(toKey);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function weekdayOf(key) {
  const dt = keyToDate(key);
  return dt ? dt.getDay() : 0;
}

/** First day of the Gregorian month containing key. */
export function monthStart(key) {
  const p = parseKey(key);
  return `${p.y}-${pad2(p.m)}-01`;
}

export function monthEnd(key) {
  const p = parseKey(key);
  const dt = new Date(p.y, p.m, 0, 12, 0, 0, 0); // day 0 of next month
  return dateKey(dt);
}

export function addMonths(monthKey, delta) {
  const p = parseKey(`${monthKey}-01`);
  const dt = new Date(p.y, p.m - 1 + delta, 1, 12, 0, 0, 0);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
}

export function monthKeyOf(key) {
  const p = parseKey(key);
  return `${p.y}-${pad2(p.m)}`;
}

export function gregMonthLabel(monthKey) {
  const p = parseKey(`${monthKey}-01`);
  return `${GREG_MONTHS_AR[p.m - 1]} ${p.y}`;
}

export function gregDateLabel(key) {
  const p = parseKey(key);
  if (!p) return '';
  return `${p.d} ${GREG_MONTHS_AR[p.m - 1]} ${p.y}`;
}

export function fullDateLabel(key) {
  const p = parseKey(key);
  if (!p) return '';
  return `${WEEKDAYS_AR[weekdayOf(key)]} ${p.d} ${GREG_MONTHS_AR[p.m - 1]} ${p.y}`;
}

// ---------------------------------------------------------------------------
// Hijri (Umm al-Qura) via the platform's Intl calendar data.
// ---------------------------------------------------------------------------

let hijriFormatter = null;
let hijriAvailable = null;

function buildHijriFormatter() {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    // Probe it: some runtimes accept the locale but silently return Gregorian.
    const probe = fmt.formatToParts(new Date(2024, 2, 11, 12, 0, 0, 0));
    const hasYear = probe.some((p) => p.type === 'year');
    const yearPart = probe.find((p) => p.type === 'year');
    if (!hasYear || !yearPart) return null;
    const y = Number(String(yearPart.value).replace(/[^\d]/g, ''));
    if (!(y > 1300 && y < 1600)) return null; // 1445 AH, not 2024 CE
    return fmt;
  } catch (e) {
    return null;
  }
}

/** True when the device's Intl carries real Umm al-Qura data. */
export function hijriIsPrecise() {
  if (hijriAvailable === null) {
    hijriFormatter = buildHijriFormatter();
    hijriAvailable = !!hijriFormatter;
  }
  return hijriAvailable;
}

/** Tabular (Kuwaiti algorithm) Islamic calendar. Used only as a fallback. */
function gregToHijriTabular(gy, gm, gd) {
  let jd;
  if (gy > 1582 || (gy === 1582 && gm > 10) || (gy === 1582 && gm === 10 && gd >= 15)) {
    jd = Math.floor((1461 * (gy + 4800 + Math.floor((gm - 14) / 12))) / 4) +
      Math.floor((367 * (gm - 2 - 12 * Math.floor((gm - 14) / 12))) / 12) -
      Math.floor((3 * Math.floor((gy + 4900 + Math.floor((gm - 14) / 12)) / 100)) / 4) + gd - 32075;
  } else {
    jd = 367 * gy - Math.floor((7 * (gy + 5001 + Math.floor((gm - 9) / 7))) / 4) +
      Math.floor((275 * gm) / 9) + gd + 1729777;
  }
  const l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  const l2 = l - 10631 * n + 354;
  const j = Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) +
    Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  const l3 = l2 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const m = Math.floor((24 * l3) / 709);
  const d = l3 - Math.floor((709 * m) / 24);
  const y = 30 * n + j - 30;
  return { y, m, d };
}

/** Hijri date for a local date key: { y, m (1-12), d, precise }. */
export function hijriOf(key) {
  const dt = keyToDate(key);
  if (!dt) return { y: 0, m: 0, d: 0, precise: false };
  if (hijriIsPrecise()) {
    try {
      const parts = hijriFormatter.formatToParts(dt);
      const get = (t) => Number(String((parts.find((p) => p.type === t) || {}).value || '').replace(/[^\d]/g, ''));
      const y = get('year');
      const m = get('month');
      const d = get('day');
      if (y && m >= 1 && m <= 12 && d >= 1 && d <= 30) return { y, m, d, precise: true };
    } catch (e) {
      /* fall through to the tabular calendar */
    }
  }
  const p = parseKey(key);
  const t = gregToHijriTabular(p.y, p.m, p.d);
  return { y: t.y, m: t.m, d: t.d, precise: false };
}

export function hijriDayLabel(key) {
  const h = hijriOf(key);
  return `${h.d} ${HIJRI_MONTHS_AR[h.m - 1]}`;
}

export function hijriFullLabel(key) {
  const h = hijriOf(key);
  return `${h.d} ${HIJRI_MONTHS_AR[h.m - 1]} ${h.y}هـ`;
}

/** Ramadan test for a day. */
export function isRamadan(key) {
  return hijriOf(key).m === 9;
}

/**
 * Hijri month label spanning a Gregorian month: either one Hijri month, or two
 * when the boundary falls inside it.
 */
export function hijriSpanLabel(monthKey) {
  const first = `${monthKey}-01`;
  const last = monthEnd(first);
  const a = hijriOf(first);
  const b = hijriOf(last);
  if (a.y === b.y && a.m === b.m) return `${HIJRI_MONTHS_AR[a.m - 1]} ${a.y}هـ`;
  if (a.y === b.y) return `${HIJRI_MONTHS_AR[a.m - 1]} – ${HIJRI_MONTHS_AR[b.m - 1]} ${b.y}هـ`;
  return `${HIJRI_MONTHS_AR[a.m - 1]} ${a.y}هـ – ${HIJRI_MONTHS_AR[b.m - 1]} ${b.y}هـ`;
}

/**
 * A sanity check on the device clock. Returns null when nothing looks wrong,
 * otherwise { kind, message }. We never silently write to a day the clock
 * cannot be trusted for.
 */
export function clockCheck(state, today) {
  const days = state && state.days ? Object.keys(state.days) : [];
  if (!days.length) return null;
  const newest = days.reduce((a, b) => (a > b ? a : b));
  if (today < newest) {
    return {
      kind: 'behind',
      newest,
      message: `تاريخ الجهاز (${today}) قبل آخر يوم سجلته (${newest}). راجع التاريخ والساعة قبل ما تسجل، عشان ما يتكتبش اليوم في مكان غلط.`,
    };
  }
  const gap = daysBetween(newest, today);
  if (gap > 400) {
    return {
      kind: 'ahead',
      newest,
      message: `آخر يوم سجلته كان ${newest}، والنهارده ${today}. لو ده مش صح راجع تاريخ الجهاز قبل ما تسجل.`,
    };
  }
  return null;
}
