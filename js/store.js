// 데이터 저장소: 메모리 상태 + 로컬 캐시 + Supabase 동기화(오프라인 대기열)

const TABLES = ['categories', 'plans', 'checks', 'settings'];
const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const PALETTE = ['#7C6CE0', '#2FA97A', '#E59A2B', '#4C7CF0', '#E0607E', '#2BA3B5', '#8C8F99'];

const SEED = [
  { name: '자기개발', color: '#7C6CE0', children: [] },
  {
    name: '건강',
    color: '#2FA97A',
    children: [
      { name: '신체적 건강', children: [{ name: '두피 관리' }, { name: '피부 관리' }, { name: '체형 관리' }] },
      { name: '정신적 건강' },
    ],
  },
  { name: '돈', color: '#E59A2B', children: [] },
];

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const nowIso = () => new Date().toISOString();

function readJson(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('localStorage 저장 실패', e);
  }
}

function isNetworkError(e) {
  const msg = String(e?.message || e || '');
  return !navigator.onLine || /failed to fetch|networkerror|network request|load failed|timeout|err_internet/i.test(msg);
}

// 서버 오류를 사람이 읽을 수 있는 말로
export function describeError(e) {
  const code = String(e?.code || '');
  const msg = String(e?.message || e || '');
  if (code === '42501' || /permission denied/i.test(msg))
    return '테이블 접근 권한이 없어요. Supabase SQL Editor에서 GRANT 문을 실행해 주세요.';
  if (code === 'PGRST205' || code === '42P01' || /does not exist|could not find the table/i.test(msg))
    return '테이블이 없어요. Supabase SQL Editor에서 schema.sql을 실행해 주세요.';
  if (/invalid api key|no api key|jwt|401/i.test(msg)) return 'Supabase 키가 올바르지 않아요. config.js의 키를 확인해 주세요.';
  return msg || '알 수 없는 오류';
}

export class Store {
  constructor() {
    this.mode = 'demo'; // 'demo' | 'remote'
    this.sb = null;
    this.user = null;
    this.data = { categories: [], plans: [], checks: [], settings: { week_start: 1, seeded: false } };
    this.listeners = new Set();
    this.syncState = { pending: 0, offline: !navigator.onLine, syncing: false, error: null };
    this._flushing = null;
  }

