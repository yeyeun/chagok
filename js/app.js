import { Store, PALETTE } from './store.js';
import * as L from './logic.js';

const store = new Store();
const $app = document.getElementById('app');
const DEFAULT_COLOR = '#8C8F99';

const ui = {
  tab: 'today',
  catView: null, // null = 트리, '__all' = 전체, '__none' = 미분류, 그 외 카테고리 id
  planFilter: 'active',
  expanded: loadExpanded(),
  calMonth: L.todayStr().slice(0, 7),
  calSel: L.todayStr(),
  calHabit: 'all',
  statPeriod: 'week',
  lastDay: L.todayStr(),
};
let installPrompt = null;

// ---------- 공통 유틸 ----------
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const svg = (inner, size = 22, sw = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

const P = {
  today: '<circle cx="12" cy="12" r="9.5"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  tree: '<path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/>',
  cal: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/>',
  folderPlus: '<path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  listPlus: '<path d="M11 12H3"/><path d="M16 6H3"/><path d="M16 18H3"/><path d="M18 9v6"/><path d="M21 12h-6"/>',
};
const CHECK_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

function toast(msg) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2000);
}

function loadExpanded() {
  try {
    const v = JSON.parse(localStorage.getItem('chagok.ui.expanded'));
    return v ? new Set(v) : null;
  } catch {
    return null;
  }
}
function saveExpanded() {
  localStorage.setItem('chagok.ui.expanded', JSON.stringify([...ui.expanded]));
}

// ---------- 데이터 조회 ----------
const D = () => store.data;
const weekStart = () => Number(D().settings?.week_start ?? 1);

