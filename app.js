'use strict';

/* =========================================================
   החתולים של יהודית — מעקב האכלת חתולים
   All data is stored locally on the phone (localStorage).
   ========================================================= */

const APP_VERSION = '1.1.0';
const STORAGE_KEY = 'cat-feeding-tracker-v1';

const MEALS = [
  { id: 'morning', name: 'בוקר',   icon: '☀️', from: 4 },
  { id: 'noon',    name: 'צהריים', icon: '🌤️', from: 11 },
  { id: 'evening', name: 'ערב',    icon: '🌙', from: 16 }
];

const AMOUNTS = [
  { v: 1,    cls: '100', label: 'אכל הכל',  short: 'הכל',  icon: '😻' },
  { v: 0.5,  cls: '50',  label: 'אכל חצי',  short: 'חצי',  icon: '🐱' },
  { v: 0.25, cls: '25',  label: 'אכל מעט',  short: 'מעט',  icon: '😿' },
  { v: 0,    cls: '0',   label: 'לא אכל',   short: 'לא אכל', icon: '🙀' }
];

const EMOJIS = ['🐱', '🐈', '🐈‍⬛', '😺', '😸', '😼', '🦁', '🐯', '🐾', '❤️'];
const COLORS = ['#f28c38', '#e85d75', '#9b6bd6', '#4a90d9', '#2e9d5b', '#8d6e63', '#555555', '#d4a017'];

const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

/* ---------------- storage ---------------- */

function defaultState() {
  return { cats: [], log: {}, createdAt: Date.now() };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    if (!Array.isArray(s.cats) || typeof s.log !== 'object' || s.log === null) return defaultState();
    return s;
  } catch (e) {
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    toast('שגיאה בשמירה — נסי לגבות את הנתונים בהגדרות');
  }
}

// The cats Yehudit feeds today. She can rename / delete / add more in Settings.
const DEFAULT_CATS = [
  { name: 'אפורי',     emoji: '🐈',   color: '#555555' },
  { name: 'סוס פוני',  emoji: '🦁',   color: '#8d6e63' },
  { name: 'מיצי',      emoji: '😺',   color: '#f28c38' },
  { name: 'ג׳ינג׳י',   emoji: '🐯',   color: '#d4a017' },
  { name: 'שחורי',     emoji: '🐈‍⬛', color: '#9b6bd6' }
];

let state = loadState();

// First launch (or a phone that opened the app before the default list existed):
// fill in the default cats once. After that, Yehudit's own list is never touched.
if (!state.seeded && state.cats.length === 0) {
  state.cats = DEFAULT_CATS.map((c, i) => ({ id: 'c' + Date.now().toString(36) + i, ...c }));
  state.seeded = true;
  saveState();
}

// Ask the browser not to clear our data when space is low.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

/* ---------------- dates ---------------- */

function dateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addDays(k, n) {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
function todayKey() { return dateKey(new Date()); }
function nowTime() {
  const d = new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function dayTitle(k) {
  const t = todayKey();
  if (k === t) return 'היום';
  if (k === addDays(t, -1)) return 'אתמול';
  if (k === addDays(t, -2)) return 'שלשום';
  return 'יום ' + DAY_NAMES[parseKey(k).getDay()];
}
function shortDate(k) {
  const d = parseKey(k);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}
function currentMealId() {
  const h = new Date().getHours();
  let cur = MEALS[0].id;
  for (const m of MEALS) if (h >= m.from) cur = m.id;
  return cur;
}
function mealsDueCount() {
  const h = new Date().getHours();
  return MEALS.filter((m) => h >= m.from).length;
}

/* ---------------- data helpers ---------------- */

function getEntry(k, catId, mealId) {
  return state.log[k] && state.log[k][catId] && state.log[k][catId][mealId];
}
function setEntry(k, catId, mealId, entry) {
  if (!state.log[k]) state.log[k] = {};
  if (!state.log[k][catId]) state.log[k][catId] = {};
  if (entry) state.log[k][catId][mealId] = entry;
  else {
    delete state.log[k][catId][mealId];
    if (!Object.keys(state.log[k][catId]).length) delete state.log[k][catId];
    if (!Object.keys(state.log[k]).length) delete state.log[k];
  }
}
function amountInfo(v) { return AMOUNTS.find((a) => a.v === v) || AMOUNTS[0]; }
function findCat(id) { return state.cats.find((c) => c.id === id); }

/**
 * How well did the cat eat on a given day?
 * Today: judged only on meals already due / recorded.
 * Past days: judged against all 3 meals (unrecorded = not eaten).
 */
function dayStatus(k, catId) {
  let total = 0, recorded = 0;
  for (const m of MEALS) {
    const e = getEntry(k, catId, m.id);
    if (e) { total += e.amount; recorded++; }
  }
  const isToday = k === todayKey();
  const expected = isToday ? Math.max(recorded, mealsDueCount()) : MEALS.length;
  const pct = Math.round((total / MEALS.length) * 100);

  if (isToday && recorded === 0) {
    return { cls: 'none', text: expected ? 'עוד לא נרשם' : 'עוד מוקדם', total, recorded, pct, ratio: null };
  }
  if (!isToday && recorded === 0) {
    return { cls: 'none', text: 'לא נרשם', total, recorded, pct, ratio: null };
  }
  const ratio = total / expected;
  let cls, text;
  if (ratio >= 0.8) { cls = 'good'; text = 'אוכל טוב 👍'; }
  else if (ratio >= 0.5) { cls = 'warn'; text = 'אכל פחות'; }
  else { cls = 'bad'; text = 'אכל מעט מאוד'; }
  if (isToday && recorded === MEALS.length && ratio >= 0.8) text = 'אכל מספיק היום ✅';
  return { cls, text, total, recorded, pct, ratio };
}

function statusColor(cls) {
  return { good: 'var(--good)', warn: '#e8b100', bad: 'var(--bad)', none: 'var(--none)' }[cls];
}

/* ---------------- UI state ---------------- */

const ui = {
  view: 'today',
  day: todayKey(),
  historyCat: null
};

const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet');
const $backdrop = document.getElementById('sheet-backdrop');
const $toast = document.getElementById('toast');

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function vibrate() { try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} }

/* ---------------- header ---------------- */

function renderHeader() {
  const h = new Date().getHours();
  let g = 'לילה טוב';
  if (h >= 5 && h < 12) g = 'בוקר טוב';
  else if (h >= 12 && h < 17) g = 'צהריים טובים';
  else if (h >= 17 && h < 22) g = 'ערב טוב';
  document.getElementById('greeting').textContent = `${g}, יהודית 🐾`;
  const d = new Date();
  document.getElementById('subtitle').textContent =
    `יום ${DAY_NAMES[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/* ---------------- views ---------------- */

function render() {
  renderHeader();
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === ui.view));
  if (ui.view === 'today') renderToday();
  else if (ui.view === 'history') renderHistory();
  else renderSettings();
}

function renderEmpty() {
  return `
    <div class="empty">
      <div class="big">🐈</div>
      <h2>עוד אין חתולים</h2>
      <p>כדי להתחיל, הוסיפי את החתולים שאת מאכילה.<br>אפשר להוסיף כמה שרוצים.</p>
      <button class="btn" data-action="add-cat">➕ הוספת חתול</button>
    </div>`;
}

function renderToday() {
  if (!state.cats.length) { $app.innerHTML = renderEmpty(); return; }

  const k = ui.day;
  const isToday = k === todayKey();
  const curMeal = isToday ? currentMealId() : null;
  let html = '';

  html += `
    <div class="daynav">
      <button data-action="day-prev" aria-label="יום קודם">→</button>
      <div class="day-label">${dayTitle(k)}<small>${shortDate(k)}</small></div>
      <button data-action="day-next" aria-label="יום הבא" ${isToday ? 'disabled' : ''}>←</button>
    </div>`;
  if (!isToday) html += `<button class="back-today" data-action="day-today">חזרה להיום</button>`;

  // Alert: cats that ate very little yesterday
  if (isToday) {
    const y = addDays(k, -1);
    const worried = state.cats.filter((c) => {
      const s = dayStatus(y, c.id);
      return s.recorded >= 2 && s.cls === 'bad';
    });
    if (worried.length) {
      html += `<div class="alert">⚠️ שימי לב: ${worried.map((c) => esc(c.name)).join(', ')} אכל${worried.length > 1 ? 'ו' : ''} מעט מאוד אתמול.</div>`;
    }
  }

  // "Fed everyone" quick buttons
  if (state.cats.length > 1) {
    html += `<div class="feedall"><div class="feedall-title">סימון מהיר — כולם אכלו הכל:</div><div class="feedall-btns">`;
    for (const m of MEALS) {
      const done = state.cats.every((c) => getEntry(k, c.id, m.id));
      const cls = done ? 'done' : (m.id === curMeal ? 'now' : '');
      html += `<button data-action="feed-all" data-meal="${m.id}" class="${cls}">
                 <span class="ico">${done ? '✅' : m.icon}</span>${m.name}</button>`;
    }
    html += `</div></div>`;
  }

  for (const c of state.cats) {
    const st = dayStatus(k, c.id);
    html += `<section class="cat" style="--cat-color:${esc(c.color)}">
      <div class="cat-head">
        <div class="cat-avatar">${esc(c.emoji)}</div>
        <button class="cat-name" data-action="open-history" data-cat="${c.id}">${esc(c.name)}</button>
        <span class="status ${st.cls}">${st.text}</span>
      </div>
      <div class="meals">`;
    for (const m of MEALS) {
      const e = getEntry(k, c.id, m.id);
      let cls = 'meal', val = 'לחצי לרישום';
      if (e) {
        const a = amountInfo(e.amount);
        cls += ' a' + a.cls;
        val = `${a.icon} ${a.short}${e.time ? ' · ' + e.time : ''}`;
      } else if (m.id === curMeal) {
        cls += ' now';
        val = 'עכשיו';
      }
      html += `<button class="${cls}" data-action="meal" data-cat="${c.id}" data-meal="${m.id}">
          <span class="m-ico">${m.icon}</span>
          <span class="m-name">${m.name}</span>
          <span class="m-val">${val}</span>
        </button>`;
    }
    html += `</div>
      <div class="progress" title="${st.pct}%"><div style="width:${Math.min(100, st.pct)}%;background:${statusColor(st.cls)}"></div></div>`;
    const notes = MEALS.map((m) => getEntry(k, c.id, m.id)).filter((e) => e && e.note).map((e) => esc(e.note));
    if (notes.length) html += `<div class="cat-note">📝 ${notes.join(' · ')}</div>`;
    html += `</section>`;
  }

  $app.innerHTML = html;
}

function dotHtml(e, m) {
  if (!e) return `<span class="dot" title="${m.name}: לא נרשם"></span>`;
  const a = amountInfo(e.amount);
  const sym = { '100': '✓', '50': '½', '25': '¼', '0': '✗' }[a.cls];
  return `<span class="dot a${a.cls}" title="${m.name}: ${a.label}">${sym}</span>`;
}

function renderHistory() {
  if (!state.cats.length) { $app.innerHTML = renderEmpty(); return; }
  if (!ui.historyCat || !findCat(ui.historyCat)) ui.historyCat = state.cats[0].id;
  const cat = findCat(ui.historyCat);
  const t = todayKey();

  let html = '';
  if (state.cats.length > 1) {
    html += `<div class="card"><div class="pick" role="tablist">`;
    for (const c of state.cats) {
      html += `<button data-action="hist-cat" data-cat="${c.id}" class="${c.id === cat.id ? 'sel' : ''}"
                 style="width:auto;padding:0 14px;font-size:18px;font-weight:700;gap:6px;display:inline-flex;align-items:center">
                 <span style="font-size:24px">${esc(c.emoji)}</span>${esc(c.name)}</button>`;
    }
    html += `</div></div>`;
  }

  // Weekly summary
  let weekTotal = 0;
  for (let i = 1; i <= 7; i++) weekTotal += dayStatus(addDays(t, -i), cat.id).total;
  const weekPct = Math.round((weekTotal / (7 * MEALS.length)) * 100);

  html += `<div class="card">
    <h3><span style="font-size:30px">${esc(cat.emoji)}</span>${esc(cat.name)} — 14 ימים אחרונים</h3>
    <div class="hint" style="margin-bottom:10px">בשבוע האחרון (בלי היום) אכל/ה בערך <b>${weekPct}%</b> מהארוחות.</div>
    <div class="legend">
      <span><span class="dot a100"></span>הכל</span>
      <span><span class="dot a50"></span>חצי</span>
      <span><span class="dot a25"></span>מעט</span>
      <span><span class="dot a0"></span>לא אכל</span>
      <span><span class="dot"></span>לא נרשם</span>
    </div>
    <div class="hist-row hist-head">
      <span></span>
      <div class="dots">${MEALS.map((m) => `<span class="dot-head" title="${m.name}">${m.icon}</span>`).join('')}</div>
      <span></span>
    </div>`;

  for (let i = 0; i < 14; i++) {
    const k = addDays(t, -i);
    const st = dayStatus(k, cat.id);
    const entries = MEALS.map((m) => getEntry(k, cat.id, m.id));
    const notes = entries.filter((e) => e && e.note).map((e) => esc(e.note));
    html += `<div class="hist-row" data-action="goto-day" data-day="${k}" role="button" tabindex="0">
      <div class="hist-day">${dayTitle(k)}<small>${shortDate(k)}</small></div>
      <div class="dots">${MEALS.map((m, j) => dotHtml(entries[j], m)).join('')}</div>
      <span class="status ${st.cls}">${st.cls === 'none' || i === 0 ? st.text : st.pct + '%'}</span>
      ${notes.length ? `<div class="hist-note">📝 ${notes.join(' · ')}</div>` : ''}
    </div>`;
  }
  html += `</div><p class="hint" style="text-align:center">לחיצה על יום פותחת אותו לעריכה</p>`;
  $app.innerHTML = html;
}

function renderSettings() {
  let html = `<div class="card"><h3>🐈 החתולים שלי</h3>`;
  if (!state.cats.length) html += `<p class="hint">עוד אין חתולים.</p>`;
  state.cats.forEach((c, i) => {
    html += `<div class="list-item">
      <div class="cat-avatar" style="--cat-color:${esc(c.color)};width:46px;height:46px;font-size:26px">${esc(c.emoji)}</div>
      <div class="name">${esc(c.name)}</div>
      ${i > 0 ? `<button class="small" data-action="move-up" data-cat="${c.id}" aria-label="הזזה למעלה">⬆️</button>` : ''}
      <button class="small" data-action="edit-cat" data-cat="${c.id}">עריכה</button>
    </div>`;
  });
  html += `<button class="btn" data-action="add-cat">➕ הוספת חתול</button></div>`;

  html += `<div class="card"><h3>📲 התקנה בטלפון</h3>
    <p class="hint" id="install-hint">${installHintText()}</p>
    <button class="btn secondary" data-action="install" id="install-btn" ${deferredInstall ? '' : 'hidden'}>התקנת האפליקציה</button>
  </div>`;

  html += `<div class="card"><h3>💾 גיבוי</h3>
    <p class="hint">כל הנתונים שמורים רק בטלפון הזה. מומלץ לשמור גיבוי מדי פעם (למשל לשלוח לעצמך בוואטסאפ).</p>
    <button class="btn secondary" data-action="export">📤 שמירת גיבוי</button>
    <button class="btn secondary" data-action="import">📥 שחזור מגיבוי</button>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
  </div>`;

  html += `<div class="version">גרסה ${APP_VERSION} · עובד גם בלי אינטרנט</div>`;
  $app.innerHTML = html;
}

/* ---------------- sheets (dialogs) ---------------- */

function openSheet(html) {
  $sheet.innerHTML = html;
  $sheet.hidden = false;
  $backdrop.hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeSheet() {
  $sheet.hidden = true;
  $backdrop.hidden = true;
  $sheet.innerHTML = '';
  document.body.style.overflow = '';
}

function openMealSheet(catId, mealId) {
  const cat = findCat(catId);
  const meal = MEALS.find((m) => m.id === mealId);
  const k = ui.day;
  const e = getEntry(k, catId, mealId);
  let html = `<h2>${esc(cat.emoji)} ${esc(cat.name)} — ${meal.icon} ${meal.name}</h2>
    <div class="sheet-sub">${dayTitle(k)} · כמה ${esc(cat.name)} אכל/ה?</div>
    <div class="choices">`;
  for (const a of AMOUNTS) {
    const sel = e && e.amount === a.v ? ' selected' : '';
    html += `<button class="choice v${a.cls}${sel}" data-action="pick-amount" data-v="${a.v}">
      <span class="c-ico">${a.icon}</span>${a.label}</button>`;
  }
  html += `</div>
    <div class="field"><label for="meal-time">שעה</label>
      <input type="time" id="meal-time" value="${e && e.time ? esc(e.time) : (k === todayKey() ? nowTime() : '')}"></div>
    <div class="field"><label for="meal-note">הערה (לא חובה) <span class="hint" style="font-weight:400">— כתבי ואז לחצי על הכמות למעלה</span></label>
      <textarea id="meal-note" placeholder="למשל: הקיא, אכל רק יבש, לא הגיע...">${e && e.note ? esc(e.note) : ''}</textarea></div>`;
  if (e) html += `<button class="btn danger" data-action="clear-meal">🗑️ מחיקת הרישום</button>`;
  html += `<button class="btn secondary" data-action="close-sheet">סגירה</button>`;
  openSheet(html);
  $sheet.dataset.cat = catId;
  $sheet.dataset.meal = mealId;
}

function saveMealFromSheet(amount) {
  const catId = $sheet.dataset.cat, mealId = $sheet.dataset.meal, k = ui.day;
  const prev = getEntry(k, catId, mealId);
  const time = document.getElementById('meal-time').value;
  const note = document.getElementById('meal-note').value.trim();
  setEntry(k, catId, mealId, { amount, time, note, at: Date.now() });
  saveState();
  closeSheet();
  vibrate();
  render();
  const cat = findCat(catId), meal = MEALS.find((m) => m.id === mealId);
  toast(`נרשם: ${cat.name} — ${meal.name} (${amountInfo(amount).short})`, () => {
    setEntry(k, catId, mealId, prev ? { ...prev } : null);
    saveState();
    render();
  });
}

function openCatSheet(catId) {
  const cat = catId ? findCat(catId) : null;
  const emoji = cat ? cat.emoji : EMOJIS[0];
  const color = cat ? cat.color : COLORS[state.cats.length % COLORS.length];
  let html = `<h2>${cat ? 'עריכת חתול' : 'חתול חדש'}</h2>
    <div class="field"><label for="cat-name">שם</label>
      <input type="text" id="cat-name" maxlength="30" value="${cat ? esc(cat.name) : ''}" placeholder="למשל: מיצי" autocomplete="off"></div>
    <div class="field"><label>סמל</label><div class="pick" id="pick-emoji">
      ${EMOJIS.map((x) => `<button type="button" data-action="pick-emoji" data-v="${x}" class="${x === emoji ? 'sel' : ''}">${x}</button>`).join('')}
    </div></div>
    <div class="field"><label>צבע</label><div class="pick colors" id="pick-color">
      ${COLORS.map((x) => `<button type="button" data-action="pick-color" data-v="${x}" class="${x === color ? 'sel' : ''}" style="background:${x}" aria-label="צבע"></button>`).join('')}
    </div></div>
    <button class="btn" data-action="save-cat">שמירה</button>`;
  if (cat) html += `<button class="btn danger" data-action="delete-cat">🗑️ מחיקת החתול</button>`;
  html += `<button class="btn secondary" data-action="close-sheet">ביטול</button>`;
  openSheet(html);
  $sheet.dataset.cat = catId || '';
  $sheet.dataset.emoji = emoji;
  $sheet.dataset.color = color;
  if (!cat) setTimeout(() => document.getElementById('cat-name').focus(), 250);
}

function saveCatFromSheet() {
  const name = document.getElementById('cat-name').value.trim();
  if (!name) { document.getElementById('cat-name').focus(); toast('צריך לכתוב שם 🙂'); return; }
  const id = $sheet.dataset.cat;
  if (id) {
    Object.assign(findCat(id), { name, emoji: $sheet.dataset.emoji, color: $sheet.dataset.color });
  } else {
    state.cats.push({
      id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name, emoji: $sheet.dataset.emoji, color: $sheet.dataset.color
    });
  }
  saveState();
  closeSheet();
  render();
  toast(id ? 'נשמר' : `${name} נוסף/ה 🐾`);
}

function confirmSheet(title, text, okLabel, onOk) {
  openSheet(`<h2>${title}</h2><div class="sheet-sub">${text}</div>
    <button class="btn" style="background:var(--bad)" data-action="confirm-ok">${okLabel}</button>
    <button class="btn secondary" data-action="close-sheet">ביטול</button>`);
  confirmHandler = onOk;
}
let confirmHandler = null;

/* ---------------- feed all ---------------- */

function feedAll(mealId) {
  const k = ui.day;
  const changed = [];
  const time = k === todayKey() ? nowTime() : '';
  for (const c of state.cats) {
    if (!getEntry(k, c.id, mealId)) {
      setEntry(k, c.id, mealId, { amount: 1, time, note: '', at: Date.now() });
      changed.push(c.id);
    }
  }
  const meal = MEALS.find((m) => m.id === mealId);
  if (!changed.length) { toast(`כל החתולים כבר רשומים ל${meal.name}`); return; }
  saveState();
  vibrate();
  render();
  toast(`נרשם: כולם אכלו ${meal.name}`, () => {
    changed.forEach((id) => setEntry(k, id, mealId, null));
    saveState();
    render();
  });
}

/* ---------------- toast ---------------- */

let toastTimer = null;
function toast(msg, undo) {
  clearTimeout(toastTimer);
  $toast.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-action="undo">ביטול</button>' : ''}`;
  $toast.hidden = false;
  $toast.onclick = (ev) => {
    if (ev.target.closest('[data-action="undo"]') && undo) { undo(); $toast.hidden = true; }
  };
  toastTimer = setTimeout(() => { $toast.hidden = true; }, undo ? 6000 : 2500);
}

/* ---------------- backup ---------------- */

function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'cat-feeding-tracker', version: 1, exportedAt: new Date().toISOString(), ...state }, null, 1)],
    { type: 'application/json' });
  const file = new File([blob], `גיבוי-חתולים-${todayKey()}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: 'גיבוי חתולים' }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const d = JSON.parse(reader.result);
      if (!Array.isArray(d.cats) || typeof d.log !== 'object') throw new Error('bad');
      confirmSheet('שחזור מגיבוי', `בגיבוי יש ${d.cats.length} חתולים. הנתונים הנוכחיים יוחלפו. להמשיך?`, 'כן, לשחזר', () => {
        state = { cats: d.cats, log: d.log, createdAt: d.createdAt || Date.now(), seeded: true };
        saveState();
        render();
        toast('הגיבוי שוחזר ✅');
      });
    } catch (e) {
      toast('הקובץ הזה לא נראה כמו גיבוי של האפליקציה');
    }
  };
  reader.readAsText(file);
}

/* ---------------- install ---------------- */

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  const b = document.getElementById('install-btn');
  if (b) b.hidden = false;
});
function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}
function installHintText() {
  if (isStandalone()) return 'האפליקציה מותקנת ✅';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (ios) return 'באייפון: לחצי על כפתור השיתוף (ריבוע עם חץ למעלה) בספארי, ואז "הוספה למסך הבית".';
  return 'באנדרואיד: לחצי על הכפתור למטה, או בתפריט של כרום (שלוש נקודות) ← "התקנת אפליקציה" / "הוספה למסך הבית".';
}

/* ---------------- events ---------------- */

document.querySelector('.tabbar').addEventListener('click', (ev) => {
  const t = ev.target.closest('.tab');
  if (!t) return;
  ui.view = t.dataset.view;
  if (ui.view === 'today') ui.day = todayKey();
  render();
  window.scrollTo(0, 0);
});

$backdrop.addEventListener('click', closeSheet);
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$sheet.hidden) closeSheet(); });

document.addEventListener('change', (ev) => {
  if (ev.target.id === 'import-file' && ev.target.files[0]) {
    importData(ev.target.files[0]);
    ev.target.value = '';
  }
});

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el || el.closest('#toast')) return;
  const a = el.dataset.action;
  switch (a) {
    case 'add-cat': openCatSheet(null); break;
    case 'edit-cat': openCatSheet(el.dataset.cat); break;
    case 'save-cat': saveCatFromSheet(); break;
    case 'pick-emoji':
    case 'pick-color': {
      el.parentElement.querySelectorAll('button').forEach((b) => b.classList.remove('sel'));
      el.classList.add('sel');
      $sheet.dataset[a === 'pick-emoji' ? 'emoji' : 'color'] = el.dataset.v;
      break;
    }
    case 'delete-cat': {
      const cat = findCat($sheet.dataset.cat);
      confirmSheet('מחיקת חתול', `למחוק את ${esc(cat.name)} וכל ההיסטוריה שלו/ה? אי אפשר לבטל.`, 'כן, למחוק', () => {
        state.cats = state.cats.filter((c) => c.id !== cat.id);
        for (const k of Object.keys(state.log)) {
          delete state.log[k][cat.id];
          if (!Object.keys(state.log[k]).length) delete state.log[k];
        }
        saveState();
        render();
        toast('נמחק');
      });
      break;
    }
    case 'move-up': {
      const i = state.cats.findIndex((c) => c.id === el.dataset.cat);
      if (i > 0) { [state.cats[i - 1], state.cats[i]] = [state.cats[i], state.cats[i - 1]]; saveState(); render(); }
      break;
    }
    case 'confirm-ok': { const h = confirmHandler; confirmHandler = null; closeSheet(); if (h) h(); break; }
    case 'close-sheet': closeSheet(); break;
    case 'meal': openMealSheet(el.dataset.cat, el.dataset.meal); break;
    case 'pick-amount': saveMealFromSheet(Number(el.dataset.v)); break;
    case 'clear-meal': {
      const catId = $sheet.dataset.cat, mealId = $sheet.dataset.meal, k = ui.day;
      const prev = getEntry(k, catId, mealId);
      setEntry(k, catId, mealId, null);
      saveState(); closeSheet(); render();
      toast('הרישום נמחק', () => { setEntry(k, catId, mealId, prev); saveState(); render(); });
      break;
    }
    case 'feed-all': feedAll(el.dataset.meal); break;
    case 'day-prev': ui.day = addDays(ui.day, -1); render(); break;
    case 'day-next': if (ui.day < todayKey()) { ui.day = addDays(ui.day, 1); render(); } break;
    case 'day-today': ui.day = todayKey(); render(); break;
    case 'open-history': ui.historyCat = el.dataset.cat; ui.view = 'history'; render(); window.scrollTo(0, 0); break;
    case 'hist-cat': ui.historyCat = el.dataset.cat; render(); break;
    case 'goto-day': ui.day = el.dataset.day; ui.view = 'today'; render(); window.scrollTo(0, 0); break;
    case 'export': exportData(); break;
    case 'import': document.getElementById('import-file').click(); break;
    case 'install':
      if (deferredInstall) {
        deferredInstall.prompt();
        deferredInstall.userChoice.finally(() => { deferredInstall = null; render(); });
      }
      break;
  }
});

// Keep "today" and the current-meal highlight fresh when the app is reopened or left open.
let lastToday = todayKey();
function refreshIfDayChanged() {
  const t = todayKey();
  if (t !== lastToday) {
    if (ui.day === lastToday) ui.day = t;
    lastToday = t;
  }
  if ($sheet.hidden) render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfDayChanged(); });
setInterval(refreshIfDayChanged, 60 * 1000);

/* ---------------- start ---------------- */

render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