  // ---------- 초기화 ----------
  async initRemote(url, key) {
    const { createClient } = await import(SUPABASE_CDN);
    this.sb = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    });
    this.mode = 'remote';
    const { data } = await this.sb.auth.getSession();
    this.user = data.session?.user || null;
    this.sb.auth.onAuthStateChange((_evt, session) => {
      const prev = this.user?.id;
      this.user = session?.user || null;
      if (prev !== this.user?.id) this.emit('auth');
    });
    window.addEventListener('online', () => {
      this.syncState.offline = false;
      this.sync();
    });
    window.addEventListener('offline', () => {
      this.syncState.offline = true;
      this.emit('sync');
    });
    return this.user;
  }

  signInWithGoogle() {
    const redirectTo = location.origin + location.pathname;
    return this.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
  }

  async signOut() {
    if (this.sb) await this.sb.auth.signOut();
    this.user = null;
  }

  get cacheKey() {
    return this.mode === 'demo' ? 'chagok.demo' : `chagok.cache.${this.user?.id}`;
  }
  get outboxKey() {
    return `chagok.outbox.${this.user?.id}`;
  }

  async load() {
    if (this.mode === 'demo') {
      this.data = readJson(this.cacheKey, null) || this.data;
      if (!this.data.settings?.seeded) this.seed();
      this.emit('data');
      return;
    }
    // 캐시로 먼저 화면을 띄우고, 서버에서 최신 데이터 받기
    const cached = readJson(this.cacheKey, null);
    if (cached) {
      this.data = cached;
      this.emit('data');
    }
    const ok = await this.pull();
    // 서버에서 실제로 확인했을 때만 초기 데이터를 넣음 (오프라인 첫 실행 중복 방지)
    if (ok && !this.data.settings?.seeded) {
      // 첫 동기화가 끝나기 전에 이 기기에서만 만든 데이터가 있으면 서버에 올림
      const localHas = cached && ((cached.categories || []).length || (cached.plans || []).length);
      if (localHas) this.restoreFrom(cached);
      this.seed();
      await this.flush();
    }
  }

  restoreFrom(cached) {
    const uid = this.user.id;
    const own = (r) => ({ ...r, user_id: uid });
    const cats = cached.categories || [];
    const depth = (c) => {
      let d = 0;
      let cur = c;
      while (cur?.parent_id && d < 50) {
        cur = cats.find((x) => x.id === cur.parent_id);
        d++;
      }
      return d;
    };
    // 서버에 없는 것만 골라서 합침
    const srv = this.data;
    const has = (list, id) => list.some((x) => x.id === id);
    const newCats = cats.filter((c) => !has(srv.categories, c.id)).map(own);
    const allCatIds = new Set([...srv.categories, ...newCats].map((c) => c.id));
    const newPlans = (cached.plans || [])
      .filter((p) => !has(srv.plans, p.id))
      .map((p) => own(p.category_id && !allCatIds.has(p.category_id) ? { ...p, category_id: null } : p));
    const allPlanIds = new Set([...srv.plans, ...newPlans].map((p) => p.id));
    const newChecks = (cached.checks || [])
      .filter((k) => allPlanIds.has(k.plan_id) && !srv.checks.some((x) => x.plan_id === k.plan_id && x.date === k.date))
      .map(own);
    if (!newCats.length && !newPlans.length && !newChecks.length) return;
    this.data = {
      ...srv,
      categories: [...srv.categories, ...newCats],
      plans: [...srv.plans, ...newPlans],
      checks: [...srv.checks, ...newChecks],
    };
    this.persist();
    this.emit('data');
    for (const c of newCats.sort((a, b) => depth(a) - depth(b))) this.enqueue({ table: 'categories', op: 'upsert', row: c });
    for (const p of newPlans) this.enqueue({ table: 'plans', op: 'upsert', row: p });
    for (const k of newChecks) this.enqueue({ table: 'checks', op: 'upsert', row: k });
  }

  async pull() {
    if (this.mode !== 'remote' || !this.user) return false;
    await this.flush();
    if (this.outbox().length) return false; // 아직 못 보낸 변경이 있으면 덮어쓰지 않음
    try {
      this.syncState.syncing = true;
      this.emit('sync');
      const [categories, plans, checks, settingsRows] = await Promise.all([
        this.fetchAll('categories'),
        this.fetchAll('plans'),
        this.fetchAll('checks'),
        this.fetchAll('settings'),
      ]);
      if (this.outbox().length) return false; // 불러오는 사이 새 변경이 생기면 이번 결과는 버림
      this.data = {
        categories,
        plans,
        checks,
        settings: settingsRows[0] || { user_id: this.user.id, week_start: 1, seeded: false },
      };
      this.persist();
      this.syncState.offline = false;
      this.syncState.error = null;
      this.emit('data');
      return true;
    } catch (e) {
      console.warn('불러오기 실패', e);
      this.markError(e);
      return false;
    } finally {
      this.syncState.syncing = false;
      this.emit('sync');
    }
  }

  async fetchAll(table) {
    const page = 1000;
    let from = 0;
    const out = [];
    for (;;) {
      const { data, error } = await this.sb
        .from(table)
        .select('*')
        .order(table === 'settings' ? 'user_id' : 'id')
        .range(from, from + page - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < page) break;
      from += page;
    }
    return out;
  }

  // ---------- 상태 변경 ----------
  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit(kind) {
    for (const fn of this.listeners) fn(kind);
  }

  persist() {
    writeJson(this.cacheKey, this.data);
  }

  outbox() {
    return this.mode === 'remote' ? readJson(this.outboxKey, []) : [];
  }

  enqueue(op) {
    if (this.mode !== 'remote') return;
    const q = this.outbox();
    q.push(op);
    writeJson(this.outboxKey, q);
    this.syncState.pending = q.length;
    this.flush();
  }

  async flush() {
    if (this.mode !== 'remote' || !this.user) return;
    if (this._flushing) return this._flushing;
    this._flushing = (async () => {
      let q = this.outbox();
      while (q.length) {
        const op = q[0];
        let error;
        try {
          if (op.op === 'upsert') {
            const opts = op.table === 'checks' ? { onConflict: 'plan_id,date' } : op.table === 'settings' ? { onConflict: 'user_id' } : {};
            ({ error } = await this.sb.from(op.table).upsert(op.row, opts));
          } else {
            let qb = this.sb.from(op.table).delete();
            for (const [k, v] of Object.entries(op.match)) qb = qb.eq(k, v);
            ({ error } = await qb);
          }
        } catch (e) {
          error = e;
        }
        if (error) {
          const code = String(error.code || '');
          // 22xxx·23xxx(잘못된 값·제약 위반)는 다시 보내도 실패하므로 건너뛰고,
          // 네트워크·권한·설정 문제는 대기열에 남겨 두었다가 나중에 다시 보냄
          if (!isNetworkError(error) && (code.startsWith('22') || code.startsWith('23'))) {
            console.warn('저장할 수 없는 변경 1건을 건너뜀', op, error);
          } else {
            console.warn('동기화 실패, 나중에 다시 시도', op, error);
            this.markError(error);
            break;
          }
        } else {
          this.syncState.offline = false;
          this.syncState.error = null;
        }
        q = this.outbox();
        q.shift();
        writeJson(this.outboxKey, q);
      }
      this.syncState.pending = this.outbox().length;
      this.emit('sync');
    })();
    try {
      await this._flushing;
    } finally {
      this._flushing = null;
    }
  }

  markError(e) {
    if (isNetworkError(e)) {
      this.syncState.offline = true;
      this.syncState.error = null;
    } else {
      this.syncState.offline = false;
      this.syncState.error = describeError(e);
    }
    this.emit('sync');
  }

  async sync() {
    await this.pull();
  }

  _stamp(row) {
    const r = { ...row, updated_at: nowIso() };
    if (this.mode === 'remote' && this.user) r.user_id = this.user.id;
    return r;
  }

  _commit() {
    this.persist();
    this.emit('data');
  }

  // 카테고리
  saveCategory(cat) {
    const list = this.data.categories;
    const row = this._stamp({ sort: 0, color: null, parent_id: null, ...cat, id: cat.id || uuid() });
    if (!cat.id) {
      row.created_at = nowIso();
      row.sort = list.filter((c) => (c.parent_id || null) === (row.parent_id || null)).length;
    }
    const i = list.findIndex((c) => c.id === row.id);
    if (i >= 0) list[i] = { ...list[i], ...row };
    else list.push(row);
    this._commit();
    this.enqueue({ table: 'categories', op: 'upsert', row: i >= 0 ? list[i] : row });
    return row;
  }

  deleteCategory(id) {
    const ids = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const c of this.data.categories) {
        if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) {
          ids.add(c.id);
          grew = true;
        }
      }
    }
    const planIds = new Set(this.data.plans.filter((p) => ids.has(p.category_id)).map((p) => p.id));
    this.data.categories = this.data.categories.filter((c) => !ids.has(c.id));
    this.data.plans = this.data.plans.filter((p) => !planIds.has(p.id));
    this.data.checks = this.data.checks.filter((k) => !planIds.has(k.plan_id));
    this._commit();
    this.enqueue({ table: 'categories', op: 'delete', match: { id } }); // 서버에서 하위·계획·체크까지 함께 삭제됨
  }

  // 계획
  savePlan(plan) {
    const list = this.data.plans;
    const row = this._stamp({ ...plan, id: plan.id || uuid() });
    if (!plan.id) row.created_at = nowIso();
    const i = list.findIndex((p) => p.id === row.id);
    if (i >= 0) list[i] = { ...list[i], ...row };
    else list.push(row);
    this._commit();
    this.enqueue({ table: 'plans', op: 'upsert', row: i >= 0 ? list[i] : row });
    return row;
  }

  deletePlan(id) {
    this.data.plans = this.data.plans.filter((p) => p.id !== id);
    this.data.checks = this.data.checks.filter((k) => k.plan_id !== id);
    this._commit();
    this.enqueue({ table: 'plans', op: 'delete', match: { id } });
  }

  toggleShortDone(id) {
    const p = this.data.plans.find((x) => x.id === id);
    if (!p) return;
    const done = !p.done;
    this.savePlan({ ...p, done, done_at: done ? nowIso() : null });
  }

  // 체크
  toggleCheck(planId, date) {
    const i = this.data.checks.findIndex((k) => k.plan_id === planId && k.date === date);
    if (i >= 0) {
      this.data.checks.splice(i, 1);
      this._commit();
      this.enqueue({ table: 'checks', op: 'delete', match: { plan_id: planId, date } });
      return false;
    }
    const row = { id: uuid(), plan_id: planId, date, created_at: nowIso() };
    if (this.mode === 'remote' && this.user) row.user_id = this.user.id;
    this.data.checks.push(row);
    this._commit();
    this.enqueue({ table: 'checks', op: 'upsert', row });
    return true;
  }

  // 설정
  saveSettings(patch) {
    const row = this._stamp({ ...this.data.settings, ...patch });
    this.data.settings = row;
    this._commit();
    this.enqueue({ table: 'settings', op: 'upsert', row });
  }

  seed() {
    const add = (node, parentId, color) => {
      const c = this.saveCategory({ name: node.name, parent_id: parentId, color: node.color || null });
      for (const child of node.children || []) add(child, c.id, color);
    };
    if (!this.data.categories.length) for (const n of SEED) add(n, null);
    this.saveSettings({ seeded: true, week_start: this.data.settings?.week_start ?? 1 });
  }

  exportJson() {
    return JSON.stringify(
      { app: 'chagok', exported_at: nowIso(), ...this.data },
      null,
      2,
    );
  }

  resetDemo() {
    localStorage.removeItem('chagok.demo');
    this.data = { categories: [], plans: [], checks: [], settings: { week_start: 1, seeded: false } };
    this.seed();
  }
}

export { uuid, TABLES };