function sortCats(list) {
  return [...list].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.created_at).localeCompare(String(b.created_at)));
}
function catById(id) {
  return D().categories.find((c) => c.id === id);
}
function childrenOf(id) {
  return sortCats(D().categories.filter((c) => (c.parent_id || null) === (id || null)));
}
function catPath(id) {
  const out = [];
  let c = catById(id);
  let guard = 0;
  while (c && guard++ < 50) {
    out.unshift(c);
    c = c.parent_id ? catById(c.parent_id) : null;
  }
  return out;
}
function catColor(id) {
  const path = catPath(id);
  for (let i = path.length - 1; i >= 0; i--) if (path[i].color) return path[i].color;
  return DEFAULT_COLOR;
}
function pathText(id) {
  if (!id) return '미분류';
  return catPath(id).map((c) => c.name).join(' › ') || '미분류';
}
function subtreeIds(id) {
  const ids = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of D().categories) {
      if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) {
        ids.add(c.id);
        grew = true;
      }
    }
  }
  return ids;
}
function flatCats() {
  const out = [];
  const walk = (pid, depth) => {
    for (const c of childrenOf(pid)) {
      out.push({ c, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
const habits = () => D().plans.filter((p) => p.type === 'long' && !p.archived);
function checksMap() {
  const m = new Map();
  for (const k of D().checks) {
    if (!m.has(k.plan_id)) m.set(k.plan_id, new Set());
    m.get(k.plan_id).add(k.date);
  }
  return m;
}
function sortByCategory(plans) {
  const order = new Map(flatCats().map((x, i) => [x.c.id, i]));
  return [...plans].sort(
    (a, b) =>
      (order.get(a.category_id) ?? 1e6) - (order.get(b.category_id) ?? 1e6) ||
      String(a.created_at).localeCompare(String(b.created_at)),
  );
}

// ---------- 렌더 ----------
function render() {
  if (store.mode === 'remote' && !store.user) return renderLogin();
  const today = L.todayStr();
  ui.lastDay = today;
  let head = '';
  let body = '';
  if (ui.tab === 'today') [head, body] = viewToday(today);
  else if (ui.tab === 'plans') [head, body] = viewPlans(today);
  else if (ui.tab === 'calendar') [head, body] = viewCalendar(today);
  else [head, body] = viewStats(today);

  const tabs = [
    ['today', '오늘', P.today],
    ['plans', '전체 계획', P.tree],
    ['calendar', '캘린더', P.cal],
    ['stats', '통계', P.chart],
  ];
  const showFab = ui.tab !== 'stats';
  $app.innerHTML = `
    <header class="top">${head}</header>
    <main>${store.mode === 'demo' && ui.tab === 'today' ? '<div class="demo-banner">데모 모드예요. 데이터가 이 기기 브라우저에만 저장돼요. config.js에 Supabase 정보를 넣으면 로그인·동기화가 켜져요.</div>' : ''}${body}</main>
    ${showFab ? `<button class="fab" data-act="new-plan" aria-label="계획 추가">${svg(P.plus, 26, 2.4)}</button>` : ''}
    <nav class="tabbar">${tabs
      .map(([k, label, icon]) => `<button class="${ui.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}">${svg(icon, 23, ui.tab === k ? 2.3 : 1.8)}<span>${label}</span></button>`)
      .join('')}</nav>`;
}

function syncBadge() {
  if (store.mode !== 'remote') return '';
  const s = store.syncState;
  const pending = store.outbox().length;
  if (s.error) return `<button class="sync-badge err" data-act="settings"><span class="dot"></span>동기화 오류</button>`;
  if (s.offline) return `<span class="sync-badge off"><span class="dot"></span>오프라인${pending ? ` · ${pending}건 대기` : ''}</span>`;
  if (pending) return `<span class="sync-badge"><span class="dot"></span>저장 중</span>`;
  if (s.syncing) return `<span class="sync-badge"><span class="dot"></span>동기화 중</span>`;
  return '';
}

// ----- 오늘 -----
function viewToday(today) {
  const ws = weekStart();
  const checks = checksMap();
  const hs = sortByCategory(habits());

  const items = [];
  for (const p of hs) {
    if (!L.isHabitActive(p, today)) continue;
    const weekly = p.repeat_kind === 'weekly_n';
    if (!weekly && !L.isScheduled(p, today)) continue;
    const checked = L.isChecked(p.id, today, checks);
    const info = { p, checked };
    if (weekly) {
      const n = Number(p.repeat_n) || 1;
      const count = L.weekCount(p.id, today, checks, ws);
      info.weekly = { n, count, met: count >= n };
    }
    info.streak = L.streaks(p, checks, ws, today);
    items.push(info);
  }
  const pending = items.filter((i) => !i.checked && !(i.weekly && i.weekly.met));
  const done = items.filter((i) => !pending.includes(i));
  const rate = L.dayRate(hs, today, checks, ws, today);

  let best = null;
  for (const p of hs) {
    const s = L.streaks(p, checks, ws, today);
    if (s.current > 0 && (!best || s.current > best.s.current)) best = { p, s };
  }

  const shorts = D()
    .plans.filter((p) => p.type === 'short' && !p.done && p.due_date && L.diffDays(today, p.due_date) <= 7)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const pct = rate.due ? Math.round((rate.done / rate.due) * 100) : 0;
  const R = 34;
  const C = 2 * Math.PI * R;
  const ring = `
    <div class="ring">
      <svg width="84" height="84"><circle cx="42" cy="42" r="${R}" stroke="#efefec" stroke-width="9" fill="none"/>
      <circle cx="42" cy="42" r="${R}" stroke="${pct === 100 ? 'var(--ok)' : 'var(--accent)'}" stroke-width="9" fill="none" stroke-linecap="round"
        stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (rate.due ? rate.done / rate.due : 0))}"/></svg>
      <div class="pct"><div><b>${rate.due ? `${pct}%` : '–'}</b><small>${rate.done}/${rate.due}</small></div></div>
    </div>`;
  const headline = !rate.due
    ? '오늘 할 습관이 없어요'
    : rate.done === rate.due
      ? '오늘 습관을 모두 끝냈어요 🎉'
      : `습관 ${rate.due - rate.done}개 남았어요`;
  const streakLine = best
    ? `🔥 ${esc(best.p.title)} ${best.s.current}${best.s.unit} 연속`
    : '체크를 시작하면 연속 기록이 쌓여요';

  const habitRow = (i) => {
    const sub = i.weekly
      ? `<span class="tag ${i.weekly.met ? 'ok' : 'accent'}">이번 주 ${i.weekly.count}/${i.weekly.n}</span>`
      : i.streak.current
        ? `🔥 ${i.streak.current}`
        : '';
    const dim = !i.checked && i.weekly?.met;
    return `<div class="row ${i.checked ? 'done' : ''} ${dim ? 'dim' : ''}">
      <button class="check ${i.checked ? 'on' : ''}" data-act="check" data-id="${i.p.id}" data-date="${today}" aria-label="체크">${CHECK_SVG}</button>
      <div class="body tap" data-act="edit-plan" data-id="${i.p.id}">
        <div class="title">${esc(i.p.title)}</div>
        <div class="path"><span class="cdot" style="display:inline-block;background:${catColor(i.p.category_id)};width:7px;height:7px;margin-right:5px;vertical-align:1px"></span>${esc(pathText(i.p.category_id))}${dim ? ' · 이번 주 목표 달성' : ''}</div>
      </div>
      <div class="side">${sub}</div>
    </div>`;
  };

  const head = `<h1>오늘</h1>${syncBadge()}<button class="icon-btn" data-act="settings" aria-label="설정">${svg(P.gear, 21, 1.8)}</button>`;
  const body = `
    <div class="card summary">
      ${ring}
      <div class="info">
        <div class="date">${L.formatKoDate(today)}</div>
        <div class="headline">${headline}</div>
        <div class="streak">${streakLine}</div>
      </div>
    </div>

    ${
      shorts.length
        ? `<div class="section"><div class="section-head"><h2>다가오는 단기 계획</h2><span class="meta">7일 이내</span></div>
      <div class="list">${shorts.map((p) => shortRow(p, today)).join('')}</div></div>`
        : ''
    }

    <div class="section">
      <div class="section-head"><h2>오늘의 습관</h2><span class="meta">${items.length ? `${done.length}/${items.length}` : ''}</span></div>
      ${
        items.length
          ? `<div class="list">${[...pending, ...done].map(habitRow).join('')}</div>`
          : `<div class="list"><div class="empty"><b>오늘 할 습관이 없어요</b>오른쪽 아래 ＋ 버튼으로 장기 계획을 추가해 보세요.</div></div>`
      }
    </div>`;
  return [head, body];
}

function shortRow(p, today, showPath = true) {
  let side = '';
  if (p.done) side = '<span class="tag ok">완료</span>';
  else if (p.due_date) {
    const d = L.dDayLabel(p.due_date, today);
    side = `<span class="tag ${d.tone}">${d.text}</span>`;
  } else side = '<span class="tag">기한 없음</span>';
  return `<div class="row ${p.done ? 'done' : ''}">
    <button class="check square ${p.done ? 'on' : ''}" data-act="short-done" data-id="${p.id}" aria-label="완료">${CHECK_SVG}</button>
    <div class="body tap" data-act="edit-plan" data-id="${p.id}">
      <div class="title">${esc(p.title)}</div>
      <div class="path">${showPath ? esc(pathText(p.category_id)) : ''}${p.due_date ? `${showPath ? ' · ' : ''}${esc(L.formatKoDate(p.due_date, false))}까지` : ''}</div>
    </div>
    <div class="side">${side}</div>
  </div>`;
}

function longRow(p, today, checks) {
  const s = L.streaks(p, checks, weekStart(), today);
  return `<div class="row tap ${p.archived ? 'dim' : ''}" data-act="edit-plan" data-id="${p.id}">
    <div class="body">
      <div class="title">${esc(p.title)}</div>
      <div class="path">${esc(pathText(p.category_id))}${s.current ? ` · 🔥 ${s.current}${s.unit} 연속` : ''}</div>
    </div>
    <div class="side">${p.archived ? '<span class="tag">보관됨</span>' : `<span class="tag accent">${esc(L.repeatLabel(p))}</span>`}</div>
  </div>`;
}

// ----- 전체 계획 -----
function activeCount(ids) {
  return D().plans.filter((p) => ids.has(p.category_id) && ((p.type === 'short' && !p.done) || (p.type === 'long' && !p.archived))).length;
}

function viewPlans(today) {
  if (ui.catView) return viewCategory(today);
  if (!ui.expanded) {
    ui.expanded = new Set(D().categories.filter((c) => !c.parent_id).map((c) => c.id));
    saveExpanded();
  }
  const rows = [];
  const walk = (pid, depth) => {
    for (const c of childrenOf(pid)) {
      const kids = childrenOf(c.id);
      const open = ui.expanded.has(c.id);
      rows.push(`<div class="node" style="padding-left:${6 + depth * 18}px">
        <button class="chev ${kids.length ? '' : 'none'} ${open ? 'open' : ''}" data-act="toggle-cat" data-id="${c.id}" aria-label="펼치기">${svg(P.chevR, 16, 2.4)}</button>
        <button class="name" data-act="open-cat" data-id="${c.id}"><i class="cdot" style="background:${catColor(c.id)}"></i><span>${esc(c.name)}</span></button>
        <span class="count">${activeCount(subtreeIds(c.id)) || ''}</span>
        <button class="icon-btn" data-act="cat-menu" data-id="${c.id}" aria-label="카테고리 메뉴">${svg(P.more, 18, 2.4)}</button>
      </div>`);
      if (open) walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  const uncategorized = D().plans.filter((p) => !p.category_id || !catById(p.category_id));
  const allActive = D().plans.filter((p) => (p.type === 'short' && !p.done) || (p.type === 'long' && !p.archived)).length;

  const head = `<h1>전체 계획</h1>${syncBadge()}`;
  const body = `
    <div class="list tree" style="margin-bottom:10px">
      <div class="node" style="padding-left:6px">
        <span class="chev none"></span>
        <button class="name" data-act="open-cat" data-id="__all"><span>모든 계획</span></button>
        <span class="count">${allActive || ''}</span>
        <span style="width:36px"></span>
      </div>
      ${
        uncategorized.length
          ? `<div class="node" style="padding-left:6px"><span class="chev none"></span>
        <button class="name" data-act="open-cat" data-id="__none"><i class="cdot" style="background:${DEFAULT_COLOR}"></i><span>미분류</span></button>
        <span class="count">${uncategorized.length}</span><span style="width:36px"></span></div>`
          : ''
      }
    </div>
    <div class="list tree">
      ${rows.join('') || '<div class="empty"><b>카테고리가 없어요</b>아래에서 첫 카테고리를 만들어 보세요.</div>'}
      <button class="add-link" data-act="new-cat" style="border-top:1px solid var(--line)">${svg(P.plus, 18, 2.4)} 대분류 추가</button>
    </div>`;
  return [head, body];
}

function viewCategory(today) {
  const id = ui.catView;
  const checks = checksMap();
  let title;
  let plans;
  let crumbs = `<button data-act="cat-back-root">전체 계획</button>`;
  let subs = [];
  if (id === '__all') {
    title = '모든 계획';
    plans = D().plans;
  } else if (id === '__none') {
    title = '미분류';
    plans = D().plans.filter((p) => !p.category_id || !catById(p.category_id));
  } else {
    const cat = catById(id);
    if (!cat) {
      ui.catView = null;
      return viewPlans(today);
    }
    title = cat.name;
    const ids = subtreeIds(id);
    plans = D().plans.filter((p) => ids.has(p.category_id));
    const path = catPath(id);
    crumbs += path
      .map((c, i) => `<span>›</span>${i === path.length - 1 ? `<b>${esc(c.name)}</b>` : `<button data-act="open-cat" data-id="${c.id}">${esc(c.name)}</button>`}`)
      .join('');
    subs = childrenOf(id);
  }

  const f = ui.planFilter;
  const filtered = plans.filter((p) => {
    if (f === 'active') return (p.type === 'short' && !p.done) || (p.type === 'long' && !p.archived);
    if (f === 'short') return p.type === 'short' && !p.done;
    if (f === 'long') return p.type === 'long' && !p.archived;
    return (p.type === 'short' && p.done) || (p.type === 'long' && p.archived);
  });
  const shorts = sortByCategory(filtered.filter((p) => p.type === 'short')).sort((a, b) => {
    if (!a.due_date && !b.due_date) return 0;
    if (!a.due_date) return 1;
    if (!b.due_date) return -1;
    return a.due_date.localeCompare(b.due_date);
  });
  const longs = sortByCategory(filtered.filter((p) => p.type === 'long'));

  const chips = [
    ['active', '전체'],
    ['short', '단기'],
    ['long', '장기'],
    ['done', '완료'],
  ]
    .map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="plan-filter" data-f="${k}">${l}</button>`)
    .join('');

  const isReal = id !== '__all' && id !== '__none';
  const head = `<button class="back" data-act="cat-up" aria-label="뒤로">${svg(P.chevL, 24, 2.2)}</button><h1>${esc(title)}</h1>${
    isReal ? `<button class="icon-btn" data-act="cat-menu" data-id="${id}" aria-label="카테고리 메뉴">${svg(P.more, 20, 2.4)}</button>` : ''
  }`;
  const body = `
    <div class="crumbs">${crumbs}</div>
    ${
      subs.length
        ? `<div class="subcats">${subs
            .map((c) => `<button class="subcat" data-act="open-cat" data-id="${c.id}"><i class="cdot" style="background:${catColor(c.id)}"></i>${esc(c.name)} <span style="color:var(--muted);font-weight:500">${activeCount(subtreeIds(c.id)) || ''}</span></button>`)
            .join('')}</div>`
        : ''
    }
    <div class="chips">${chips}</div>
    ${
      !shorts.length && !longs.length
        ? `<div class="list"><div class="empty"><b>계획이 없어요</b>${f === 'done' ? '완료했거나 보관한 계획이 여기에 모여요.' : '＋ 버튼으로 이 카테고리에 계획을 추가해 보세요.'}</div></div>`
        : ''
    }
    ${
      longs.length
        ? `<div class="section" style="margin-top:6px"><div class="section-head"><h2>${f === 'done' ? '보관한 습관' : '장기 계획 · 습관'}</h2><span class="meta">${longs.length}</span></div>
      <div class="list">${longs.map((p) => longRow(p, today, checks)).join('')}</div></div>`
        : ''
    }
    ${
      shorts.length
        ? `<div class="section"><div class="section-head"><h2>${f === 'done' ? '완료한 단기 계획' : '단기 계획'}</h2><span class="meta">${shorts.length}</span></div>
      <div class="list">${shorts.map((p) => shortRow(p, today)).join('')}</div></div>`
        : ''
    }`;
  return [head, body];
}

// ----- 캘린더 -----
function viewCalendar(today) {
  const ws = weekStart();
  const checks = checksMap();
  const hs = habits();
  const [y, m] = ui.calMonth.split('-').map(Number);
  const first = `${ui.calMonth}-01`;
  const days = new Date(y, m, 0).getDate();
  const offset = (L.dow(first) - ws + 7) % 7;
  const single = ui.calHabit !== 'all' ? D().plans.find((p) => p.id === ui.calHabit) : null;
  if (ui.calHabit !== 'all' && !single) ui.calHabit = 'all';

  const shortsByDate = new Map();
  for (const p of D().plans) {
    if (p.type !== 'short' || !p.due_date) continue;
    if (!shortsByDate.has(p.due_date)) shortsByDate.set(p.due_date, []);
    shortsByDate.get(p.due_date).push(p);
  }

  const wdOrder = Array.from({ length: 7 }, (_, i) => (ws + i) % 7);
  let cells = wdOrder.map((d) => `<div class="wd ${d === 0 ? 'sun' : d === 6 ? 'sat' : ''}">${L.WEEKDAY_KO[d]}</div>`).join('');
  for (let i = 0; i < offset; i++) cells += '<div class="day out"></div>';
  for (let d = 1; d <= days; d++) {
    const ds = `${ui.calMonth}-${String(d).padStart(2, '0')}`;
    const future = ds > today;
    let cls = 'day';
    let inner = `${d}`;
    if (single) {
      const on = L.isChecked(single.id, ds, checks);
      const miss = !on && !future && ds !== today && single.repeat_kind !== 'weekly_n' && L.isScheduled(single, ds);
      inner = `<span class="hab ${on ? 'on' : miss ? 'miss' : ''}">${d}</span>`;
    } else if (!future) {
      const r = L.dayRate(hs, ds, checks, ws, today);
      if (r.rate !== null && r.rate > 0) cls += r.rate >= 1 ? ' lv4' : r.rate >= 0.67 ? ' lv3' : r.rate >= 0.34 ? ' lv2' : ' lv1';
    }
    if (future) cls += ' future';
    if (ds === today) cls += ' today';
    if (ds === ui.calSel && ds !== today) cls += ' sel';
    const sh = shortsByDate.get(ds) || [];
    const marks = sh.length
      ? `<span class="marks">${sh
          .slice(0, 3)
          .map((p) => `<i class="mk" style="${p.done ? 'background:#c8c8c4' : ''}"></i>`)
          .join('')}</span>`
      : '<span class="marks"></span>';
    cells += `<button class="${cls}" data-act="cal-day" data-date="${ds}"><span style="height:6px"></span>${single ? inner : `<span>${inner}</span>`}${marks}</button>`;
  }

  // 선택한 날짜 상세
  const sel = ui.calSel;
  const selFuture = sel > today;
  const dayHabits = sortByCategory(
    (single ? [single] : hs).filter((p) => L.isHabitActive(p, sel) && (p.repeat_kind === 'weekly_n' || L.isScheduled(p, sel))),
  );
  const r = L.dayRate(hs, sel, checks, ws, today);
  const dayShorts = shortsByDate.get(sel) || [];
  const detailRows = dayHabits
    .map((p) => {
      const on = L.isChecked(p.id, sel, checks);
      const weekly = p.repeat_kind === 'weekly_n';
      return `<div class="row ${on ? 'done' : ''}">
        <button class="check ${on ? 'on' : ''}" data-act="check" data-id="${p.id}" data-date="${sel}" ${selFuture ? 'disabled' : ''} aria-label="체크">${CHECK_SVG}</button>
        <div class="body tap" data-act="edit-plan" data-id="${p.id}"><div class="title">${esc(p.title)}</div><div class="path">${esc(pathText(p.category_id))}</div></div>
        <div class="side">${weekly ? `<span class="tag accent">주 ${Number(p.repeat_n) || 1}회 · ${L.weekCount(p.id, sel, checks, ws)}</span>` : ''}</div>
      </div>`;
    })
    .join('');

  const habitOptions = sortByCategory(D().plans.filter((p) => p.type === 'long'))
    .map((p) => `<option value="${p.id}" ${ui.calHabit === p.id ? 'selected' : ''}>${esc(p.title)}${p.archived ? ' (보관됨)' : ''}</option>`)
    .join('');

  const head = `<h1>캘린더</h1>${syncBadge()}`;
  const body = `
    <div class="card">
      <div class="cal-head">
        <span class="month">${y}년 ${m}월</span>
        <div class="nav">
          <button class="icon-btn" data-act="cal-prev" aria-label="이전 달">${svg(P.chevL, 20, 2.2)}</button>
          ${ui.calMonth !== today.slice(0, 7) ? `<button class="chip" data-act="cal-today" style="padding:6px 11px">오늘</button>` : ''}
          <button class="icon-btn" data-act="cal-next" aria-label="다음 달">${svg(P.chevR, 20, 2.2)}</button>
        </div>
      </div>
      <select class="select" data-act="cal-habit" style="margin-bottom:12px">
        <option value="all" ${ui.calHabit === 'all' ? 'selected' : ''}>전체 습관 달성률</option>
        ${habitOptions}
      </select>
      <div class="cal">${cells}</div>
      <div class="legend">${
        single
          ? `<span class="hab on" style="width:12px;height:12px;border-radius:50%;background:var(--accent);display:inline-block"></span>실천 <span class="sp"></span><span style="width:12px;height:12px;border-radius:50%;box-shadow:inset 0 0 0 1.5px #d3d3cf;display:inline-block"></span>놓침`
          : `적음 <i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i> 100%`
      }<span class="sp"></span><i style="width:6px;height:6px;border-radius:50%;background:var(--warn)"></i> 단기 기한</div>
    </div>

    <div class="section">
      <div class="section-head"><h2>${L.formatKoDate(sel)}</h2><span class="meta">${selFuture ? '예정' : r.due ? `달성 ${r.done}/${r.due}` : ''}</span></div>
      ${
        dayShorts.length
          ? `<div class="list" style="margin-bottom:10px">${dayShorts.map((p) => shortRow(p, today)).join('')}</div>`
          : ''
      }
      <div class="list">${detailRows || `<div class="empty">${single ? '이 날은 예정된 실천이 없어요' : '이 날 할 습관이 없어요'}</div>`}</div>
      ${selFuture && detailRows ? '<div class="hint" style="margin:8px 4px">미래 날짜는 아직 체크할 수 없어요.</div>' : ''}
    </div>`;
  return [head, body];
}

// ----- 통계 -----
function periodRange(today) {
  const ws = weekStart();
  if (ui.statPeriod === 'week') {
    const from = L.weekStartOf(today, ws);
    return { from, to: L.addDays(from, 6), label: '이번 주' };
  }
  if (ui.statPeriod === 'month') {
    const from = `${today.slice(0, 7)}-01`;
    return { from, to: `${today.slice(0, 7)}-${String(L.lastDayOfMonth(today)).padStart(2, '0')}`, label: '이번 달' };
  }
  return { from: L.addDays(today, -89), to: today, label: '최근 3개월' };
}

function viewStats(today) {
  const ws = weekStart();
  const checks = checksMap();
  const hs = sortByCategory(habits());
  const { from, to } = periodRange(today);

  const per = new Map(hs.map((p) => [p.id, L.periodStats(p, from, to, checks, ws, today)]));
  const str = new Map(hs.map((p) => [p.id, L.streaks(p, checks, ws, today)]));
  let due = 0;
  let done = 0;
  for (const s of per.values()) {
    due += s.due;
    done += s.done;
  }
  const shortDone = D().plans.filter((p) => {
    if (p.type !== 'short' || !p.done || !p.done_at) return false;
    const d = L.ymd(new Date(p.done_at));
    return d >= from && d <= to;
  }).length;
  let bestStreak = null;
  for (const p of hs) {
    const s = str.get(p.id);
    if (s.current && (!bestStreak || s.current > bestStreak.current)) bestStreak = s;
  }

  const pctText = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–');

  // 대분류별
  const tops = childrenOf(null);
  const catRows = tops
    .map((c) => {
      const ids = subtreeIds(c.id);
      let cd = 0;
      let cn = 0;
      let any = false;
      for (const p of hs) {
        if (!ids.has(p.category_id)) continue;
        any = true;
        const s = per.get(p.id);
        cd += s.due;
        cn += s.done;
      }
      if (!any) return '';
      const w = cd ? Math.round((cn / cd) * 100) : 0;
      return `<div class="barrow"><div class="lab"><b><i class="cdot" style="background:${catColor(c.id)}"></i>${esc(c.name)}</b><span>${cd ? `${w}%` : '기록 없음'}</span></div>
        <div class="bar"><i style="width:${w}%;background:${catColor(c.id)}"></i></div></div>`;
    })
    .join('');

  const cards = hs
    .map((p) => {
      const s = per.get(p.id);
      const k = str.get(p.id);
      const w = s.due ? Math.round((s.done / s.due) * 100) : 0;
      return `<div class="habit-card tap" data-act="edit-plan" data-id="${p.id}">
        <div class="hc-top">
          <div style="min-width:0"><div class="hc-title">${esc(p.title)}</div><div class="hc-sub">${esc(pathText(p.category_id))} · ${esc(L.repeatLabel(p))}</div></div>
          <div class="fire">${
            k.best
              ? `🔥 <b>${k.current}</b>${k.unit}<br><span style="font-size:11px;color:var(--muted)">최고 ${k.best}${k.unit}</span>`
              : '<span style="font-size:12px;color:var(--muted)">연속 기록 없음</span>'
          }</div>
        </div>
        <div class="hc-bar"><div class="bar"><i style="width:${w}%;background:${catColor(p.category_id)}"></i></div><span>${s.due ? `${w}% · ${s.done}/${s.due}${s.unit}` : '기록 없음'}</span></div>
      </div>`;
    })
    .join('');

  const chips = [
    ['week', '이번 주'],
    ['month', '이번 달'],
    ['3m', '최근 3개월'],
  ]
    .map(([k, l]) => `<button class="chip ${ui.statPeriod === k ? 'on' : ''}" data-act="stat-period" data-p="${k}">${l}</button>`)
    .join('');

  const head = `<h1>통계</h1>${syncBadge()}`;
  const body = `
    <div class="chips">${chips}</div>
    <div class="tiles">
      <div class="tile"><div class="k">습관 달성률</div><div class="v">${pctText(done, due)}</div></div>
      <div class="tile"><div class="k">완료한 단기</div><div class="v">${shortDone}<small>개</small></div></div>
      <div class="tile"><div class="k">최장 연속</div><div class="v">${bestStreak ? `${bestStreak.current}<small>${bestStreak.unit}</small>` : '–'}</div></div>
    </div>
    ${
      catRows
        ? `<div class="section"><div class="section-head"><h2>대분류별 달성률</h2></div><div class="list">${catRows}</div></div>`
        : ''
    }
    <div class="section">
      <div class="section-head"><h2>습관별 기록</h2><span class="meta">${hs.length ? `${hs.length}개` : ''}</span></div>
      <div class="list">${cards || '<div class="empty"><b>아직 습관이 없어요</b>장기 계획을 추가하면 여기에 기록이 쌓여요.</div>'}</div>
    </div>
    <div class="hint" style="margin:10px 4px">오늘 아직 체크하지 않은 습관은 달성률 계산에서 빠져요. 주 N회 습관은 주 단위로 계산해요.</div>`;
  return [head, body];
}

// ----- 로그인 -----
function renderLogin() {
  $app.innerHTML = `
    <div class="login">
      <img class="logo" src="icons/icon-192.png" alt="" />
      <h1>차곡</h1>
      <p>카테고리별 계획과 매일의 습관을 차곡차곡.<br>구글 계정으로 로그인하면 휴대폰과 PC에서 같은 데이터를 볼 수 있어요.</p>
      <button class="btn google" data-act="login">
        <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        구글로 계속하기
      </button>
    </div>`;
}

// ---------- 시트(모달) ----------
function openSheet(html, onClick, onInput) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog"><div class="grab"></div>${html}</div>`;
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) return closeSheet();
    const el = e.target.closest('[data-s]');
    if (el && el.dataset.s === 'close') return closeSheet();
    if (el && onClick) onClick(el, e, wrap);
  });
  if (onInput) {
    wrap.addEventListener('input', (e) => onInput(e.target, wrap));
    wrap.addEventListener('change', (e) => onInput(e.target, wrap));
  }
  document.body.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  return wrap;
}
function closeSheet() {
  document.querySelectorAll('.sheet-wrap').forEach((w) => w.remove());
  document.body.style.overflow = '';
}
const closeBtn = `<button class="icon-btn" data-s="close" aria-label="닫기">${svg(P.x, 20, 2.2)}</button>`;

// ----- 계획 편집 -----
function openPlanEditor(planOrId, defaults = {}) {
  const existing = typeof planOrId === 'string' ? D().plans.find((p) => p.id === planOrId) : null;
  const today = L.todayStr();
  const f = existing
    ? { ...existing, repeat_weekdays: [...(existing.repeat_weekdays || [])] }
    : {
        title: '',
        type: 'long',
        category_id: null,
        due_date: '',
        repeat_kind: 'daily',
        repeat_weekdays: [L.dow(today)],
        repeat_n: null,
        start_date: today,
        memo: '',
        done: false,
        archived: false,
        ...defaults,
      };
  if (!f.repeat_kind) f.repeat_kind = 'daily';
  if (!f.repeat_weekdays?.length) f.repeat_weekdays = [L.dow(today)];
  if (!f.start_date) f.start_date = today;

  const defaultN = (kind) => (kind === 'weekly_n' ? 3 : kind === 'monthly_day' ? Number(today.slice(8)) : kind === 'every_n' ? 2 : null);
  if (f.repeat_n == null) f.repeat_n = defaultN(f.repeat_kind);

  const catOptions = () =>
    `<option value="">미분류</option>` +
    flatCats()
      .map(({ c, depth }) => `<option value="${c.id}" ${f.category_id === c.id ? 'selected' : ''}>${'\u3000'.repeat(depth)}${depth ? '└ ' : ''}${esc(c.name)}</option>`)
      .join('');

  const ws = weekStart();
  const wdOrder = Array.from({ length: 7 }, (_, i) => (ws + i) % 7);

  const draw = (wrap) => {
    const kinds = [
      ['daily', '매일'],
      ['weekdays', '특정 요일'],
      ['weekly_n', '주 N회'],
      ['monthly_day', '매월'],
      ['every_n', 'N일마다'],
    ];
    let repeatDetail = '';
    if (f.repeat_kind === 'weekdays') {
      repeatDetail = `<div class="wdays" style="margin-top:10px">${wdOrder
        .map((d) => `<button type="button" class="${f.repeat_weekdays.includes(d) ? 'on' : ''}" data-s="wd" data-d="${d}">${L.WEEKDAY_KO[d]}</button>`)
        .join('')}</div>`;
    } else if (f.repeat_kind === 'weekly_n') {
      repeatDetail = `<div class="inline" style="margin-top:10px">일주일에 <input class="input" type="number" inputmode="numeric" min="1" max="7" data-f="repeat_n" value="${f.repeat_n ?? ''}"> 번</div><div class="hint">요일 상관없이 한 주에 이만큼 하면 달성이에요.</div>`;
    } else if (f.repeat_kind === 'monthly_day') {
      repeatDetail = `<div class="inline" style="margin-top:10px">매월 <input class="input" type="number" inputmode="numeric" min="1" max="31" data-f="repeat_n" value="${f.repeat_n ?? ''}"> 일</div><div class="hint">그 달에 없는 날짜(예: 31일)는 말일로 맞춰요.</div>`;
    } else if (f.repeat_kind === 'every_n') {
      repeatDetail = `<div class="inline" style="margin-top:10px"><input class="input" type="number" inputmode="numeric" min="1" max="365" data-f="repeat_n" value="${f.repeat_n ?? ''}"> 일마다</div><div class="hint">시작일부터 계산해요.</div>`;
    }

    const typeFields =
      f.type === 'short'
        ? `<div class="field"><label>기한 (선택)</label><input class="input" type="date" data-f="due_date" value="${f.due_date || ''}"></div>`
        : `<div class="field"><label>반복</label><div class="seg wrap">${kinds
            .map(([k, l]) => `<button type="button" class="${f.repeat_kind === k ? 'on' : ''}" data-s="kind" data-k="${k}">${l}</button>`)
            .join('')}</div>${repeatDetail}</div>
          <div class="field"><label>시작일</label><input class="input" type="date" data-f="start_date" value="${f.start_date || ''}"></div>`;

    const actions = existing
      ? `<div class="btn-row">
          ${
            existing.type === 'long'
              ? `<button class="btn ghost" data-s="archive">${existing.archived ? '다시 시작' : '보관하기'}</button>`
              : `<button class="btn ghost" data-s="toggle-done">${existing.done ? '미완료로' : '완료 처리'}</button>`
          }
          <button class="btn danger" data-s="delete">삭제</button>
        </div>`
      : '';

    wrap.querySelector('.sheet').innerHTML = `<div class="grab"></div>
      <h3>${existing ? '계획 편집' : '새 계획'} ${closeBtn}</h3>
      <div class="field"><label>이름</label><input class="input" data-f="title" placeholder="예: 샤워 후 바디로션 바르기" value="${esc(f.title)}" maxlength="80"></div>
      <div class="field"><label>카테고리</label><select class="select" data-f="category_id">${catOptions()}</select></div>
      <div class="field"><label>유형</label><div class="seg">
        <button type="button" class="${f.type === 'short' ? 'on' : ''}" data-s="type" data-t="short">단기 · 한 번</button>
        <button type="button" class="${f.type === 'long' ? 'on' : ''}" data-s="type" data-t="long">장기 · 꾸준히</button>
      </div></div>
      ${typeFields}
      <div class="field"><label>메모</label><textarea class="textarea" data-f="memo" placeholder="선택">${esc(f.memo || '')}</textarea></div>
      <button class="btn" data-s="save">저장</button>
      ${actions}`;
  };

  const wrap = openSheet(
    '',
    (el, _e, w) => {
      const s = el.dataset.s;
      if (s === 'type') {
        f.type = el.dataset.t;
        draw(w);
      } else if (s === 'kind') {
        f.repeat_kind = el.dataset.k;
        f.repeat_n = defaultN(f.repeat_kind);
        draw(w);
      } else if (s === 'wd') {
        const d = Number(el.dataset.d);
        f.repeat_weekdays = f.repeat_weekdays.includes(d) ? f.repeat_weekdays.filter((x) => x !== d) : [...f.repeat_weekdays, d];
        draw(w);
      } else if (s === 'save') {
        savePlanFromForm(f, existing);
      } else if (s === 'delete') {
        if (confirm(`'${existing.title}' 계획을 삭제할까요?${existing.type === 'long' ? '\n체크 기록도 함께 지워져요.' : ''}`)) {
          store.deletePlan(existing.id);
          closeSheet();
          toast('삭제했어요');
        }
      } else if (s === 'archive') {
        store.savePlan({ ...existing, archived: !existing.archived });
        closeSheet();
        toast(existing.archived ? '다시 시작했어요' : '보관했어요. 통계·오늘 목록에서 빠져요');
      } else if (s === 'toggle-done') {
        store.toggleShortDone(existing.id);
        closeSheet();
      }
    },
    (el) => {
      const k = el.dataset.f;
      if (!k) return;
      if (k === 'repeat_n') f.repeat_n = el.value === '' ? null : Number(el.value);
      else if (k === 'category_id') f.category_id = el.value || null;
      else f[k] = el.value;
    },
  );
  draw(wrap);
  if (!existing) setTimeout(() => wrap.querySelector('[data-f="title"]')?.focus(), 250);
}

function savePlanFromForm(f, existing) {
  const title = String(f.title || '').trim();
  if (!title) return toast('이름을 입력해 주세요');
  const row = {
    id: existing?.id,
    title,
    type: f.type,
    category_id: f.category_id || null,
    memo: f.memo || null,
    done: existing?.done ?? false,
    done_at: existing?.done_at ?? null,
    archived: existing?.archived ?? false,
    sort: existing?.sort ?? 0,
  };
  if (f.type === 'short') {
    Object.assign(row, { due_date: f.due_date || null, repeat_kind: null, repeat_weekdays: null, repeat_n: null, start_date: null });
  } else {
    const n = Number(f.repeat_n);
    if (f.repeat_kind === 'weekdays' && !f.repeat_weekdays.length) return toast('요일을 하나 이상 골라주세요');
    if (f.repeat_kind === 'weekly_n' && !(n >= 1 && n <= 7)) return toast('주 1~7회 사이로 입력해 주세요');
    if (f.repeat_kind === 'monthly_day' && !(n >= 1 && n <= 31)) return toast('1~31일 사이로 입력해 주세요');
    if (f.repeat_kind === 'every_n' && !(n >= 1 && n <= 365)) return toast('1~365일 사이로 입력해 주세요');
    Object.assign(row, {
      due_date: null,
      done: false,
      done_at: null,
      repeat_kind: f.repeat_kind,
      repeat_weekdays: f.repeat_kind === 'weekdays' ? [...f.repeat_weekdays].sort() : null,
      repeat_n: ['weekly_n', 'monthly_day', 'every_n'].includes(f.repeat_kind) ? Math.round(n) : null,
      start_date: f.start_date || L.todayStr(),
    });
  }
  store.savePlan(row);
  closeSheet();
  toast(existing ? '저장했어요' : '추가했어요');
}

// ----- 카테고리 -----
function openCategoryEditor(cat, parentId = null) {
  const isTop = cat ? !cat.parent_id : !parentId;
  const f = { name: cat?.name || '', color: cat ? cat.color : isTop ? PALETTE[childrenOf(null).length % PALETTE.length] : null };
  const parentName = parentId ? catById(parentId)?.name : null;
  const draw = (wrap) => {
    wrap.querySelector('.sheet').innerHTML = `<div class="grab"></div>
      <h3>${cat ? '카테고리 수정' : parentName ? `'${esc(parentName)}' 하위 추가` : '대분류 추가'} ${closeBtn}</h3>
      <div class="field"><label>이름</label><input class="input" data-f="name" value="${esc(f.name)}" placeholder="예: 피부 관리" maxlength="40"></div>
      <div class="field"><label>색상</label><div class="colors">
        ${isTop ? '' : `<button class="none ${!f.color ? 'on' : ''}" data-s="color" data-c="">상위</button>`}
        ${PALETTE.map((c) => `<button class="${f.color === c ? 'on' : ''}" style="background:${c}" data-s="color" data-c="${c}" aria-label="${c}"></button>`).join('')}
      </div>${isTop ? '' : '<div class="hint">\'상위\'를 고르면 상위 카테고리 색을 따라가요.</div>'}</div>
      <button class="btn" data-s="save">저장</button>`;
  };
  const wrap = openSheet(
    '',
    (el, _e, w) => {
      if (el.dataset.s === 'color') {
        f.color = el.dataset.c || null;
        draw(w);
      } else if (el.dataset.s === 'save') {
        const name = f.name.trim();
        if (!name) return toast('이름을 입력해 주세요');
        const saved = store.saveCategory(cat ? { ...cat, name, color: f.color } : { name, color: f.color, parent_id: parentId });
        if (parentId && ui.expanded) {
          ui.expanded.add(parentId);
          saveExpanded();
        }
        closeSheet();
        toast(cat ? '저장했어요' : `'${saved.name}' 추가했어요`);
      }
    },
    (el) => {
      if (el.dataset.f === 'name') f.name = el.value;
    },
  );
  draw(wrap);
  setTimeout(() => wrap.querySelector('[data-f="name"]')?.focus(), 250);
}

function openCategoryMenu(id) {
  const cat = catById(id);
  if (!cat) return;
  openSheet(
    `<h3><span style="display:flex;align-items:center;gap:8px"><i class="cdot" style="background:${catColor(id)};width:11px;height:11px"></i>${esc(cat.name)}</span> ${closeBtn}</h3>
    <div class="menu">
      <button data-s="plan">${svg(P.listPlus, 20)} 여기에 계획 추가</button>
      <button data-s="sub">${svg(P.folderPlus, 20)} 하위 카테고리 추가</button>
      <button data-s="edit">${svg(P.edit, 20)} 이름 · 색상 수정</button>
      <button class="danger" data-s="del">${svg(P.trash, 20)} 삭제</button>
    </div>`,
    (el) => {
      const s = el.dataset.s;
      if (s === 'plan') openPlanEditor(null, { category_id: id });
      else if (s === 'sub') openCategoryEditor(null, id);
      else if (s === 'edit') openCategoryEditor(cat);
      else if (s === 'del') {
        const ids = subtreeIds(id);
        const subCount = ids.size - 1;
        const planCount = D().plans.filter((p) => ids.has(p.category_id)).length;
        const extra = [subCount ? `하위 카테고리 ${subCount}개` : '', planCount ? `계획 ${planCount}개(체크 기록 포함)` : ''].filter(Boolean).join(', ');
        if (confirm(`'${cat.name}' 카테고리를 삭제할까요?${extra ? `\n${extra}도 함께 삭제돼요.` : ''}`)) {
          store.deleteCategory(id);
          if (ui.catView && !catById(ui.catView)) ui.catView = cat.parent_id || null;
          closeSheet();
          toast('삭제했어요');
          render();
        }
      }
    },
  );
}

// ----- 설정 -----
function openSettings() {
  const ws = weekStart();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let install = '';
  if (standalone) install = '<span class="v">설치됨</span>';
  else if (installPrompt) install = '<button class="chip on" data-s="install">설치</button>';
  else if (ios) install = '<span class="v">Safari 공유 → 홈 화면에 추가</span>';
  else install = '<span class="v">브라우저 메뉴 → 앱 설치</span>';

  const pending = store.outbox().length;
  openSheet(
    `<h3>설정 ${closeBtn}</h3>
    <div class="setting-row"><span class="k">계정</span><span class="v">${store.mode === 'remote' ? esc(store.user?.email || '') : '데모 모드 (이 기기에만 저장)'}</span></div>
    ${
      store.mode === 'remote'
        ? `<div class="setting-row"><span class="k">동기화</span><span style="display:flex;gap:8px;align-items:center"><span class="v">${store.syncState.error ? '오류' : pending ? `${pending}건 대기` : store.syncState.offline ? '오프라인' : '최신 상태'}</span><button class="chip" data-s="sync">지금 동기화</button></span></div>`
        : ''
    }
    ${store.syncState.error ? `<div class="sync-error">⚠️ ${esc(store.syncState.error)}${pending ? `<br>보내지 못한 변경 ${pending}건은 이 기기에 보관 중이에요.` : ''}</div>` : ''}
    <div class="setting-row"><span class="k">한 주의 시작</span><div class="seg" style="width:140px">
      <button class="${ws === 1 ? 'on' : ''}" data-s="ws" data-v="1">월요일</button><button class="${ws === 0 ? 'on' : ''}" data-s="ws" data-v="0">일요일</button></div></div>
    <div class="setting-row"><span class="k">홈 화면에 설치</span>${install}</div>
    <div class="setting-row"><span class="k">데이터 내보내기</span><button class="chip" data-s="export">JSON 저장</button></div>
    <div style="margin-top:16px">${
      store.mode === 'remote'
        ? '<button class="btn ghost" data-s="logout">로그아웃</button>'
        : '<button class="btn danger" data-s="reset">데모 데이터 초기화</button>'
    }</div>`,
    async (el) => {
      const s = el.dataset.s;
      if (s === 'ws') {
        store.saveSettings({ week_start: Number(el.dataset.v) });
        openSettings();
      } else if (s === 'sync') {
        toast('동기화 중…');
        await store.sync();
        toast(store.syncState.error ? '동기화 오류가 있어요' : store.syncState.offline ? '연결할 수 없어요. 온라인이 되면 자동으로 보내요' : '최신 상태예요');
        openSettings();
      } else if (s === 'install' && installPrompt) {
        installPrompt.prompt();
        await installPrompt.userChoice;
        installPrompt = null;
        openSettings();
      } else if (s === 'export') {
        const blob = new Blob([store.exportJson()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `chagok-backup-${L.todayStr()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } else if (s === 'logout') {
        if (store.outbox().length && !confirm('아직 서버에 보내지 못한 변경이 있어요. 로그아웃하면 이 변경은 사라질 수 있어요. 계속할까요?')) return;
        closeSheet();
        await store.signOut();
        render();
      } else if (s === 'reset') {
        if (confirm('이 기기의 데모 데이터를 모두 지우고 처음 상태로 돌릴까요?')) {
          store.resetDemo();
          closeSheet();
          toast('초기화했어요');
        }
      }
    },
  );
}

// ---------- 이벤트 ----------
$app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const id = el.dataset.id;
  switch (act) {
    case 'tab':
      ui.tab = el.dataset.tab;
      window.scrollTo(0, 0);
      render();
      break;
    case 'check': {
      if (el.disabled) return;
      const on = store.toggleCheck(id, el.dataset.date);
      if (on && navigator.vibrate) navigator.vibrate(8);
      break;
    }
    case 'short-done':
      store.toggleShortDone(id);
      break;
    case 'edit-plan':
      openPlanEditor(id);
      break;
    case 'new-plan': {
      const defaults = {};
      if (ui.tab === 'plans' && ui.catView && catById(ui.catView)) defaults.category_id = ui.catView;
      openPlanEditor(null, defaults);
      break;
    }
    case 'settings':
      openSettings();
      break;
    case 'toggle-cat':
      if (ui.expanded.has(id)) ui.expanded.delete(id);
      else ui.expanded.add(id);
      saveExpanded();
      render();
      break;
    case 'open-cat':
      ui.catView = id;
      ui.planFilter = 'active';
      window.scrollTo(0, 0);
      render();
      break;
    case 'cat-up': {
      const cat = catById(ui.catView);
      ui.catView = cat?.parent_id || null;
      render();
      break;
    }
    case 'cat-back-root':
      ui.catView = null;
      render();
      break;
    case 'cat-menu':
      openCategoryMenu(id);
      break;
    case 'new-cat':
      openCategoryEditor(null, null);
      break;
    case 'plan-filter':
      ui.planFilter = el.dataset.f;
      render();
      break;
    case 'cal-prev':
    case 'cal-next': {
      const [y, m] = ui.calMonth.split('-').map(Number);
      const d = new Date(y, m - 1 + (act === 'cal-next' ? 1 : -1), 1);
      ui.calMonth = L.ymd(d).slice(0, 7);
      render();
      break;
    }
    case 'cal-today':
      ui.calMonth = L.todayStr().slice(0, 7);
      ui.calSel = L.todayStr();
      render();
      break;
    case 'cal-day':
      ui.calSel = el.dataset.date;
      render();
      break;
    case 'stat-period':
      ui.statPeriod = el.dataset.p;
      render();
      break;
    case 'login': {
      const { error } = await store.signInWithGoogle();
      if (error) toast(`로그인 오류: ${error.message}`);
      break;
    }
  }
});
$app.addEventListener('change', (e) => {
  if (e.target.dataset.act === 'cal-habit') {
    ui.calHabit = e.target.value;
    render();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (store.mode === 'remote' && store.user) store.sync();
  else if (L.todayStr() !== ui.lastDay) render();
});
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});

store.on((kind) => {
  if (kind === 'auth') {
    if (store.user) store.load().then(render);
    else render();
    return;
  }
  render();
});

// ---------- 시작 ----------
async function boot() {
  const cfg = window.CHAGOK_CONFIG || {};
  if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
    try {
      await store.initRemote(cfg.supabaseUrl, cfg.supabaseAnonKey);
    } catch (e) {
      console.error(e);
      $app.innerHTML = '<div class="login"><h1>연결할 수 없어요</h1><p>처음 실행할 때는 인터넷 연결이 필요해요. 연결을 확인하고 다시 열어주세요.</p></div>';
      return;
    }
    if (store.user) await store.load();
  } else {
    await store.load();
  }
  render();
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('서비스 워커 등록 실패', e));
}

boot();
