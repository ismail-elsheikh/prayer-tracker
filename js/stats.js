// stats.js — pure counting over the log. No DOM, no storage.

import { PRAYERS, addDays, monthEnd, monthStart, daysBetween, weekdayOf } from './dates.js';
import { SUNNAH_KEYS } from './store.js';

function blankPrayerBucket() {
  return { prayed: 0, missed: 0, owed: 0, madeUp: 0, jamaa: 0, alone: 0, ontime: 0, late: 0 };
}

export function blankTotals() {
  const byPrayer = {};
  for (const p of PRAYERS) byPrayer[p] = blankPrayerBucket();
  return {
    ...blankPrayerBucket(),
    byPrayer,
    daysRecorded: 0,
    daysComplete: 0,
    qadaDone: 0,
  };
}

/** Add one prayer record into a totals object. */
function addRecord(totals, prayer, rec) {
  if (!rec) return;
  const bucket = totals.byPrayer[prayer];
  if (rec.s === 'p') {
    totals.prayed += 1;
    bucket.prayed += 1;
    if (rec.m === 'j') { totals.jamaa += 1; bucket.jamaa += 1; }
    else if (rec.m === 'a') { totals.alone += 1; bucket.alone += 1; }
    if (rec.t === 'o') { totals.ontime += 1; bucket.ontime += 1; }
    else if (rec.t === 'l') { totals.late += 1; bucket.late += 1; }
  } else if (rec.s === 'm') {
    totals.missed += 1;
    bucket.missed += 1;
    if (rec.q) { totals.madeUp += 1; bucket.madeUp += 1; }
    else { totals.owed += 1; bucket.owed += 1; }
  }
}

export function dayTotals(day) {
  const totals = blankTotals();
  if (!day) return totals;
  let recorded = 0;
  let prayed = 0;
  for (const prayer of PRAYERS) {
    const rec = day.p && day.p[prayer];
    if (rec) recorded += 1;
    if (rec && rec.s === 'p') prayed += 1;
    addRecord(totals, prayer, rec);
  }
  totals.daysRecorded = recorded ? 1 : 0;
  totals.daysComplete = prayed === PRAYERS.length ? 1 : 0;
  return totals;
}

/** Inclusive range over date keys. */
export function rangeTotals(state, fromKey, toKey) {
  const totals = blankTotals();
  const days = state && state.days ? state.days : {};
  let cursor = fromKey;
  let guard = 0;
  while (cursor <= toKey && guard < 4000) {
    const day = days[cursor];
    if (day) {
      let recorded = 0;
      let prayed = 0;
      for (const prayer of PRAYERS) {
        const rec = day.p && day.p[prayer];
        if (rec) recorded += 1;
        if (rec && rec.s === 'p') prayed += 1;
        addRecord(totals, prayer, rec);
      }
      if (recorded) totals.daysRecorded += 1;
      if (prayed === PRAYERS.length) totals.daysComplete += 1;
    }
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  // Qada performed inside the range, wherever the original prayer sits.
  for (const key of Object.keys(days)) {
    const day = days[key];
    if (!day || !day.p) continue;
    for (const prayer of PRAYERS) {
      const rec = day.p[prayer];
      if (rec && rec.s === 'm' && rec.q && rec.q >= fromKey && rec.q <= toKey) totals.qadaDone += 1;
    }
  }
  return totals;
}

export function percent(part, whole) {
  if (!whole) return null;
  return Math.round((part / whole) * 100);
}

/** Days where all five prayers are recorded as prayed. */
export function isCompleteDay(day) {
  if (!day || !day.p) return false;
  return PRAYERS.every((p) => day.p[p] && day.p[p].s === 'p');
}

export function currentStreak(state, today) {
  const days = state && state.days ? state.days : {};
  let cursor = today;
  if (!isCompleteDay(days[cursor])) cursor = addDays(cursor, -1);
  let streak = 0;
  let guard = 0;
  while (guard < 4000 && isCompleteDay(days[cursor])) {
    streak += 1;
    cursor = addDays(cursor, -1);
    guard += 1;
  }
  return streak;
}

export function bestStreak(state) {
  const keys = Object.keys((state && state.days) || {}).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const key of keys) {
    if (!isCompleteDay(state.days[key])) { run = 0; prev = key; continue; }
    if (prev && daysBetween(prev, key) === 1) run += 1;
    else run = 1;
    if (run > best) best = run;
    prev = key;
  }
  return best;
}

