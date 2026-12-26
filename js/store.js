// store.js — the whole log lives in localStorage on this device and nowhere else.
// Every save keeps a rolling backup copy so a bad write or a cleared key can be
// recovered. The schema carries a version so later changes can migrate it.
//
// v1 -> v2 (sunnah counts):
//   days[].n used to hold booleans (a sunnah was either ticked or not). It now
//   holds small counts. Every stored `true` migrates to a count of 1, so the
//   history of what he already recorded is kept exactly as it was. Fard records
//   in days[].p are untouched by that step, and the storage key never changes.

import { todayKey, isValidKey, PRAYERS } from './dates.js';

export const STORAGE_KEY = 'salah.log';
export const BACKUP_KEY = 'salah.log.backup';
export const SCHEMA_VERSION = 2;

// Order the sunnah appear in, day by day.
export const SUNNAH_KEYS = [
  'fajr_before', 'dhuhr_before', 'dhuhr_after', 'maghrib_after', 'isha_after',
  'witr', 'duha', 'masjid', 'qiyam', 'taraweeh',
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
  masjid: 'سنة تحية المسجد',
  qiyam: 'سنة قيام الليل',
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
  masjid: '',
  qiyam: '',
  taraweeh: 'في رمضان',
};

export const DEFAULT_SETTINGS = {
  sunnah: true,
  witr: true,
  duha: true,
};

export const MAX_CUSTOM_SUNNAH = 40;
export const MAX_SUNNAH_COUNT = 99;
export const MAX_NAME_LENGTH = 40;

export function emptyState() {
  return {
    v: SCHEMA_VERSION,
    created: todayKey(),
    settings: { ...DEFAULT_SETTINGS },
    customSunnah: [],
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

function makeId() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  let out = 'c_';
  for (let i = 0; i < 8; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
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

/** A stored sunnah value, whatever shape it arrived in, as a count. */
function normalizeCount(value) {
  if (value === true) return 1;            // v1 tick
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(MAX_SUNNAH_COUNT, Math.floor(value)));
  }
  return 0;
}

function cleanName(name) {
  return String(name == null ? '' : name).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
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

  // Custom sunnah first: the day loop needs their ids to keep their counts.
  const customRaw = Array.isArray(raw.customSunnah) ? raw.customSunnah : [];
  const seenNames = new Set();
  const seenIds = new Set();
  for (const item of customRaw) {
    if (!item || typeof item !== 'object') continue;
    const name = cleanName(item.name);
    if (!name) continue;
    const nameKey = name.toLowerCase();
    if (seenNames.has(nameKey)) continue;
    let id = typeof item.id === 'string' && /^c_[a-z0-9]{4,16}$/.test(item.id) ? item.id : makeId();
    if (seenIds.has(id) || SUNNAH_KEYS.includes(id)) id = makeId();
    seenNames.add(nameKey);
    seenIds.add(id);
    state.customSunnah.push({ id, name });
    if (state.customSunnah.length >= MAX_CUSTOM_SUNNAH) break;
  }

  const knownIds = new Set([...SUNNAH_KEYS, ...state.customSunnah.map((c) => c.id)]);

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
    for (const id of Object.keys(sunnah)) {
      if (!knownIds.has(id)) continue;
      const count = normalizeCount(sunnah[id]);
      if (count > 0) day.n[id] = count;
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

// ---------------------------------------------------------------------------
// Sunnah counts
// ---------------------------------------------------------------------------

/** How many times a sunnah was recorded on a day. */
export function sunnahCount(state, key, id) {
  const day = state.days[key];
  if (!day || !day.n) return 0;
  const value = day.n[id];
  return typeof value === 'number' && value > 0 ? value : 0;
}

export function setSunnahCount(state, key, id, count) {
  const day = ensureDay(state, key);
  const next = Math.max(0, Math.min(MAX_SUNNAH_COUNT, Math.floor(count)));
  if (next > 0) day.n[id] = next;
  else delete day.n[id];
  pruneDay(state, key);
}

export function bumpSunnah(state, key, id, delta) {
  setSunnahCount(state, key, id, sunnahCount(state, key, id) + delta);
}

/** Every sunnah that can be shown for a day, in order. */
export function sunnahForDay(state, isRamadan) {
  const out = [];
  for (const id of SUNNAH_KEYS) {
    if (id === 'taraweeh' && !isRamadan) continue;
    if (id === 'witr' && !state.settings.witr) continue;
    if (id === 'duha' && !state.settings.duha) continue;
    out.push({ id, name: SUNNAH_LABELS[id], hint: SUNNAH_HINTS[id] || '', custom: false });
  }
  for (const item of state.customSunnah || []) {
    out.push({ id: item.id, name: item.name, hint: '', custom: true });
  }
  return out;
}

export function allSunnahIds(state) {
  return [...SUNNAH_KEYS, ...(state.customSunnah || []).map((c) => c.id)];
}

export function sunnahName(state, id) {
  if (SUNNAH_LABELS[id]) return SUNNAH_LABELS[id];
  const found = (state.customSunnah || []).find((c) => c.id === id);
  return found ? found.name : '';
}

export function addCustomSunnah(state, name) {
  const clean = cleanName(name);
  if (!clean) return { ok: false, error: 'empty' };
  const lower = clean.toLowerCase();
  // Compare against every built-in name, whether or not it is switched on
  // right now, plus whatever he already added.
  const taken = SUNNAH_KEYS.some((id) => SUNNAH_LABELS[id].toLowerCase() === lower)
    || (state.customSunnah || []).some((c) => c.name.toLowerCase() === lower);
  if (taken) return { ok: false, error: 'duplicate' };
  if ((state.customSunnah || []).length >= MAX_CUSTOM_SUNNAH) return { ok: false, error: 'full' };
  const item = { id: makeId(), name: clean };
  if (!state.customSunnah) state.customSunnah = [];
  state.customSunnah.push(item);
  return { ok: true, item };
}

export function removeCustomSunnah(state, id) {
  const before = (state.customSunnah || []).length;
  state.customSunnah = (state.customSunnah || []).filter((c) => c.id !== id);
  const removed = state.customSunnah.length !== before;
  if (removed) {
    // Its counts go with it, so no invisible history is left behind.
    for (const key of Object.keys(state.days)) {
      const day = state.days[key];
      if (day && day.n && id in day.n) {
        delete day.n[id];
        pruneDay(state, key);
      }
    }
  }
  return removed;
}

/** How many sunnah were recorded on a day, across every sunnah. */
export function sunnahDayTotal(state, key) {
  const day = state.days[key];
  if (!day || !day.n) return 0;
  let total = 0;
  for (const id of allSunnahIds(state)) {
    const value = day.n[id];
    if (typeof value === 'number' && value > 0) total += value;
  }
  return total;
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
