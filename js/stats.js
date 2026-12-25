// stats.js — pure counting over the log. No DOM, no storage.

import { PRAYERS, addDays, monthEnd, monthStart, daysBetween } from './dates.js';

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