export function monthStats(state, monthKey, today) {
  const start = monthStart(`${monthKey}-01`);
  let end = monthEnd(start);
  if (today && end > today) end = today;
  if (start > end) return { totals: blankTotals(), start, end, empty: true };
  return { totals: rangeTotals(state, start, end), start, end, empty: false };
}

export function yearStats(state, year, today) {
  const start = `${year}-01-01`;
  let end = `${year}-12-31`;
  if (today && end > today) end = today;
  return rangeTotals(state, start, end);
}

/**
 * A per-day score for the heat strip: 0 when nothing is recorded, otherwise the
 * share of the five prayers prayed, with missed ones dragging it down.
 */
export function dayScore(day) {
  if (!day || !day.p) return 0;
  let score = 0;
  for (const p of PRAYERS) {
    const rec = day.p[p];
    if (!rec) continue;
    if (rec.s === 'p') score += 1;
    else if (rec.s === 'm' && rec.q) score += 0.5;
  }
  return score / PRAYERS.length;
}

export function monthOfYear(state, year, today) {
  const out = [];
  for (let m = 1; m <= 12; m += 1) {
    const key = `${year}-${String(m).padStart(2, '0')}`;
    const s = monthStats(state, key, today);
    out.push({ monthKey: key, totals: s.totals, empty: s.empty });
  }
  return out;
}


// ---------------------------------------------------------------------------
// Sunnah counts. No targets, no denominators: only how many were prayed.
// ---------------------------------------------------------------------------

/** The Saturday that starts the week containing key (the week starts Saturday). */
export function weekStart(key) {
  const back = (weekdayOf(key) + 1) % 7;
  return addDays(key, -back);
}

/** Known sunnah ids: the built-in ones plus whatever he added himself. */
export function sunnahIds(state) {
  return [...SUNNAH_KEYS, ...((state && state.customSunnah) || []).map((c) => c.id)];
}

/** Total sunnah recorded in an inclusive range, and the count for each sunnah. */
export function sunnahTotals(state, fromKey, toKey) {
  const ids = sunnahIds(state);
  const byId = {};
  for (const id of ids) byId[id] = 0;
  let total = 0;
  const days = (state && state.days) || {};
  for (const key of Object.keys(days)) {
    if (key < fromKey || key > toKey) continue;
    const n = days[key] && days[key].n;
    if (!n) continue;
    for (const id of ids) {
      const value = n[id];
      if (typeof value === 'number' && value > 0) {
        byId[id] += value;
        total += value;
      }
    }
  }
  return { total, byId };
}

/** Per-sunnah counts for a range, biggest first. */
export function sunnahBreakdown(state, fromKey, toKey) {
  const { byId } = sunnahTotals(state, fromKey, toKey);
  return Object.keys(byId)
    .map((id) => ({ id, count: byId[id] }))
    .sort((a, b) => b.count - a.count);
}

/** Whether any day of the log falls inside an inclusive range. */
export function hasDayInRange(state, fromKey, toKey) {
  const days = (state && state.days) || {};
  for (const key of Object.keys(days)) {
    if (key >= fromKey && key <= toKey) return true;
  }
  return false;
}

/** The oldest day in the log, or null when it is empty. */
export function firstDayKey(state) {
  const keys = Object.keys((state && state.days) || {});
  if (!keys.length) return null;
  return keys.reduce((a, b) => (a < b ? a : b));
}
