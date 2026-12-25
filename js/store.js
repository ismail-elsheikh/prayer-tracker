// store.js — the whole log lives in localStorage on this device and nowhere else.
// Every save keeps a rolling backup copy so a bad write or a cleared key can be
// recovered. The schema carries a version so later changes can migrate it.

import { todayKey, isValidKey, PRAYERS } from './dates.js';

export const STORAGE_KEY = 'salah.log';
export const BACKUP_KEY = 'salah.log.backup';
export const SCHEMA_VERSION = 1;

export const SUNNAH_KEYS = [
  'fajr_before', 'dhuhr_before', 'dhuhr_after', 'maghrib_after', 'isha_after',
  'witr', 'duha', 'taraweeh',
];

export const RAWATIB_KEYS = ['fajr_before', 'dhuhr_before', 'dhuhr_after', 'maghrib_after', 'isha_after'];

export const SUNNAH_LABELS = {
  fajr_before: 'سنة الفجر',
  dhuhr_before: 'سنة الظهر القبلية',
  dhuhr_after: 'سنة الظهر البعدية',
  maghrib_after: 'سنة المغرب',
  isha_after: 'سنة العشاء',
  witr: 'الوتر',
  duha: 'الضحى',
  taraweeh: 'التراويح',
};

export const SUNNAH_HINTS = {
  fajr_before: 'ركعتان',
  dhuhr_before: 'أربع',
  dhuhr_after: 'ركعتان',
  maghrib_after: 'ركعتان',
  isha_after: 'ركعتان',
  witr: '',
  duha: '',
  taraweeh: 'في رمضان',
};

export const DEFAULT_SETTINGS = {
  sunnah: true,
  witr: true,
  duha: true,
};

export function emptyState() {
  return {
    v: SCHEMA_VERSION,
    created: todayKey(),
    settings: { ...DEFAULT_SETTINGS },
    days: {},
  };
}

function safeParse(raw) {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' ? value : null;
  } catch (e) {
    return null;
  }
}

function normalizePrayer(rec) {
  if (!rec || typeof rec !== 'object') return null;
  const s = rec.s === 'p' || rec.s === 'm' ? rec.s : null;
  if (!s) return null;
  const out = { s };
  if (s === 'p') {
    if (rec.m === 'j' || rec.m === 'a') out.m = rec.m;
    if (rec.t === 'o' || rec.t === 'l') out.t = rec.t;
  }
  if (typeof rec.q === 'string' && isValidKey(rec.q)) out.q = rec.q;
  return out;
}

/** Bring any stored shape up to the current schema and drop anything invalid. */
export function migrate(raw) {
  const state = emptyState();
  if (!raw || typeof raw !== 'object') return state;

  state.created = typeof raw.created === 'string' && isValidKey(raw.created) ? raw.created : state.created;

  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (typeof settings[key] === 'boolean') state.settings[key] = settings[key];
  }

  const days = raw.days && typeof raw.days === 'object' ? raw.days : {};
  for (const key of Object.keys(days)) {
    if (!isValidKey(key)) continue;
    const src = days[key];
    if (!src || typeof src !== 'object') continue;
    const day = { p: {}, n: {}, note: '' };

    const prayers = src.p && typeof src.p === 'object' ? src.p : {};
    for (const prayer of PRAYERS) {
      const rec = normalizePrayer(prayers[prayer]);
      if (rec) day.p[prayer] = rec;
    }

    const sunnah = src.n && typeof src.n === 'object' ? src.n : {};
    for (const s of SUNNAH_KEYS) {
      if (sunnah[s] === true) day.n[s] = true;
    }

    if (typeof src.note === 'string') day.note = src.note.slice(0, 500);

    if (Object.keys(day.p).length || Object.keys(day.n).length || day.note) {
      state.days[key] = day;
    }
  }

  state.v = SCHEMA_VERSION;
  return state;
}

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return { state: emptyState(), storage: 'blocked', recovered: false };
  }

  if (!raw) {
    // Nothing under the main key: a backup may still hold the log.
    const backup = safeParse(localStorage.getItem(BACKUP_KEY));
    if (backup && backup.state) {
      return { state: migrate(backup.state), storage: 'ok', recovered: true };
    }
    return { state: emptyState(), storage: 'ok', recovered: false };
  }

  const parsed = safeParse(raw);
  if (!parsed) {
    const backup = safeParse(localStorage.getItem(BACKUP_KEY));
    if (backup && backup.state) {
      return { state: migrate(backup.state), storage: 'ok', recovered: true, corrupt: true };
    }
    return { state: emptyState(), storage: 'corrupt', recovered: false };
  }

  const state = migrate(parsed);
  // A shape from an older build is written back once in the current schema.
  if (parsed.v !== SCHEMA_VERSION) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* keep the in-memory copy */ }
  }
  return { state, storage: 'ok', recovered: false };
}

export function save(state) {
  const payload = JSON.stringify(state);
  try {
    localStorage.setItem(STORAGE_KEY, payload);
  } catch (e) {
    return { ok: false, error: e && e.name === 'QuotaExceededError' ? 'quota' : 'unknown' };
  }
  // Rolling backup, refreshed at most once a day, so a bad write has a way back.
  try {
    const backupRaw = safeParse(localStorage.getItem(BACKUP_KEY));
    const today = todayKey();
    if (!backupRaw || backupRaw.day !== today) {
      localStorage.setItem(BACKUP_KEY, JSON.stringify({ day: today, state }));
    }
  } catch (e) {
    /* the backup is a convenience; never let it block a save */
  }
  return { ok: true };
}

export function clearAll() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(BACKUP_KEY);
  } catch (e) {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Day and prayer helpers
// ---------------------------------------------------------------------------

export function getDay(state, key) {
  return state.days[key] || null;
}

function ensureDay(state, key) {
  if (!state.days[key]) state.days[key] = { p: {}, n: {}, note: '' };
  return state.days[key];
}

function pruneDay(state, key) {
  const day = state.days[key];
  if (!day) return;
  if (!Object.keys(day.p).length && !Object.keys(day.n).length && !day.note) delete state.days[key];
}

export function setPrayer(state, key, prayer, patch) {
  const day = ensureDay(state, key);
  const current = day.p[prayer] || null;
  if (patch === null) {
    delete day.p[prayer];
    pruneDay(state, key);
    return;
  }
  const next = { ...(current || {}), ...patch };
  if (next.s === 'm') {
    delete next.m;
    delete next.t;
  }
  day.p[prayer] = next;
  pruneDay(state, key);
}

export function setSunnah(state, key, sunnahKey, value) {
  const day = ensureDay(state, key);
  if (value) day.n[sunnahKey] = true;
  else delete day.n[sunnahKey];
  pruneDay(state, key);
}

export function setNote(state, key, text) {
  const day = ensureDay(state, key);
  day.note = String(text || '').slice(0, 500);
  pruneDay(state, key);
}

export function markQada(state, key, prayer, qadaDate) {
  const day = ensureDay(state, key);
  const rec = day.p[prayer];
  if (!rec) return;
  rec.q = qadaDate && isValidKey(qadaDate) ? qadaDate : null;
  if (!rec.q) delete rec.q;
  pruneDay(state, key);
}

/** A prayer that counts as prayed today, ignoring whether it was made up later. */
export function isPrayed(rec) {
  return !!rec && rec.s === 'p';
}

export function isMissed(rec) {
  return !!rec && rec.s === 'm';
}

export function isOwed(rec) {
  return isMissed(rec) && !rec.q;
}

export function isMadeUp(rec) {
  return isMissed(rec) && !!rec.q;
}
