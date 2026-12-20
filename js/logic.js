// 날짜·반복 주기·연속 실천일·달성률 계산 (UI·저장소와 무관한 순수 함수)

export const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

export function ymd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayStr() {
  return ymd(new Date());
}

export function addDays(s, n) {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

export function diffDays(a, b) {
  // b - a (일 단위)
  const ms = parseYmd(b) - parseYmd(a);
  return Math.round(ms / 86400000);
}

export function dow(s) {
  return parseYmd(s).getDay();
}

export function weekStartOf(s, weekStart = 1) {
  const off = (dow(s) - weekStart + 7) % 7;
  return addDays(s, -off);
}

export function lastDayOfMonth(s) {
  const d = parseYmd(s);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function formatKoDate(s, withWeekday = true) {
  const d = parseYmd(s);
  const base = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return withWeekday ? `${base} ${WEEKDAY_KO[d.getDay()]}요일` : base;
}

export function isHabitActive(plan, dateStr) {
  if (plan.type !== 'long') return false;
  if (plan.start_date && dateStr < plan.start_date) return false;
  return true;
}

// 반복 주기상 해당 날짜에 해야 하는지 (weekly_n 은 주 단위라 항상 true)
export function isScheduled(plan, dateStr) {
  if (!isHabitActive(plan, dateStr)) return false;
  const n = Number(plan.repeat_n) || 1;
  switch (plan.repeat_kind) {
    case 'daily':
      return true;
    case 'weekdays':
      return (plan.repeat_weekdays || []).includes(dow(dateStr));
    case 'weekly_n':
      return true;
    case 'monthly_day': {
      const day = parseYmd(dateStr).getDate();
      return day === Math.min(n, lastDayOfMonth(dateStr));
    }
    case 'every_n': {
      const start = plan.start_date || dateStr;
      const diff = diffDays(start, dateStr);
      return diff >= 0 && diff % Math.max(1, n) === 0;
    }
    default:
      return true;
  }
}

export function repeatLabel(plan) {
  const n = Number(plan.repeat_n) || 1;
  switch (plan.repeat_kind) {
    case 'daily':
      return '매일';
    case 'weekdays': {
      const days = [...(plan.repeat_weekdays || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      return days.map((d) => WEEKDAY_KO[d]).join('·') || '요일 미지정';
    }
    case 'weekly_n':
      return `주 ${n}회`;
    case 'monthly_day':
      return `매월 ${n}일`;
    case 'every_n':
      return `${n}일마다`;
    default:
      return '';
  }
}

// checks: Map<planId, Set<dateStr>>
export function weekCount(planId, dateStr, checks, weekStart) {
  const set = checks.get(planId);
  if (!set) return 0;
  const ws = weekStartOf(dateStr, weekStart);
  let c = 0;
  for (let i = 0; i < 7; i++) if (set.has(addDays(ws, i))) c++;
  return c;
}

function weekCountBefore(planId, dateStr, checks, weekStart) {
  const set = checks.get(planId);
  if (!set) return 0;
  const ws = weekStartOf(dateStr, weekStart);
  let c = 0;
  for (let d = ws; d < dateStr; d = addDays(d, 1)) if (set.has(d)) c++;
  return c;
}

export function isChecked(planId, dateStr, checks) {
  const set = checks.get(planId);
  return !!(set && set.has(dateStr));
}

// 특정 날짜의 달성률 계산에 포함되는 습관인지
// - 일반 습관: 반복 주기상 그날 해야 하면 포함
// - 주 N회: 그날 체크했거나, (오늘이고) 이번 주 목표를 아직 못 채웠으면 포함
export function countsForDay(plan, dateStr, checks, weekStart, today = todayStr()) {
  if (plan.archived || !isHabitActive(plan, dateStr)) return false;
  if (plan.repeat_kind === 'weekly_n') {
    if (isChecked(plan.id, dateStr, checks)) return true;
    if (dateStr !== today) return false;
    return weekCountBefore(plan.id, dateStr, checks, weekStart) < (Number(plan.repeat_n) || 1);
  }
  return isScheduled(plan, dateStr);
}

export function dayRate(habits, dateStr, checks, weekStart, today = todayStr()) {
  let due = 0;
  let done = 0;
  for (const p of habits) {
    if (!countsForDay(p, dateStr, checks, weekStart, today)) continue;
    due++;
    if (isChecked(p.id, dateStr, checks)) done++;
  }
  return { due, done, rate: due ? done / due : null };
}

const MAX_SCAN = 3660;

// 연속 실천 (일반 습관: 일 단위 / 주 N회: 주 단위)
export function streaks(plan, checks, weekStart, today = todayStr()) {
  const start = plan.start_date || firstCheck(plan.id, checks) || today;
  if (plan.repeat_kind === 'weekly_n') return weekStreaks(plan, checks, weekStart, today, start);

  let current = 0;
  let d = today;
  for (let i = 0; i < MAX_SCAN && d >= start; i++, d = addDays(d, -1)) {
    if (!isScheduled(plan, d)) continue;
    if (isChecked(plan.id, d, checks)) current++;
    else if (d === today) continue; // 오늘은 아직 안 끝났으니 끊긴 걸로 보지 않음
    else break;
  }

  let best = 0;
  let run = 0;
  let from = start;
  if (diffDays(from, today) > MAX_SCAN) from = addDays(today, -MAX_SCAN);
  for (let x = from; x <= today; x = addDays(x, 1)) {
    if (!isScheduled(plan, x)) continue;
    if (isChecked(plan.id, x, checks)) {
      run++;
      if (run > best) best = run;
    } else if (x !== today) run = 0;
  }
  return { current, best: Math.max(best, current), unit: '일' };
}

function weekStreaks(plan, checks, weekStart, today, start) {
  const n = Number(plan.repeat_n) || 1;
  const thisWeek = weekStartOf(today, weekStart);
  const firstWeek = weekStartOf(start, weekStart);
  let current = 0;
  for (let w = thisWeek, i = 0; w >= firstWeek && i < 530; w = addDays(w, -7), i++) {
    const c = weekCount(plan.id, w, checks, weekStart);
    if (c >= n) current++;
    else if (w === thisWeek) continue;
    else break;
  }
  let best = 0;
  let run = 0;
  for (let w = firstWeek; w <= thisWeek; w = addDays(w, 7)) {
    const c = weekCount(plan.id, w, checks, weekStart);
    if (c >= n) {
      run++;
      if (run > best) best = run;
    } else if (w !== thisWeek) run = 0;
  }
  return { current, best: Math.max(best, current), unit: '주' };
}

function firstCheck(planId, checks) {
  const set = checks.get(planId);
  if (!set || !set.size) return null;
  let min = null;
  for (const d of set) if (!min || d < min) min = d;
  return min;
}

// 기간 [from, to] 동안 습관 달성 (오늘 이후는 제외)
export function periodStats(plan, from, to, checks, weekStart, today = todayStr()) {
  const end = to < today ? to : today;
  const begin = plan.start_date && plan.start_date > from ? plan.start_date : from;
  if (begin > end) return { due: 0, done: 0, rate: null, unit: plan.repeat_kind === 'weekly_n' ? '주' : '일' };

  if (plan.repeat_kind === 'weekly_n') {
    const n = Number(plan.repeat_n) || 1;
    const thisWeek = weekStartOf(today, weekStart);
    let due = 0;
    let done = 0;
    for (let w = weekStartOf(begin, weekStart); w <= end; w = addDays(w, 7)) {
      const c = weekCount(plan.id, w, checks, weekStart);
      const achieved = c >= n;
      if (w === thisWeek && !achieved) continue; // 진행 중인 주는 달성했을 때만 반영
      due++;
      if (achieved) done++;
    }
    return { due, done, rate: due ? done / due : null, unit: '주' };
  }

  let due = 0;
  let done = 0;
  for (let d = begin; d <= end; d = addDays(d, 1)) {
    if (!isScheduled(plan, d)) continue;
    const checked = isChecked(plan.id, d, checks);
    if (d === today && !checked) continue; // 오늘 아직 안 한 건 빼고 계산
    due++;
    if (checked) done++;
  }
  return { due, done, rate: due ? done / due : null, unit: '일' };
}

export function dDayLabel(due, today = todayStr()) {
  const diff = diffDays(today, due);
  if (diff === 0) return { text: 'D-day', tone: 'warn' };
  if (diff > 0) return { text: `D-${diff}`, tone: diff <= 2 ? 'warn' : 'muted' };
  return { text: `${-diff}일 지남`, tone: 'danger' };
}
