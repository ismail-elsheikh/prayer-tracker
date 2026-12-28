import * as D from './js/dates.js';
import * as S from './js/store.js';
import * as ST from './js/stats.js';

// ---------------------------------------------------------------------------
// App state
// ---------------------------------------------------------------------------

const APP = {
  data: null,
  screen: 'today',
  day: null,
  month: null,
  range: 'month',
  sheet: null,
  storage: 'ok',
  clock: null,
  recovered: false,
  confirmClear: false,
  confirmRemove: null,
  sunnahError: null,
  sunnahMode: 'month',
  sunnahMonth: null,
  sunnahYear: null,
  notice: null,
  lastExport: null,
  installEvent: null,
  today: null,
};

const $ = (sel) => document.querySelector(sel);

function icon(path, extra = '') {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extra}>${path}</svg>`;
}

const ICONS = {
  today: icon('<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/>'),
  log: icon('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'),
  stats: icon('<path d="M5 19V11M12 19V5M19 19v-5"/>'),
  settings: icon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  back: icon('<path d="M15 5l-7 7 7 7"/>'),
  chevronRight: icon('<path d="M9 5l7 7-7 7"/>'),
  chevronLeft: icon('<path d="M15 5l-7 7 7 7"/>'),
  arch: icon('<path d="M6 20v-8a6 6 0 0 1 12 0v8"/><path d="M6 20h12"/>'),
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function stateOf(rec) {
  if (!rec) return 'none';
  if (rec.s === 'm') return rec.q ? 'q' : 'm';
  if (rec.s === 'p') {
    if (rec.t === 'l') return 'pl';
    if (rec.m === 'j') return 'pj';
    if (rec.m === 'a') return 'pa';
    return 'p';
  }
  return 'none';
}

function stateText(rec) {
  if (!rec) return 'لم تُسجل';
  if (rec.s === 'm') {
    return rec.q ? `اتقضت في ${D.gregDateLabel(rec.q)}` : 'فاتتني · لسه مطلوبة';
  }
  const bits = [];
  if (rec.m === 'j') bits.push('في جماعة');
  else if (rec.m === 'a') bits.push('منفرد');
  if (rec.t === 'o') bits.push('في وقتها');
  else if (rec.t === 'l') bits.push('خارج وقتها');
  return bits.length ? bits.join(' · ') : 'مسجلة';
}

function esc(text) {
  return String(text == null ? '' : text).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function pct(value) {
  return value === null || value === undefined ? '—' : `${value}%`;
}

function commit() {
  const res = S.save(APP.data);
  if (!res.ok) {
    APP.notice = res.error === 'quota'
      ? 'مساحة التخزين على الجهاز اتملأت، فالتسجيل الأخير ما اتحفظش. اطلع نسخة احتياطية من الإعدادات.'
      : 'مش قادر أحفظ على الجهاز دلوقتي. اطلع نسخة احتياطية من الإعدادات عشان ما تتلخبطش.';
  }
  render();
}

function haptic() {
  if (navigator.vibrate) {
    try { navigator.vibrate(8); } catch (e) { /* ignore */ }
  }
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

function topbar() {
  const today = APP.today;
  return `<div class="topbar">
    <div class="topbar__mark">${ICONS.arch}<span>سجل الصلوات</span></div>
    <div class="topbar__today">${D.HIJRI_MONTHS_AR[D.hijriOf(today).m - 1]} ${D.hijriOf(today).y}هـ</div>
  </div>`;
}

function noticeBlock() {
  let out = '';
  if (APP.notice) {
    out += `<div class="notice notice--bad">${APP.notice}</div>`;
  }
  if (APP.clock) {
    out += `<div class="notice">${APP.clock.message}</div>`;
  }
  if (APP.recovered) {
    out += `<div class="notice notice--info">رجّعت السجل من النسخة الاحتياطية اللي على الجهاز. راجع آخر الأيام للتأكد.</div>`;
  }
  if (APP.storage === 'blocked' || APP.storage === 'corrupt') {
    out += `<div class="notice notice--bad">المتصفح مش سامح بالحفظ على الجهاز (يمكن بتتصفح في وضع التصفح الخفي). التسجيل هيشتغل في الذاكرة بس ومش هيفضل بعد ما تقفل.</div>`;
  }
  return out;
}

function hero(key) {
  const isToday = key === APP.today;
  const day = S.getDay(APP.data, key);
  const prayed = day ? D.PRAYERS.filter((p) => day.p && day.p[p] && day.p[p].s === 'p').length : 0;
  const circ = 2 * Math.PI * 34;
  const offset = circ - (prayed / D.PRAYERS.length) * circ;
  const hijri = D.hijriOf(key);
  const ramadan = hijri.m === 9;

  return `<header class="hero">
    <div>
      <p class="hero__eyebrow">${isToday ? 'النهارده' : 'يوم'} · ${D.WEEKDAYS_AR[D.weekdayOf(key)]}</p>
      <h1 class="hero__date">${D.gregDateLabel(key)}</h1>
      <p class="hero__hijri">${D.hijriFullLabel(key)}</p>
      ${ramadan ? `<span class="ramadan">رمضان كريم · ${hijri.d} رمضان</span>` : ''}
    </div>
    <div class="ring" role="img" aria-label="${prayed} من ${D.PRAYERS.length}">
      <svg viewBox="0 0 82 82" aria-hidden="true">
        <circle class="ring__track" cx="41" cy="41" r="34"/>
        <circle class="ring__fill" cx="41" cy="41" r="34"
          stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"/>
      </svg>
      <span class="ring__num"><b>${prayed}</b><span>من ${D.PRAYERS.length}</span></span>
    </div>
  </header>`;
}

function prayerList(key) {
  const day = S.getDay(APP.data, key);
  return `<div class="prayers">${D.PRAYERS.map((prayer) => {
    const rec = day && day.p ? day.p[prayer] : null;
    const st = stateOf(rec);
    const badge = st === 'q' ? '<span class="prayer__badge">قضاء</span>' : '';
    return `<button class="prayer" data-act="open-prayer" data-key="${key}" data-prayer="${prayer}" data-state="${st}">
      <span class="prayer__dot"></span>
      <span class="prayer__body">
        <span class="prayer__name">${D.PRAYER_LABELS[prayer]}</span>
        <span class="prayer__state">${stateText(rec)}</span>
      </span>
      ${badge}
    </button>`;
  }).join('')}</div>`;
}

function pendingLine(key) {
  const day = S.getDay(APP.data, key);
  const missing = D.PRAYERS.filter((p) => !(day && day.p && day.p[p]));
  if (!missing.length) return 'الخمسة مسجلين. تمام.';
  if (missing.length === 5) return 'لسه مفيش حاجة مسجلة النهارده.';
  return `فاضل: ${missing.map((p) => D.PRAYER_LABELS[p]).join('، ')}`;
}

function sunnahSection(key, isToday) {
  if (!APP.data.settings.sunnah) return '';
  const items = S.sunnahForDay(APP.data, D.isRamadan(key));
  const total = S.sunnahDayTotal(APP.data, key);
  const totalLine = total
    ? `${total} ${total === 1 ? 'سنة' : 'سنن'} ${isToday ? 'النهارده' : 'في اليوم ده'}`
    : 'لسه مفيش سنة مسجلة';

  const rows = items.map((item) => {
    const count = S.sunnahCount(APP.data, key, item.id);
    return `<div class="sunnah-row" data-id="${item.id}"${count ? ' data-on="1"' : ''}>
      <span class="sunnah-row__main">
        <span class="sunnah-row__name">${esc(item.name)}</span>
        ${item.hint ? `<span class="sunnah-row__hint">${esc(item.hint)}</span>` : ''}
      </span>
      <span class="sunnah-row__count">${count || ''}</span>
      <button class="step" data-act="sunnah-dec" data-key="${key}" data-id="${item.id}"
        aria-label="قلل ${esc(item.name)}"${count ? '' : ' disabled'}>−</button>
      <button class="step step--plus" data-act="sunnah-inc" data-key="${key}" data-id="${item.id}"
        aria-label="زود ${esc(item.name)}">+</button>
    </div>`;
  }).join('');

  return `<div class="sunnah-head">
      <div class="sunnah-head__text">
        <h2>السنن</h2>
        <p>${totalLine}</p>
      </div>
      <button class="addbtn" data-act="open-add-sunnah" aria-label="ضيف سنة من عندك">+</button>
    </div>
    <div class="sunnah-list">${rows}</div>`;
}

function dayView() {
  const key = APP.day;
  const isToday = key === APP.today;
  return `${isToday ? '' : `<div style="padding-top:8px"><button class="iconbtn" data-act="back" aria-label="رجوع">${ICONS.back}</button></div>`}
    ${hero(key)}
    ${prayerList(key)}
    <p class="fineprint" style="margin-top:12px">${pendingLine(key)}</p>
    ${sunnahSection(key, isToday)}`;
}

function calendarView() {
  const first = `${APP.month}-01`;
  const last = D.monthEnd(first);
  const lead = D.weekdayOf(first);
  const total = Number(last.slice(-2));

  let cells = '';
  for (let i = 0; i < lead; i += 1) cells += '<div class="cell cell--empty"></div>';
  for (let d = 1; d <= total; d += 1) {
    const key = `${APP.month}-${String(d).padStart(2, '0')}`;
    const day = S.getDay(APP.data, key);
    const future = key > APP.today;
    const isToday = key === APP.today;
    const hijriFirst = D.hijriOf(key).d === 1;
    const bars = D.PRAYERS.map((p) => {
      const rec = day && day.p ? day.p[p] : null;
      return `<i data-s="${stateOf(rec)}"></i>`;
    }).join('');
    cells += `<button class="cell" data-act="open-day" data-key="${key}"
      ${future ? 'data-future="1" disabled' : ''}
      ${isToday ? 'data-today="1"' : ''}
      ${hijriFirst ? 'data-hijri="1"' : ''}
      aria-label="${D.gregDateLabel(key)}">
      <span>${d}</span>
      <span class="cell__bars">${bars}</span>
    </button>`;
  }

  const monthTotals = ST.monthStats(APP.data, APP.month, APP.today);
  const t = monthTotals.totals;
  const summary = t.prayed + t.missed === 0
    ? 'مفيش تسجيل في الشهر ده'
    : `${t.prayed} مسجلة · ${t.missed} فائتة · ${t.daysComplete} يوم كامل`;

  const monthBars = t.prayed + t.missed === 0 ? '' : `<div class="section-head"><h2>ملخص الشهر</h2></div>
    <div class="bars">${D.PRAYERS.map((p) => {
      const b = t.byPrayer[p];
      const recorded = b.prayed + b.missed;
      const share = recorded ? Math.round((b.prayed / recorded) * 100) : 0;
      return `<div class="bar">
        <div class="bar__top"><b>${D.PRAYER_LABELS[p]}</b><span>${recorded ? `${b.prayed} من ${recorded}` : 'مفيش تسجيل'}</span></div>
        <div class="bar__track"><div class="bar__fill" style="width:${recorded ? share : 0}%"></div></div>
      </div>`;
    }).join('')}</div>`;

  return `<div class="cal-head">
      <button class="iconbtn" data-act="prev-month" aria-label="الشهر اللي فات">${ICONS.chevronRight}</button>
      <div class="cal-head__title">
        <h1>${D.gregMonthLabel(APP.month)}</h1>
        <p>${D.hijriSpanLabel(APP.month)}</p>
      </div>
      <button class="iconbtn" data-act="next-month" aria-label="الشهر اللي جاي">${ICONS.chevronLeft}</button>
    </div>
    <div class="weekdays">${D.WEEKDAYS_SHORT.map((w) => `<span>${w}</span>`).join('')}</div>
    <div class="grid">${cells}</div>
    <p class="fineprint">${summary}</p>
    <div class="legend">
      <span><i style="background:var(--sage)"></i>جماعة</span>
      <span><i style="background:rgba(95,191,155,.55)"></i>منفرد</span>
      <span><i style="background:var(--amber)"></i>خارج الوقت</span>
      <span><i style="background:var(--red)"></i>فائتة</span>
      <span><i style="background:var(--violet)"></i>قضاء</span>
      <span><i style="background:var(--gold);border-radius:50%"></i>أول الشهر الهجري</span>
    </div>
    ${monthBars}`;
}

function rangeBounds(range) {
  const today = APP.today;
  if (range === 'month') return { from: D.monthStart(today), to: today, label: D.gregMonthLabel(D.monthKeyOf(today)) };
  if (range === 'prev') {
    const prevMonth = D.addMonths(D.monthKeyOf(today), -1);
    return { from: `${prevMonth}-01`, to: D.monthEnd(`${prevMonth}-01`), label: D.gregMonthLabel(prevMonth) };
  }
  if (range === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today, label: today.slice(0, 4) };
  const keys = Object.keys(APP.data.days).sort();
  if (!keys.length) return { from: today, to: today, label: 'كل الفترة' };
  return { from: keys[0], to: today, label: 'كل الفترة' };
}

function statsView() {
  const bounds = rangeBounds(APP.range);
  const t = ST.rangeTotals(APP.data, bounds.from, bounds.to);
  const congregation = ST.percent(t.jamaa, t.jamaa + t.alone);
  const ontime = ST.percent(t.ontime, t.ontime + t.late);
  const streak = ST.currentStreak(APP.data, APP.today);
  const best = ST.bestStreak(APP.data);
  const year = Number(APP.today.slice(0, 4));

  const segments = [
    ['month', 'الشهر ده'],
    ['prev', 'الشهر اللي فات'],
    ['year', 'السنة'],
    ['all', 'الكل'],
  ].map(([val, label]) => `<button data-act="range" data-val="${val}" aria-pressed="${APP.range === val}">${label}</button>`).join('');

  const bars = D.PRAYERS.map((p) => {
    const b = t.byPrayer[p];
    const recorded = b.prayed + b.missed;
    const share = recorded ? Math.round((b.prayed / recorded) * 100) : 0;
    const jamaaShare = b.prayed ? Math.round((b.jamaa / b.prayed) * 100) : 0;
    return `<div class="bar">
      <div class="bar__top"><b>${D.PRAYER_LABELS[p]}</b><span>${recorded ? `${b.prayed} من ${recorded} · ${jamaaShare}% جماعة` : 'مفيش تسجيل'}</span></div>
      <div class="bar__track"><div class="bar__fill" style="width:${recorded ? share : 0}%"></div></div>
    </div>`;
  }).join('');

  // This month against the same stretch of last month, so a half-finished month
  // is not compared with a whole one.
  const curStart = D.monthStart(APP.today);
  const prevMonthKey = D.addMonths(D.monthKeyOf(APP.today), -1);
  const prevStart = `${prevMonthKey}-01`;
  const dayOfMonth = Number(APP.today.slice(-2));
  const prevMonthEnd = D.monthEnd(prevStart);
  let prevEnd = D.addDays(prevStart, dayOfMonth - 1);
  if (prevEnd > prevMonthEnd) prevEnd = prevMonthEnd;
  const curM = ST.rangeTotals(APP.data, curStart, APP.today);
  const prevM = ST.rangeTotals(APP.data, prevStart, prevEnd);
  const curOn = ST.percent(curM.ontime, curM.ontime + curM.late);
  const prevOn = ST.percent(prevM.ontime, prevM.ontime + prevM.late);
  const delta = curM.prayed - prevM.prayed;

  const compare = `<div class="statcard statcard--wide">
    <div class="statcard__label">الشهر ده مقابل الشهر اللي فات</div>
    <div class="compare">
      <div class="compare__col">
        <span class="compare__cap">الشهر ده</span>
        <b>${curM.prayed}</b>
        <span class="compare__sub">صلاة · ${pct(curOn)} في وقتها</span>
      </div>
      <div class="compare__col">
        <span class="compare__cap">اللي فات</span>
        <b>${prevM.prayed}</b>
        <span class="compare__sub">صلاة · ${pct(prevOn)} في وقتها</span>
      </div>
    </div>
    <div class="statcard__note">${delta === 0 ? 'نفس العدد بالظبط' : delta > 0 ? `أكتر من اللي فات بـ ${delta} صلاة` : `أقل من اللي فات بـ ${Math.abs(delta)} صلاة`} · بنفس عدد أيام الشهر</div>
  </div>`;

  const months = ST.monthOfYear(APP.data, year, APP.today).map((m) => {
    const rec = m.totals.prayed + m.totals.missed;
    const share = rec ? Math.round((m.totals.prayed / rec) * 100) : 0;
    return `<div class="yearrow">
      <span class="yearrow__name">${D.GREG_MONTHS_AR[Number(m.monthKey.slice(-2)) - 1]}</span>
      <span class="yearrow__track"><span class="yearrow__fill" style="width:${share}%"></span></span>
      <span class="yearrow__num">${rec ? `${share}%` : '—'}</span>
    </div>`;
  }).join('');

  // Sunnah are counted, never scored: totals only, no targets or percentages.
  const todayMonth = D.monthKeyOf(APP.today);
  const thisYear = APP.today.slice(0, 4);
  const sunnahDay = S.sunnahDayTotal(APP.data, APP.today);
  const sunnahWeek = ST.sunnahTotals(APP.data, ST.weekStart(APP.today), APP.today).total;
  const sunnahMonth = ST.sunnahTotals(APP.data, D.monthStart(APP.today), APP.today).total;
  const sunnahYear = ST.sunnahTotals(APP.data, `${thisYear}-01-01`, APP.today).total;

  // The browser underneath looks at any earlier month or year.
  const byYear = APP.sunnahMode === 'year';
  const periodFrom = byYear ? `${APP.sunnahYear}-01-01` : `${APP.sunnahMonth}-01`;
  const periodTo = byYear ? `${APP.sunnahYear}-12-31` : D.monthEnd(`${APP.sunnahMonth}-01`);
  const periodTotal = ST.sunnahTotals(APP.data, periodFrom, periodTo).total;
  const breakdown = ST.sunnahBreakdown(APP.data, periodFrom, periodTo)
    .filter((row) => row.count > 0)
    .map((row) => ({ ...row, name: S.sunnahName(APP.data, row.id) }))
    .filter((row) => row.name);
  const periodHasDays = ST.hasDayInRange(APP.data, periodFrom, periodTo);
  const oldest = ST.firstDayKey(APP.data);
  const canGoBack = !!oldest && oldest < periodFrom;
  const canGoForward = byYear ? APP.sunnahYear < thisYear : APP.sunnahMonth < todayMonth;
  const periodTitle = byYear ? `سنة ${APP.sunnahYear}` : D.gregMonthLabel(APP.sunnahMonth);
  const periodSub = byYear ? 'من يناير لـ ديسمبر' : D.hijriSpanLabel(APP.sunnahMonth);
  const emptyLine = periodHasDays
    ? `مفيش سنة مسجلة في ${byYear ? 'السنة' : 'الشهر'} ده.`
    : 'مفيش تسجيل في الفترة دي.';

  const sunnahStats = `<div class="sunnah-panel">
    <div class="section-head section-head--split"><h2>السنن</h2><span class="section-head__hint">عدد المرات، من غير أهداف</span></div>
    <div class="statgrid">
      <div class="statcard">
        <div class="statcard__label">سنن النهارده</div>
        <div class="statcard__value">${sunnahDay}<small>${sunnahDay === 1 ? 'سنة' : 'سنن'}</small></div>
      </div>
      <div class="statcard">
        <div class="statcard__label">الأسبوع ده</div>
        <div class="statcard__value">${sunnahWeek}<small>${sunnahWeek === 1 ? 'سنة' : 'سنن'}</small></div>
        <div class="statcard__note">من السبت</div>
      </div>
      <div class="statcard">
        <div class="statcard__label">الشهر ده</div>
        <div class="statcard__value">${sunnahMonth}<small>${sunnahMonth === 1 ? 'سنة' : 'سنن'}</small></div>
        <div class="statcard__note">${D.gregMonthLabel(todayMonth)}</div>
      </div>
      <div class="statcard">
        <div class="statcard__label">السنة دي</div>
        <div class="statcard__value">${sunnahYear}<small>${sunnahYear === 1 ? 'سنة' : 'سنن'}</small></div>
        <div class="statcard__note">${thisYear}</div>
      </div>
    </div>

    <div class="segments segments--tight">
      <button data-act="sunnah-mode" data-val="month" aria-pressed="${!byYear}">شهر</button>
      <button data-act="sunnah-mode" data-val="year" aria-pressed="${byYear}">سنة</button>
    </div>
    <div class="cal-head cal-head--sunnah">
      <button class="iconbtn" data-act="sunnah-prev" aria-label="${byYear ? 'السنة اللي فاتت' : 'الشهر اللي فات'}"${canGoBack ? '' : ' disabled'}>${ICONS.chevronRight}</button>
      <div class="cal-head__title">
        <h1>${periodTitle}</h1>
        <p>${periodSub}</p>
      </div>
      <button class="iconbtn" data-act="sunnah-next" aria-label="${byYear ? 'السنة اللي جاية' : 'الشهر اللي جاي'}"${canGoForward ? '' : ' disabled'}>${ICONS.chevronLeft}</button>
    </div>

    <div class="section-head section-head--split sunnah-period-head">
      <h2>تفصيل ${byYear ? 'السنة' : 'الشهر'}</h2>
      ${breakdown.length ? `<span class="section-head__hint sunnah-period-total">${periodTotal} ${periodTotal === 1 ? 'سنة' : 'سنن'}</span>` : ''}
    </div>
    ${breakdown.length
      ? `<div class="sunnah-stats">${breakdown.map((row) => `<div class="sunnah-stat">
          <span class="sunnah-stat__name">${esc(row.name)}</span>
          <span class="sunnah-stat__count">${row.count}</span>
        </div>`).join('')}</div>`
      : `<p class="empty">${emptyLine}</p>`}
  </div>`;

  return `<div class="segments">${segments}</div>
  <div class="statgrid">
    <div class="statcard statcard--sage">
      <div class="statcard__label">صلوات مسجلة</div>
      <div class="statcard__value">${t.prayed}<small>صلاة</small></div>
      <div class="statcard__note">${bounds.label}</div>
    </div>
    <div class="statcard statcard--red">
      <div class="statcard__label">فائتة</div>
      <div class="statcard__value">${t.missed}<small>صلاة</small></div>
      <div class="statcard__note">${t.owed} لسه مطلوبة · ${t.madeUp} اتقضت</div>
    </div>
    <div class="statcard">
      <div class="statcard__label">في جماعة</div>
      <div class="statcard__value">${pct(congregation)}</div>
      <div class="statcard__note">${congregation === null ? 'لسه مفيش صلوات مسجلة' : `${t.jamaa} في جماعة · ${t.alone} منفرد`}</div>
    </div>
    <div class="statcard statcard--amber">
      <div class="statcard__label">في وقتها</div>
      <div class="statcard__value">${pct(ontime)}</div>
      <div class="statcard__note">${ontime === null ? 'لسه مفيش صلوات مسجلة' : `${t.ontime} في وقتها · ${t.late} خارجها`}</div>
    </div>
    <div class="statcard statcard--wide">
      <div class="statcard__label">السلسلة</div>
      <div class="statcard__value statcard__value--stack">${streak}<small>يوم كامل ورا بعضه</small></div>
      <div class="statcard__note">أطول سلسلة: ${best} ${best === 1 ? 'يوم' : 'أيام'} · ${t.daysComplete} يوم كامل في الفترة دي</div>
    </div>
    ${compare}
  </div>

  <div class="section-head"><h2>كل صلاة لوحدها</h2></div>
  <div class="bars">${bars}</div>

  <div class="section-head"><h2>${year} شهر بشهر</h2><span class="section-head__hint">نسبة المسجل من الفائت</span></div>
  <div class="yearlist">${months}</div>

  ${sunnahStats}

  <p class="fineprint">كل الأرقام دي محسوبة من السجل اللي على جهازك، وصلواتك ما بتتبعتش لأي مكان.</p>`;
}

function settingsView() {
  const keys = Object.keys(APP.data.days).sort();
  const first = keys[0];
  const last = keys[keys.length - 1];
  const installRow = APP.installEvent
    ? `<button class="actionrow" data-act="install"><div class="actionrow__text"><b>ثبّت التطبيق على الشاشة</b><span>يفتح على طول من غير شريط المتصفح</span></div></button>`
    : `<div class="actionrow"><div class="actionrow__text"><b>التثبيت على الشاشة الرئيسية</b><span>من كروم: القائمة (⋮) ← «إضافة إلى الشاشة الرئيسية»</span></div></div>`;

  const toggle = (val, title, desc) => `<button class="row" data-act="toggle-setting" data-val="${val}" aria-pressed="${APP.data.settings[val]}">
    <div class="row__text"><b>${title}</b><span>${desc}</span></div>
    <span class="switch" aria-checked="${APP.data.settings[val]}"></span>
  </button>`;

  return `<div class="section-head" style="margin-top:16px"><h2>السنن</h2></div>
  ${toggle('sunnah', 'إظهار السنن', 'السنن الرواتب جنب كل صلاة')}
  ${toggle('witr', 'الوتر', 'يظهر مع باقي السنن')}
  ${toggle('duha', 'الضحى', 'يظهر مع باقي السنن')}
  <p class="fineprint">التراويح بتظهر لوحدها في رمضان بس، من غير إعداد.</p>

  <div class="section-head"><h2>النسخة الاحتياطية</h2></div>
  <button class="actionrow" data-act="export">
    <div class="actionrow__text"><b>تصدير السجل</b><span>ملف JSON فيه كل حاجة، احفظه في درايف أو ابعته لنفسك</span></div>
  </button>
  <label class="actionrow" for="import-input">
    <div class="actionrow__text"><b>استيراد سجل</b><span>يرجّع الأيام اللي في الملف، ويسب الباقي زي ما هو</span></div>
    <input id="import-input" type="file" accept="application/json,.json" hidden>
  </label>
  ${installRow}

  <div class="section-head"><h2>البيانات</h2></div>
  <div class="actionrow"><div class="actionrow__text">
    <b>${keys.length} يوم مسجل</b>
    <span>${first ? `من ${D.gregDateLabel(first)} لـ ${D.gregDateLabel(last)}` : 'لسه مفيش أي يوم مسجل'}</span>
  </div></div>

  <div class="section-head"><h2>حذف</h2></div>
  <button class="actionrow actionrow--danger" data-act="clear-all">
    <div class="actionrow__text">
      <b>${APP.confirmClear ? 'متأكد؟ اضغط تاني عشان يتحذف' : 'حذف كل السجل'}</b>
      <span>${APP.confirmClear ? 'مش هينفع نرجّعه بعد كده، اعمل نسخة احتياطية الأول' : 'بيمسح كل حاجة من على الجهاز'}</span>
    </div>
  </button>

  <div class="section-head"><h2>الخصوصية</h2></div>
  <a class="actionrow" href="./privacy.html">
    <div class="actionrow__text"><b>سياسة الخصوصية</b><span>إيه اللي بيتحفظ فين، وإيه اللي بيتعدّ</span></div>
  </a>

  <p class="fineprint">السجل ده بيتحفظ على جهازك انت بس، في مساحة المتصفح. مفيش حساب ومفيش سيرفر للصلوات. بنعدّ الزيارات بشكل مجهول، من غير كوكيز ومن غير أي بيانات شخصية، عشان نعرف كام واحد بيفتح التطبيق — وصلواتك ما بتطلعش من الموبايل. لو مسحت بيانات المتصفح أو شلت التطبيق من غير نسخة احتياطية، السجل بيروح.</p>`;
}

function viewFor() {
  if (APP.screen === 'today') { APP.day = APP.today; return dayView(); }
  if (APP.screen === 'day') return dayView();
  if (APP.screen === 'calendar') return calendarView();
  if (APP.screen === 'stats') return statsView();
  return settingsView();
}

function tabs() {
  const items = [
    ['today', 'النهارده', ICONS.today],
    ['calendar', 'السجل', ICONS.log],
    ['stats', 'الإحصاء', ICONS.stats],
    ['settings', 'الإعدادات', ICONS.settings],
  ];
  const active = APP.screen === 'day' ? 'calendar' : APP.screen;
  return `<nav class="tabs">${items.map(([id, label, svg]) => `
    <button class="tab" data-act="nav" data-screen="${id}" ${active === id ? 'aria-current="page"' : ''}>
      ${svg}<span>${label}</span>
    </button>`).join('')}</nav>`;
}

function render() {
  const scroll = window.scrollY;
  $('#app').innerHTML = topbar() + noticeBlock() + `<main id="view" class="fade-in">${viewFor()}</main>` + tabs();
  window.scrollTo(0, scroll);
  renderSheet();
}

// ---------------------------------------------------------------------------
// Prayer sheet
// ---------------------------------------------------------------------------

function addSunnahSheet() {
  const custom = APP.data.customSunnah || [];
  const list = custom.map((c) => `<div class="custom-row">
      <span class="custom-row__name">${esc(c.name)}</span>
      <button class="custom-row__del${APP.confirmRemove === c.id ? ' is-armed' : ''}"
        data-act="remove-custom" data-id="${c.id}">${APP.confirmRemove === c.id ? 'متأكد؟' : 'شيل'}</button>
    </div>`).join('');

  return `<div class="scrim" data-act="close-sheet"></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-label="ضيف سنة">
    <div class="sheet__grab"></div>
    <div class="sheet__head">
      <h2 class="sheet__title">ضيف سنة</h2>
      <span class="sheet__date">بتتحفظ على جهازك</span>
    </div>
    <p class="sheet__label">اسم السنة</p>
    <div class="addrow">
      <input id="sunnah-name" type="text" maxlength="40" autocomplete="off"
        placeholder="مثال: سنة صلاة التوبة" enterkeyhint="done">
      <button class="btn btn--primary" data-act="add-custom">ضيف</button>
    </div>
    ${APP.sunnahError ? `<p class="sheet__error">${esc(APP.sunnahError)}</p>` : ''}
    ${list ? `<p class="sheet__label">السنن اللي ضفتها</p><div class="custom-list">${list}</div>` : ''}
    <div class="sheet__foot"><button class="btn" data-act="close-sheet">تم</button></div>
  </div>`;
}

function sheetHtml() {
  if (APP.sheet.type === 'add-sunnah') return addSunnahSheet();
  const { key, prayer } = APP.sheet;
  const day = S.getDay(APP.data, key);
  const rec = day && day.p ? day.p[prayer] : null;
  const isToday = key === APP.today;
  const qadaDefault = isToday ? APP.today : key;

  const seg = (label, options, current, act, extraClass = '') => `
    <p class="sheet__label">${label}</p>
    <div class="seg ${extraClass}">${options.map(([val, text]) => `
      <button data-act="${act}" data-val="${val}" aria-pressed="${current === val}">${text}</button>`).join('')}
    </div>`;

  let body = '';
  if (!rec || rec.s !== 'm') {
    body += seg('الحالة', [['p', 'صليت'], ['m', 'فاتتني']], rec ? rec.s : null, 'set-status');
  } else {
    body += seg('الحالة', [['p', 'صليت'], ['m', 'فاتتني']], 'm', 'set-status', 'seg--missed');
  }

  if (rec && rec.s === 'p') {
    body += seg('كنت', [['j', 'في جماعة'], ['a', 'منفرد']], rec.m || null, 'set-mode');
    body += seg('الوقت', [['o', 'في وقتها'], ['l', 'خارج وقتها']], rec.t || null, 'set-timing');
  }

  if (rec && rec.s === 'm') {
    body += `<div class="sheet__qada">
      <p>${rec.q ? `اتقضت في ${D.gregDateLabel(rec.q)}.` : 'الصلاة دي لسه مطلوبة عليك.'}</p>
      <div class="qada-row">
        <input type="date" id="qada-date" value="${rec.q || qadaDefault}" max="${APP.today}">
        <button class="btn btn--primary" data-act="qada-save">سجل القضاء</button>
      </div>
      ${rec.q ? '<button class="btn btn--ghost" data-act="qada-clear" style="width:100%;margin-top:8px">شيل القضاء</button>' : ''}
    </div>`;
  }

  return `<div class="scrim" data-act="close-sheet"></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-label="${D.PRAYER_LABELS[prayer]}">
    <div class="sheet__grab"></div>
    <div class="sheet__head">
      <h2 class="sheet__title">${D.PRAYER_LABELS[prayer]}</h2>
      <span class="sheet__date">${isToday ? 'النهارده' : D.fullDateLabel(key)} · ${D.hijriDayLabel(key)}</span>
    </div>
    ${body}
    <div class="sheet__foot">
      ${rec ? '<button class="btn btn--ghost" data-act="clear-prayer">مسح التسجيل</button>' : ''}
      <button class="btn" data-act="close-sheet">تم</button>
    </div>
  </div>`;
}

function renderSheet() {
  const root = $('#sheet-root');
  root.innerHTML = APP.sheet ? sheetHtml() : '';
  document.body.style.overflow = APP.sheet ? 'hidden' : '';
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function openPrayer(key, prayer) {
  APP.sheet = { type: 'prayer', key, prayer };
  renderSheet();
}

function openAddSunnah() {
  APP.sunnahError = null;
  APP.confirmRemove = null;
  APP.sheet = { type: 'add-sunnah' };
  renderSheet();
  const input = document.getElementById('sunnah-name');
  if (input) setTimeout(() => input.focus(), 60);
}

function addCustomFromInput() {
  const input = document.getElementById('sunnah-name');
  const value = input ? input.value : '';
  const res = S.addCustomSunnah(APP.data, value);
  if (!res.ok) {
    APP.sunnahError = res.error === 'duplicate'
      ? 'السنة دي موجودة في القائمة خلاص.'
      : res.error === 'full'
        ? 'وصلت للحد الأقصى من السنن اللي تقدر تضيفها.'
        : 'اكتب اسم السنة الأول.';
    renderSheet();
    return;
  }
  APP.sunnahError = null;
  haptic();
  commit();
}

function removeCustom(id) {
  if (APP.confirmRemove !== id) {
    APP.confirmRemove = id;
    renderSheet();
    setTimeout(() => {
      if (APP.confirmRemove === id) {
        APP.confirmRemove = null;
        if (APP.sheet && APP.sheet.type === 'add-sunnah') renderSheet();
      }
    }, 5000);
    return;
  }
  S.removeCustomSunnah(APP.data, id);
  APP.confirmRemove = null;
  haptic();
  commit();
}

function closeSheet() {
  APP.sheet = null;
  renderSheet();
}

function afterSet() {
  const { key, prayer } = APP.sheet || {};
  if (!key) return;
  const day = S.getDay(APP.data, key);
  const rec = day && day.p ? day.p[prayer] : null;
  if (!rec) { closeSheet(); return; }
  if (rec.s === 'm') { setTimeout(closeSheet, 220); return; }
  if (rec.s === 'p' && rec.m && rec.t) { setTimeout(closeSheet, 280); }
}

function setStatus(value) {
  const { key, prayer } = APP.sheet;
  const day = S.getDay(APP.data, key);
  const rec = day && day.p ? day.p[prayer] : null;
  if (value === 'm') {
    S.setPrayer(APP.data, key, prayer, { s: 'm' });
  } else {
    const patch = { s: 'p' };
    if (rec && rec.s === 'p') {
      if (rec.m) patch.m = rec.m;
      if (rec.t) patch.t = rec.t;
    }
    S.setPrayer(APP.data, key, prayer, patch);
  }
  haptic();
  commit();
  afterSet();
}

function setMode(value) {
  const { key, prayer } = APP.sheet;
  S.setPrayer(APP.data, key, prayer, { s: 'p', m: value });
  haptic();
  commit();
  afterSet();
}

function setTiming(value) {
  const { key, prayer } = APP.sheet;
  S.setPrayer(APP.data, key, prayer, { s: 'p', t: value });
  haptic();
  commit();
  afterSet();
}

function saveQada() {
  const { key, prayer } = APP.sheet;
  const input = $('#qada-date');
  const value = input ? input.value : '';
  if (!D.isValidKey(value)) {
    APP.notice = 'التاريخ اللي اخترته مش مفهوم. جرب تاني.';
    render();
    return;
  }
  if (value > APP.today) {
    APP.notice = 'مش ينفع تسجل قضاء بتاريخ في المستقبل.';
    render();
    return;
  }
  S.markQada(APP.data, key, prayer, value);
  haptic();
  commit();
  setTimeout(closeSheet, 260);
}

function handleAction(act, el) {
  if (!act) return;
  const key = el.dataset.key;
  switch (act) {
    case 'nav':
      APP.screen = el.dataset.screen;
      if (APP.screen === 'today') APP.day = APP.today;
      if (APP.screen === 'calendar') APP.month = D.monthKeyOf(APP.day || APP.today);
      render();
      window.scrollTo(0, 0);
      break;
    case 'open-day':
      APP.day = key;
      APP.screen = 'day';
      render();
      window.scrollTo(0, 0);
      break;
    case 'back':
      APP.screen = 'calendar';
      render();
      break;
    case 'prev-month':
      APP.month = D.addMonths(APP.month, -1);
      render();
      break;
    case 'next-month':
      APP.month = D.addMonths(APP.month, 1);
      render();
      break;
    case 'open-prayer':
      openPrayer(key, el.dataset.prayer);
      break;
    case 'close-sheet':
      closeSheet();
      break;
    case 'set-status':
      setStatus(el.dataset.val);
      break;
    case 'set-mode':
      setMode(el.dataset.val);
      break;
    case 'set-timing':
      setTiming(el.dataset.val);
      break;
    case 'qada-save':
      saveQada();
      break;
    case 'qada-clear': {
      const { key: k, prayer } = APP.sheet;
      S.markQada(APP.data, k, prayer, null);
      commit();
      break;
    }
    case 'clear-prayer': {
      const { key: k, prayer } = APP.sheet;
      S.setPrayer(APP.data, k, prayer, null);
      commit();
      closeSheet();
      break;
    }
    case 'sunnah-inc':
      S.bumpSunnah(APP.data, key, el.dataset.id, 1);
      haptic();
      commit();
      break;
    case 'sunnah-dec':
      S.bumpSunnah(APP.data, key, el.dataset.id, -1);
      haptic();
      commit();
      break;
    case 'open-add-sunnah':
      openAddSunnah();
      break;
    case 'add-custom':
      addCustomFromInput();
      break;
    case 'remove-custom':
      removeCustom(el.dataset.id);
      break;
    case 'range':
      APP.range = el.dataset.val;
      render();
      break;
    case 'sunnah-mode': {
      const mode = el.dataset.val;
      if (mode === APP.sunnahMode) break;
      if (mode === 'year') {
        APP.sunnahYear = APP.sunnahMonth.slice(0, 4);
      } else {
        APP.sunnahMonth = APP.sunnahYear === APP.today.slice(0, 4)
          ? D.monthKeyOf(APP.today)
          : `${APP.sunnahYear}-12`;
      }
      APP.sunnahMode = mode;
      render();
      break;
    }
    case 'sunnah-prev':
      if (APP.sunnahMode === 'year') APP.sunnahYear = String(Number(APP.sunnahYear) - 1);
      else APP.sunnahMonth = D.addMonths(APP.sunnahMonth, -1);
      render();
      break;
    case 'sunnah-next': {
      if (APP.sunnahMode === 'year') {
        const next = String(Number(APP.sunnahYear) + 1);
        if (next <= APP.today.slice(0, 4)) APP.sunnahYear = next;
      } else {
        const next = D.addMonths(APP.sunnahMonth, 1);
        if (next <= D.monthKeyOf(APP.today)) APP.sunnahMonth = next;
      }
      render();
      break;
    }
    case 'toggle-setting': {
      const val = el.dataset.val;
      APP.data.settings[val] = !APP.data.settings[val];
      commit();
      break;
    }
    case 'export':
      exportJson();
      break;
    case 'clear-all':
      if (!APP.confirmClear) {
        APP.confirmClear = true;
        render();
        setTimeout(() => { APP.confirmClear = false; if (APP.screen === 'settings') render(); }, 6000);
      } else {
        S.clearAll();
        APP.data = S.emptyState();
        APP.confirmClear = false;
        APP.notice = null;
        commit();
      }
      break;
    case 'install':
      if (APP.installEvent) {
        APP.installEvent.prompt();
        APP.installEvent = null;
      }
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

function exportJson() {
  const payload = {
    app: 'salah-log',
    schema: S.SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    days: APP.data.days,
    settings: APP.data.settings,
    customSunnah: APP.data.customSunnah || [],
  };
  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salah-${APP.today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    APP.notice = null;
  } catch (e) {
    APP.notice = 'مش قادر أعمل الملف على المتصفح ده. جرب من كروم.';
    render();
  }
}

function importFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const raw = parsed && parsed.days ? parsed : parsed && parsed.data ? parsed.data : parsed;
      const incoming = S.migrate(raw);
      const keys = Object.keys(incoming.days);
      if (!keys.length) {
        APP.notice = 'الملف ده مفيهوش أي أيام مسجلة.';
        render();
        return;
      }
      let added = 0;
      let replaced = 0;
      for (const k of keys) {
        if (APP.data.days[k]) replaced += 1;
        else added += 1;
        APP.data.days[k] = incoming.days[k];
      }
      if (incoming.settings) {
        APP.data.settings = { ...APP.data.settings, ...incoming.settings };
      }
      APP.notice = `تم الاستيراد: ${added} يوم جديد و${replaced} يوم اتحدّث.`;
      commit();
    } catch (e) {
      APP.notice = 'الملف مش مقروء كـ JSON. اتأكد إنه ملف النسخة الاحتياطية اللي طلع من التطبيق.';
      render();
    }
  };
  reader.onerror = () => {
    APP.notice = 'مش قادر أقرأ الملف ده.';
    render();
  };
  reader.readAsText(file);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function boot() {
  const loaded = S.load();
  APP.data = loaded.state;
  APP.storage = loaded.storage;
  APP.recovered = loaded.recovered;
  APP.today = D.todayKey();
  APP.day = APP.today;
  APP.month = D.monthKeyOf(APP.today);
  APP.sunnahMonth = D.monthKeyOf(APP.today);
  APP.sunnahYear = APP.today.slice(0, 4);
  APP.clock = D.clockCheck(APP.data, APP.today);
  render();

  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-act]');
    if (!el) return;
    event.preventDefault();
    handleAction(el.dataset.act, el);
  });

  document.addEventListener('change', (event) => {
    if (event.target && event.target.id === 'import-input') {
      const file = event.target.files && event.target.files[0];
      if (file) importFile(file);
      event.target.value = '';
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && APP.sheet) closeSheet();
    if (event.key === 'Enter' && event.target && event.target.id === 'sunnah-name') {
      event.preventDefault();
      addCustomFromInput();
    }
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    APP.installEvent = event;
    if (APP.screen === 'settings') render();
  });

  // A new day while the app sits open: refresh the day view, never write silently.
  setInterval(() => {
    const now = D.todayKey();
    if (now !== APP.today) {
      APP.today = now;
      if (APP.screen === 'today' || APP.screen === 'day') APP.day = now;
      APP.clock = D.clockCheck(APP.data, APP.today);
      render();
    }
  }, 60000);

  // Read-only handle for debugging and for the test harness.
  try { window.__salah = APP; } catch (e) { /* ignore */ }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

boot();
