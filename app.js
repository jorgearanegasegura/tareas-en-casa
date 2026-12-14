'use strict';
/* Tareas en casa · v1
   App de tareas familiar para una tablet compartida. Todo se guarda en este dispositivo
   (localStorage) y se puede copiar a un archivo desde el panel. */
(() => {
  const VERSION = '1.3.0';
  const KEY = 'tareasFamilia.datos';
  const SNAPS = 'tareasFamilia.copiasInternas';
  const IDLE_MS = 3 * 60 * 1000;
  const BACKUP_DAYS = 7;

  /* ================= utilidades ================= */
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);
  const pad = n => String(n).padStart(2, '0');
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const weekKey = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return dayKey(x); };
  const weekLabel = k => { const s = parseDay(k), e = new Date(s); e.setDate(e.getDate() + 6); return s.getMonth() === e.getMonth() ? `${s.getDate()}–${e.getDate()} ${MES[e.getMonth()]}` : `${s.getDate()} ${MES[s.getMonth()]} – ${e.getDate()} ${MES[e.getMonth()]}`; };
  const when = ts => { const d = new Date(ts), t = `${pad(d.getHours())}:${pad(d.getMinutes())}`; const dk = dayKey(d); if (dk === dayKey()) return `hoy ${t}`; const y = new Date(); y.setDate(y.getDate() - 1); if (dk === dayKey(y)) return `ayer ${t}`; return `${d.getDate()} ${MES[d.getMonth()]} ${t}`; };
  const daysSince = ts => ts ? Math.floor((Date.now() - ts) / 86400000) : Infinity;
  const clampInt = (v, min, max) => { v = parseInt(v, 10); if (isNaN(v)) v = min; return Math.max(min, Math.min(max, v)); };
  const initial = name => (String(name || '?').trim()[0] || '?').toUpperCase();
  const pts = n => `${n} ${Math.abs(n) === 1 ? 'punto' : 'puntos'}`;

  const ICON = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V9M7 14l5-5 5 5M5 4h14"/></svg>'
  };

  const COLORS = ['#3B5BDB', '#C2255C', '#0B7285', '#7048E8', '#E8590C', '#2B8A3E', '#1971C2', '#E67700'];
  const TASK_EMOJIS = ['🛏️', '🪥', '🧸', '🍽️', '🎒', '🧺', '🗑️', '🫧', '🧽', '🧹', '🚿', '🚽', '👕', '🧦', '🛒', '🍳', '🥗', '🌱', '🐶', '🐱', '🪴', '📚', '✏️', '🚗', '🪟', '🛋️', '♻️', '🧼', '🍞', '🧤', '👟', '🍲', '🛍️', '🌀', '🤖', '🪣', '🏡', '🪵', '💧', '💩', '🦮', '🥚', '🐔', '🧪', '🔬', '🏊', '🌳', '🔨', '🤝', '🏫', '🌽', '⭐'];
  const REWARD_EMOJIS = ['🍕', '🎬', '🎮', '🏕️', '🍦', '🎁', '🛝', '📱', '🎨', '🧁', '🏊', '🎳', '🥞', '🎟️', '💤', '👑', '🚲', '📖', '🎤', '🍿', '💶', '🌮'];
  const WHO = { todos: 'Todos', mayores: 'Mayores', peques: 'Peques' };
  const REC = { diaria: 'Cada día', semanal: 'Una vez por semana', varias: 'Siempre que haga falta', puntual: 'Solo una vez' };
  const REC_SHORT = { diaria: 'Diaria', semanal: 'Semanal', varias: 'Sin límite', puntual: 'Una vez' };

  /* ================= datos ================= */
  let S = null;
  const ui = { view: 'home', memberId: null, tab: 'tareas', adminTab: 'pendientes', modal: null, admin: false, setup: null, scroll: {} };
  let lastTouch = Date.now();
  let deferredInstall = null;

  // Catálogo de base. Al subir CATALOG_VERSION, las tablets que ya tienen datos reciben
  // las tareas nuevas (se comparan por nombre) sin tocar las que ya existen.
  const CATALOG_VERSION = 4;
  const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const WEEKDAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const LAB = [1, 2, 3, 4, 5];
  const RETIRED_BASE = ['Poner la mesa', 'Doblar y guardar la ropa']; // se desactivan al actualizar
  function baseTasks() {
    const T = (title, icon, points, who, rec, extra = {}) => ({ title, icon, points, who, rec, perPerson: false, approval: false, assignee: null, active: true, ...extra });
    return [
      // Cada uno lo suyo
      T('Hacer la cama', '🛏️', 5, 'todos', 'diaria', { perPerson: true }),
      T('Ropa sucia al cesto', '🧺', 3, 'peques', 'diaria', { perPerson: true }),
      T('Preparar la mochila', '🎒', 5, 'peques', 'diaria', { perPerson: true }),
      T('Recoger los juguetes', '🧸', 5, 'peques', 'diaria'),
      // Cocina y comidas
      T('Hacer la comida', '🍲', 25, 'mayores', 'diaria'),
      T('Hacer la cena', '🍳', 20, 'mayores', 'diaria'),
      T('Quitar la mesa', '🍽️', 5, 'todos', 'varias', { everyDay: true }),
      T('Fregar los platos', '🧽', 15, 'mayores', 'varias', { everyDay: true }),
      T('Poner el lavavajillas', '🫧', 10, 'mayores', 'varias', { everyDay: true }),
      T('Vaciar el lavavajillas', '🫧', 10, 'mayores', 'varias', { everyDay: true }),
      T('Sacar la basura', '🗑️', 10, 'mayores', 'diaria'),
      // Compra
      T('Hacer la compra', '🛒', 40, 'mayores', 'varias'),
      T('Guardar la compra', '🛍️', 10, 'todos', 'varias'),
      // Ropa
      T('Poner una lavadora', '🌀', 5, 'mayores', 'varias'),
      T('Tender la ropa', '👕', 10, 'mayores', 'varias'),
      T('Recoger la ropa tendida y guardarla', '🧦', 15, 'mayores', 'varias'),
      // Limpieza
      T('Enchufar el chachito y revisarlo', '🤖', 5, 'todos', 'diaria'),
      T('Aspirar a fondo', '🧹', 20, 'mayores', 'semanal', { approval: true }),
      T('Fregar el suelo', '🪣', 20, 'mayores', 'semanal', { approval: true }),
      T('Limpiar el baño', '🚽', 25, 'mayores', 'semanal', { approval: true }),
      T('Barrer y limpiar el exterior de la casa', '🏡', 25, 'mayores', 'semanal', { approval: true }),
      T('Traer leña', '🪵', 10, 'todos', 'varias'),
      // Mía
      T('Dar de comer a Mía', '🐶', 5, 'todos', 'varias', { everyDay: true }),
      T('Ponerle agua limpia a Mía', '💧', 3, 'todos', 'diaria'),
      T('Recoger las cacas de Mía', '💩', 10, 'todos', 'diaria'),
      // Gallinas
      T('Dar de comer a las gallinas', '🌽', 5, 'todos', 'diaria'),
      T('Recoger los huevos', '🥚', 5, 'todos', 'diaria'),
      T('Limpiar el gallinero', '🐔', 25, 'mayores', 'semanal', { approval: true }),
      // Piscina
      T('Poner cloro a la piscina', '🧪', 5, 'mayores', 'varias'),
      T('Hacer el test del agua de la piscina', '🔬', 5, 'mayores', 'varias'),
      T('Pasar la barredera a la piscina', '🏊', 20, 'mayores', 'varias'),
      // Jardín y arreglos, por bloques de tiempo (se pueden apuntar varios al día)
      T('Jardín: 30 minutos de trabajo', '🌳', 20, 'mayores', 'varias'),
      T('Arreglos y bricolaje: 30 minutos', '🔨', 20, 'mayores', 'varias'),
      T('Echar una mano: 15 minutos', '🤝', 10, 'todos', 'varias'),
      // Llevar y traer
      T('Llevar a Ana al cole', '🚗', 10, 'mayores', 'diaria', { days: LAB }),
      T('Recoger a Ana del cole', '🏫', 10, 'mayores', 'diaria', { days: LAB })
    ];
  }
  const normTitle = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  function defaultTasks() { return baseTasks().map(t => ({ ...t, id: uid() })); }
  // Añade al catálogo las tareas de base que falten. Devuelve cuántas añadió.
  function addMissingBase(s) {
    const have = new Set(s.tasks.map(t => normTitle(t.title)));
    let n = 0;
    for (const t of baseTasks()) if (!have.has(normTitle(t.title))) { s.tasks.push({ ...t, id: uid() }); n++; }
    return n;
  }
  function upgradeCatalog(s) {
    const v = s.catalogVersion || 1;
    if (v >= CATALOG_VERSION) return null;
    let added = 0, off = 0;
    if (v < 2) {
      const retired = new Set(RETIRED_BASE.map(normTitle));
      for (const t of s.tasks) if (t.active && retired.has(normTitle(t.title))) { t.active = false; off++; }
      // «Aspirar el salón» pasa a llamarse «Aspirar a fondo» (ahora lo diario lo hace el chachito)
      for (const t of s.tasks) if (normTitle(t.title) === 'aspirar el salon') t.title = 'Aspirar a fondo';
      added = addMissingBase(s);
    }
    if (v < 3) {
      // El cole solo de lunes a viernes
      const cole = new Set(['llevar a ana al cole', 'recoger a ana del cole']);
      for (const t of s.tasks) if (cole.has(normTitle(t.title)) && !t.days) t.days = LAB.slice();
    }
    if (v < 4) {
      const every = new Set(['quitar la mesa', 'fregar los platos', 'poner el lavavajillas', 'vaciar el lavavajillas', 'dar de comer a mia']);
      const gone = new Set(['sacar a pasear a mia', 'regar las plantas']);
      for (const t of s.tasks) {
        const n = normTitle(t.title);
        if (every.has(n) && t.everyDay === undefined && t.rec !== 'diaria') t.everyDay = true;
        if (gone.has(n) && t.active) { t.active = false; off++; }
        if (n === 'dar de comer a las gallinas y recoger los huevos') { t.title = 'Dar de comer a las gallinas'; t.icon = '🌽'; }
      }
      added += addMissingBase(s);
    }
    s.catalogVersion = CATALOG_VERSION;
    return { added, off };
  }

  function defaultRewards() {
    const R = (title, icon, cost) => ({ id: uid(), title, icon, cost, active: true });
    return [
      R('Elegir la peli del viernes', '🎬', 20),
      R('30 minutos más de pantalla', '📱', 20),
      R('Librarme de una tarea', '💤', 25),
      R('Elegir la cena', '🍕', 30),
      R('Desayuno en la cama', '🥞', 50),
      R('Plan especial de fin de semana', '🎟️', 100),
      R('Acampada en el salón', '🏕️', 120)
    ];
  }
  function newState(members, pin) {
    return {
      v: 1, createdAt: Date.now(), pin, members,
      tasks: defaultTasks(), rewards: defaultRewards(),
      claims: {}, ledger: [], redemptions: [],
      week: { key: weekKey(), mode: 'tienda' }, nextMode: 'tienda',
      history: [], lastBackup: null, settings: { ligaBonus: 20 }, catalogVersion: CATALOG_VERSION
    };
  }
  function load() {
    try { const raw = localStorage.getItem(KEY); S = raw ? JSON.parse(raw) : null; } catch (e) { S = null; }
    if (S) migrate(S);
  }
  function migrate(s) {
    s.claims = s.claims || {}; s.ledger = s.ledger || []; s.redemptions = s.redemptions || [];
    s.history = s.history || []; s.settings = Object.assign({ ligaBonus: 20 }, s.settings || {});
    s.rewards = s.rewards || []; s.tasks = s.tasks || [];
    if (!s.week) s.week = { key: weekKey(), mode: 'tienda' };
    if (!s.nextMode) s.nextMode = s.week.mode;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('No se ha podido guardar: la memoria está llena. Haz una copia y borra el historial antiguo.', true); }
  }
  function dailySnapshot() {
    try {
      const snaps = JSON.parse(localStorage.getItem(SNAPS) || '[]');
      const today = dayKey();
      if (snaps[0] && snaps[0].day === today) return;
      snaps.unshift({ day: today, at: Date.now(), data: JSON.stringify(S) });
      localStorage.setItem(SNAPS, JSON.stringify(snaps.slice(0, 10)));
    } catch (e) { /* sin espacio: no pasa nada */ }
  }
  function getSnaps() { try { return JSON.parse(localStorage.getItem(SNAPS) || '[]'); } catch (e) { return []; } }

  // Antes de cada copia o restauración se guarda una instantánea extra.
  function safetySnapshot() {
    try {
      const snaps = getSnaps();
      snaps.unshift({ day: dayKey(), at: Date.now(), data: JSON.stringify(S), note: 'antes de restaurar' });
      localStorage.setItem(SNAPS, JSON.stringify(snaps.slice(0, 10)));
    } catch (e) { }
  }

  /* ================= cálculos ================= */
  const member = id => S.members.find(m => m.id === id);
  const taskById = id => S.tasks.find(t => t.id === id);
  const rewardById = id => S.rewards.find(r => r.id === id);
  const nameOf = id => (member(id) || { name: 'Alguien' }).name;
  function hucha(id) {
    let t = 0;
    for (const e of S.ledger) if (e.member === id && e.bucket === 'hucha') t += e.pts;
    for (const r of S.redemptions) if (r.member === id && !r.refunded) t -= r.cost;
    return t;
  }
  function weekPts(id, wk = S.week.key) {
    let t = 0;
    for (const e of S.ledger) if (e.member === id && e.week === wk && (e.kind === 'tarea' || e.kind === 'bono')) t += e.pts;
    return t;
  }
  function standings(wk = S.week.key) {
    return S.members.map(m => { const p = weekPts(m.id, wk); return { m, pts: p, pct: m.goal > 0 ? Math.round(p * 100 / m.goal) : 0 }; })
      .sort((a, b) => b.pct - a.pct || b.pts - a.pts);
  }
  const pendingClaims = () => Object.entries(S.claims).filter(([, c]) => c.status === 'pending').sort((a, b) => a[1].at - b[1].at);
  const toDeliver = () => S.redemptions.filter(r => !r.delivered && !r.refunded);
  const backupOverdue = () => daysSince(S.lastBackup) >= BACKUP_DAYS;

  function periodOf(t) { return t.rec === 'diaria' ? dayKey() : (t.rec === 'semanal' || t.rec === 'varias') ? S.week.key : 'once'; }
  const todayNum = (d = new Date()) => (d.getDay() + 6) % 7 + 1; // 1 = lunes … 7 = domingo
  const allDays = t => !t.days || t.days.length === 0 || t.days.length === 7;
  const onToday = t => allDays(t) || t.days.includes(todayNum());
  // «Toca hoy»: tareas que hay que hacer hoy (diarias, o con días marcados que incluyen hoy)
  const dueToday = t => onToday(t) && (t.rec === 'diaria' || t.everyDay || !allDays(t));
  function daysText(t) {
    if (allDays(t)) return '';
    const d = [...t.days].sort((a, b) => a - b);
    if (d.join() === '1,2,3,4,5') return 'De lunes a viernes';
    if (d.join() === '6,7') return 'Fines de semana';
    return d.map(n => WEEKDAYS[n - 1]).join(' ');
  }
  function eligible(t, m) {
    if (!t.active) return false;
    if (t.assignee) return t.assignee === m.id;
    if (t.who === 'peques') return !!m.simple;
    if (t.who === 'mayores') return !m.simple;
    return true;
  }
  function itemsFor(m) {
    const out = [], today = dayKey();
    for (const t of S.tasks) {
      if (!eligible(t, m)) continue;
      const p = periodOf(t);
      if (t.rec === 'varias') {
        for (const [k, c] of Object.entries(S.claims)) {
          if (c.task !== t.id || c.period !== p) continue;
          if (c.status === 'done' && dayKey(new Date(c.at)) !== today) continue;
          out.push({ t, k, c });
        }
        out.push({ t, k: `${t.id}|${p}|+`, c: null });
      } else {
        const k = `${t.id}|${p}|${t.perPerson ? m.id : '*'}`;
        const c = S.claims[k] || null;
        if (t.rec === 'puntual' && c && c.status === 'done' && dayKey(new Date(c.at)) !== today) continue;
        out.push({ t, k, c });
      }
    }
    return out;
  }
  function stateOf(it, m) {
    const c = it.c;
    if (!c) return 'free';
    if (c.status === 'taken') return c.by === m.id ? 'mine' : 'taken';
    return c.status === 'pending' ? 'pending' : 'done';
  }
  function realKey(k) {
    if (!k.endsWith('|+')) return k;
    return k.slice(0, -1) + uid();
  }

  /* ================= acciones de tareas ================= */
  function claimTask(k, m) {
    if (S.claims[k]) return;
    k = realKey(k);
    const [task, period] = k.split('|');
    S.claims[k] = { task, period, status: 'taken', by: m.id, at: Date.now() };
    save();
  }
  function releaseTask(k, m) {
    const c = S.claims[k];
    if (c && c.status === 'taken' && c.by === m.id) { delete S.claims[k]; save(); }
  }
  function finishTask(k, m) {
    const prev = S.claims[k];
    if (prev && !(prev.status === 'taken' && prev.by === m.id)) return null;
    k = realKey(k);
    const [task, period] = k.split('|');
    const t = taskById(task);
    if (!t) return null;
    S.claims[k] = { task, period, by: m.id, at: Date.now(), pts: t.points, title: t.title, icon: t.icon, status: t.approval ? 'pending' : 'done' };
    if (!t.approval) award(k);
    save();
    return S.claims[k];
  }
  function award(k) {
    const c = S.claims[k];
    if (!c) return;
    c.status = 'done'; c.approvedAt = Date.now();
    S.ledger.push({ id: uid(), member: c.by, pts: c.pts, kind: 'tarea', title: c.title, icon: c.icon, at: Date.now(), week: S.week.key, bucket: S.week.mode === 'liga' ? 'liga' : 'hucha', claim: k });
  }
  function giveBonus(memberId, amount, reason) {
    S.ledger.push({ id: uid(), member: memberId, pts: amount, kind: 'bono', title: reason || 'Bono', icon: '⭐', at: Date.now(), week: S.week.key, bucket: S.week.mode === 'liga' ? 'liga' : 'hucha' });
    save();
  }
  function redeem(m, r) {
    if (hucha(m.id) < r.cost) return false;
    S.redemptions.push({ id: uid(), member: m.id, reward: r.id, title: r.title, icon: r.icon, cost: r.cost, at: Date.now(), delivered: false, refunded: false });
    if (m.saving === r.id) m.saving = null;
    save();
    return true;
  }

  /* ================= cierre de semana ================= */
  function rollover() {
    const cur = weekKey();
    if (!S.week || S.week.key === cur) return false;
    if (S.week.key > cur) { S.week.key = cur; save(); return false; } // reloj cambiado hacia atrás
    const wk = S.week.key, mode = S.week.mode;
    const res = standings(wk).map(r => ({ id: r.m.id, name: r.m.name, pts: r.pts, goal: r.m.goal, pct: r.pct, bonus: 0 }));
    if (mode === 'liga') {
      const bonus = S.settings.ligaBonus || 0;
      for (const r of res) if (r.pct >= 100 && bonus > 0) {
        r.bonus = bonus;
        S.ledger.push({ id: uid(), member: r.id, pts: bonus, kind: 'liga', title: 'Meta de la Liga cumplida', icon: '🏆', at: Date.now(), week: wk, bucket: 'hucha' });
      }
    }
    const top = res[0] && res[0].pts > 0 ? res.filter(r => r.pct === res[0].pct && r.pts > 0).map(r => r.id) : [];
    S.history.unshift({ week: wk, mode, results: res, winners: top });
    S.history = S.history.slice(0, 60);
    S.week = { key: cur, mode: S.nextMode || mode };
    // Limpiar reservas viejas sin terminar
    for (const [k, c] of Object.entries(S.claims)) {
      if (c.status === 'taken' && c.period !== 'once' && c.period < cur) delete S.claims[k];
      if (c.status === 'done' && c.period !== 'once' && c.at < Date.now() - 40 * 86400000) delete S.claims[k];
    }
    save();
    return true;
  }

  /* ================= copias de seguridad ================= */
  function backupBlob() {
    const data = { app: 'tareas-en-casa', version: VERSION, exportedAt: new Date().toISOString(), state: S };
    return new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  }
  const backupName = () => `tareas-en-casa-copia-${dayKey()}.json`;
  function downloadBackup() {
    const url = URL.createObjectURL(backupBlob());
    const a = document.createElement('a');
    a.href = url; a.download = backupName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    S.lastBackup = Date.now(); save();
    toast('Copia descargada en la carpeta Descargas', true);
    render();
  }
  const canShareFiles = () => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.json', { type: 'application/json' })] })); } catch (e) { return false; } };
  async function shareBackup() {
    const file = new File([backupBlob()], backupName(), { type: 'application/json' });
    try {
      await navigator.share({ files: [file], title: 'Copia de Tareas en casa' });
      S.lastBackup = Date.now(); save();
      toast('Copia enviada', true);
      render();
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      downloadBackup();
    }
  }
  function validState(s) {
    return s && Array.isArray(s.members) && s.members.length && Array.isArray(s.tasks) && typeof s.pin === 'string';
  }
  function importFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let parsed;
      try { parsed = JSON.parse(reader.result); } catch (e) { parsed = null; }
      const st = parsed && (parsed.state || parsed);
      if (!validState(st)) { toast('Ese archivo no es una copia válida de esta app.', true); return; }
      const fecha = parsed.exportedAt ? new Date(parsed.exportedAt) : null;
      const desc = fecha ? `la copia del ${fecha.getDate()} de ${MES[fecha.getMonth()]} a las ${pad(fecha.getHours())}:${pad(fecha.getMinutes())}` : 'esa copia';
      const apply = () => {
        if (S) safetySnapshot();
        S = st; migrate(S); upgradeCatalog(S); S.lastBackup = Date.now(); save(); rollover();
        ui.modal = null; ui.setup = null;
        toast('Copia restaurada', true);
        render();
      };
      if (!S) { apply(); return; }
      confirmBox('¿Restaurar la copia?', `Se cambiarán todos los datos actuales por ${desc}. Antes guardo una copia interna de lo que hay ahora, por si acaso.`, 'Restaurar', apply, true);
    };
    reader.readAsText(file);
  }

  /* ================= interfaz: piezas ================= */
  const avatar = (m, cls = '') => `<span class="avatar ${cls}" style="background:${esc(m.color)}" aria-hidden="true">${esc(initial(m.name))}</span>`;
  const bar = (pct, cls = '') => `<span class="bar ${cls}"><span style="width:${Math.max(0, Math.min(100, pct))}%"></span></span>`;
  const modeBadge = () => S.week.mode === 'liga'
    ? `<span class="badge liga">🏆 Semana de Liga · ${weekLabel(S.week.key)}</span>`
    : `<span class="badge tienda">🐷 Semana de Tienda · ${weekLabel(S.week.key)}</span>`;

  function rankingHtml(highlight) {
    const st = standings();
    return `<div class="rank">${st.map((r, i) => `
      <div class="rank-row" ${r.m.id === highlight ? 'style="color:var(--primary-dark)"' : ''}>
        <span class="rank-pos ${i === 0 && r.pts > 0 ? 'first' : ''}">${i + 1}</span>
        ${avatar(r.m)}
        <span>${esc(r.m.name)}</span>
        <span class="pct">${r.pct} %</span>
        <span></span>${bar(r.pct)}
      </div>`).join('')}</div>`;
  }

  function lastWeekHtml() {
    const h = S.history[0];
    if (!h) return '';
    const winners = (h.winners || []).map(nameOf);
    let line;
    if (h.mode === 'liga') {
      line = winners.length ? `🏆 Ganó la Liga: <b>${esc(winners.join(' y '))}</b>` : 'Nadie sumó puntos en la Liga.';
      const got = h.results.filter(r => r.bonus).map(r => r.name);
      if (got.length) line += `<br>Llegaron al 100 % y ganan +${h.results.find(r => r.bonus).bonus} para la hucha: ${esc(got.join(', '))}.`;
    } else {
      const total = h.results.reduce((a, r) => a + r.pts, 0);
      line = `🐷 Entre todos sumasteis <b>${total}</b> puntos.`;
      if (winners.length) line += ` Más avanzó en su meta: <b>${esc(winners.join(' y '))}</b>.`;
    }
    return `<div class="home-card"><h3>Semana pasada (${weekLabel(h.week)})</h3><p>${line}</p></div>`;
  }

  /* ================= vistas ================= */
  function viewSetup() {
    const st = ui.setup;
    return `<div class="setup">
      <h1>¡Hola! Vamos a preparar la app</h1>
      <p class="muted" style="margin-bottom:1.4rem">Escribe quién vive en casa. La meta es cuántos puntos debería sumar cada uno a la semana: así los pequeños compiten en igualdad. Marca <b>Peque</b> en quien necesite la pantalla sencilla, con dibujos grandes. Todo esto se puede cambiar luego.</p>
      ${st.rows.map((r, i) => `
        <div class="setup-row">
          <button class="avatar" style="background:${esc(r.color)}" data-a="setupColor" data-i="${i}" aria-label="Cambiar color">${esc(initial(r.name))}</button>
          <input class="input" placeholder="Nombre" value="${esc(r.name)}" data-setup="${i}" data-f="name" maxlength="20">
          <input class="input" type="number" inputmode="numeric" min="0" max="2000" value="${esc(r.goal)}" data-setup="${i}" data-f="goal" aria-label="Meta semanal">
          <label class="toggle"><input type="checkbox" ${r.simple ? 'checked' : ''} data-setup="${i}" data-f="simple"> Peque</label>
          <button class="btn ghost small" data-a="setupDel" data-i="${i}" aria-label="Quitar">✕</button>
        </div>`).join('')}
      <div class="row" style="margin:0.4rem 0 1.6rem"><button class="btn soft small" data-a="setupAdd">${ICON.plus} Añadir persona</button>
        <span class="muted small-text">Columnas: color · nombre · meta semanal · pantalla sencilla</span></div>
      <div class="panel" style="margin-bottom:1.4rem">
        <h2>PIN del panel de control</h2>
        <p class="muted" style="margin-bottom:0.8rem">4 cifras. Con él se entra al panel para aprobar tareas, dar bonos, cambiar el modo de la semana y hacer copias.</p>
        <div class="row">
          <input class="input" style="max-width:10rem" type="password" inputmode="numeric" maxlength="4" placeholder="PIN" data-setupf="pin" value="${esc(st.pin)}">
          <input class="input" style="max-width:10rem" type="password" inputmode="numeric" maxlength="4" placeholder="Repite el PIN" data-setupf="pin2" value="${esc(st.pin2)}">
        </div>
      </div>
      <div class="row">
        <button class="btn primary big" data-a="setupDone">Empezar</button>
        <span class="spacer"></span>
        <button class="btn ghost" data-a="import">${ICON.up} Restaurar una copia</button>
      </div>
    </div>`;
  }

  function viewHome() {
    const liga = S.week.mode === 'liga';
    const pend = pendingClaims().length + toDeliver().length;
    const overdue = backupOverdue();
    const profiles = S.members.map(m => {
      const wp = weekPts(m.id), pct = m.goal > 0 ? Math.round(wp * 100 / m.goal) : 0;
      const stat = liga ? `${wp} de ${m.goal} · ${pct} %` : `Hucha: ${hucha(m.id)} · semana ${wp}/${m.goal}`;
      return `<button class="profile" data-a="open" data-id="${m.id}">
        ${avatar(m)}<span class="pname">${esc(m.name)}</span>
        <span class="pstat">${esc(stat)}</span>${bar(pct)}</button>`;
    }).join('');
    return `<div class="home">
      <div class="topbar">
        <h1>Tareas en casa</h1>${modeBadge()}
        <span class="spacer"></span>
        ${deferredInstall ? `<button class="btn soft small" data-a="install">${ICON.down} Instalar app</button>` : ''}
        ${overdue ? `<button class="badge warn" style="border:0" data-a="adminTo" data-tab="copia">⚠ ${S.lastBackup ? `${daysSince(S.lastBackup)} días sin copia` : 'Sin copia de seguridad'}</button>` : ''}
        <button class="btn small" data-a="adminTo" data-tab="pendientes">${ICON.lock} Panel ${pend ? `<span class="badge count">${pend}</span>` : ''}</button>
      </div>
      <p class="home-sub">¿Quién eres? Toca tu cara.</p>
      <div class="profiles">${profiles}</div>
      <div class="home-bottom">
        ${liga ? `<div class="home-card"><h3>Clasificación de la Liga (por % de la meta de cada uno)</h3>${rankingHtml()}</div>` : ''}
        ${lastWeekHtml()}
      </div>
    </div>`;
  }

  function taskCard(it, m) {
    const s = stateOf(it, m), t = it.t, c = it.c;
    const p = c && c.pts != null ? c.pts : t.points;
    let stateLine = '', buttons = '';
    if (s === 'free') buttons = `<button class="btn primary small" data-a="claim" data-k="${esc(it.k)}">Me la pido</button><button class="btn ok small" data-a="finish" data-k="${esc(it.k)}">Ya la hice</button>`;
    else if (s === 'mine') buttons = `<button class="btn ok small" data-a="finish" data-k="${esc(it.k)}">Ya la hice</button><button class="btn ghost small" data-a="release" data-k="${esc(it.k)}">Soltar</button>`;
    else if (s === 'taken') stateLine = `<span class="task-state muted">La tiene ${esc(nameOf(c.by))}</span>`;
    else if (s === 'pending') stateLine = `<span class="task-state wait">⏳ Esperando aprobación${c.by !== m.id ? ` · ${esc(nameOf(c.by))}` : ''}</span>`;
    else stateLine = `<span class="task-state ok">✓ Hecha por ${c.by === m.id ? 'ti' : esc(nameOf(c.by))} · +${p}</span>`;
    const cls = s === 'mine' ? 'mine' : s === 'taken' ? 'other' : s;
    return `<div class="task ${cls}">
      <div class="task-head"><span class="task-emoji" aria-hidden="true">${esc(t.icon)}</span>
        <div><div class="task-title">${esc(t.title)}</div>
          <div class="task-meta">${s === 'free' && dueToday(t) ? '<span class="chip today">Toca hoy</span>' : ''}<span class="chip pts">+${p}</span><span class="chip">${REC_SHORT[t.rec]}</span>${daysText(t) ? `<span class="chip">${daysText(t)}</span>` : ''}
          ${t.approval ? '<span class="chip rev">Con revisión</span>' : ''}${t.assignee ? `<span class="chip asg">Para ${t.assignee === m.id ? 'ti' : esc(nameOf(t.assignee))}</span>` : ''}</div></div></div>
      ${stateLine}${buttons ? `<div class="row">${buttons}</div>` : ''}
    </div>`;
  }

  function memberSide(m, kid) {
    const wp = weekPts(m.id), pct = m.goal > 0 ? Math.round(wp * 100 / m.goal) : 0;
    const h = hucha(m.id), liga = S.week.mode === 'liga';
    const target = m.saving && rewardById(m.saving);
    const left = Math.max(0, m.goal - wp);
    let html = `<div class="panel"><h2>${liga ? 'Mi Liga esta semana' : 'Esta semana'}</h2>
      <div class="row" style="align-items:baseline;gap:0.4rem"><span class="bignum">${wp}</span><span class="muted" style="font-weight:800">de ${m.goal}</span></div>
      <div style="margin:0.6rem 0 0.4rem">${bar(pct, 'big')}</div>
      <p class="muted" style="font-weight:800">${left > 0 ? (kid ? `¡Te faltan ${left}!` : `Te faltan ${left} para tu meta (${pct} %)`) : (kid ? '¡Meta conseguida! 🎉' : `¡Meta conseguida! ${pct} % 🎉`)}</p></div>`;
    html += `<div class="panel"><h2>Mi hucha</h2>
      <div class="row" style="align-items:baseline;gap:0.4rem"><span class="bignum" style="${kid ? '' : 'color:var(--tienda)'}">${h}</span><span class="muted" style="font-weight:800">puntos</span></div>
      ${liga ? `<p class="muted small-text" style="margin-top:0.5rem;font-weight:700">Semana de Liga: los puntos van al marcador. Si llegas al 100 % de tu meta, ganas +${S.settings.ligaBonus} para la hucha.</p>` : ''}
      ${target ? `<div style="margin-top:0.8rem"><p class="small-text muted" style="font-weight:800;text-transform:uppercase;letter-spacing:0.05em">Ahorrando para</p>
        <p style="font-weight:900;font-size:1.1rem">${esc(target.icon)} ${esc(target.title)}</p>
        <div style="margin:0.4rem 0">${bar(Math.round(Math.max(0, h) * 100 / Math.max(1, target.cost)))}</div>
        <p class="small-text muted" style="font-weight:700">${Math.min(Math.max(h, 0), target.cost)} de ${target.cost} puntos</p></div>` : ''}
      <button class="btn ${ui.tab === 'tienda' ? 'soft' : 'primary'} ${kid ? 'big' : ''}" style="margin-top:0.9rem;width:100%" data-a="tab" data-tab="${ui.tab === 'tienda' ? 'tareas' : 'tienda'}">${ui.tab === 'tienda' ? 'Volver a las tareas' : '🎁 Ir a la tienda'}</button>
    </div>`;
    if (liga && !kid) html += `<div class="panel"><h2>Clasificación</h2>${rankingHtml(m.id)}</div>`;
    return html;
  }

  function viewMember() {
    const m = member(ui.memberId);
    if (!m) { ui.view = 'home'; return viewHome(); }
    const kid = !!m.simple;
    const body = ui.tab === 'tienda' ? (kid ? kidShop(m) : shop(m)) : (kid ? kidBoard(m) : board(m));
    return `<div class="member ${kid ? 'kid' : ''}">
      <div class="topbar">
        <button class="btn ${kid ? 'big' : ''}" data-a="home">${ICON.back} Salir</button>
        ${avatar(m)}<h1>¡Hola, ${esc(m.name)}!</h1>
        ${kid ? '' : modeBadge()}
        <span class="spacer"></span>
        ${kid ? `<span class="muted" style="font-weight:800;font-size:1.1rem">${ui.tab === 'tienda' ? 'Toca un premio' : 'Toca una tarea'}</span>` : `<div class="seg" role="tablist"><button class="${ui.tab === 'tareas' ? 'on' : ''}" data-a="tab" data-tab="tareas">Tareas</button><button class="${ui.tab === 'tienda' ? 'on' : ''}" data-a="tab" data-tab="tienda">Tienda</button></div>`}
      </div>
      <div class="member-body">
        <div class="board" data-scroll="board">${body}</div>
        <div class="side" data-scroll="side">${memberSide(m, kid)}</div>
      </div>
    </div>`;
  }

  function board(m) {
    const items = itemsFor(m).map(it => ({ it, s: stateOf(it, m) }));
    const rank = x => dueToday(x.it.t) ? 0 : onToday(x.it.t) ? 1 : 2;
    const byRank = (a, b) => rank(a) - rank(b) || b.it.t.points - a.it.t.points;
    const mineIt = items.filter(x => x.s === 'mine' || (x.s === 'pending' && x.it.c.by === m.id) || (x.s === 'free' && x.it.t.assignee === m.id)).sort(byRank);
    const freeAll = items.filter(x => x.s === 'free' && x.it.t.assignee !== m.id);
    const today = freeAll.filter(x => dueToday(x.it.t)).sort(byRank);
    const anyday = freeAll.filter(x => !dueToday(x.it.t) && onToday(x.it.t)).sort(byRank);
    const later = freeAll.filter(x => !onToday(x.it.t)).sort(byRank);
    const others = items.filter(x => x.s === 'taken' || (x.s === 'pending' && x.it.c.by !== m.id));
    const done = items.filter(x => x.s === 'done');
    const sec = (title, sub, list, empty, cls = '') => `<h2 class="section-title">${title} ${sub ? `<span class="muted">${sub}</span>` : ''}</h2>
      ${list.length ? `<div class="tasks ${cls}">${list.map(x => taskCard(x.it, m)).join('')}</div>` : (empty ? `<p class="empty">${empty}</p>` : '')}`;
    const dayName = WEEKDAY_NAMES[todayNum() - 1];
    return sec('Mis tareas', mineIt.length ? `(${mineIt.length})` : '', mineIt, 'Todavía no te has pedido ninguna. Elige alguna del tablón 👇')
      + sec(`🔥 Tocan hoy, ${dayName}`, today.length ? '¡Pídetelas antes que otro!' : '', today, 'Las de hoy ya están cogidas o hechas. ¡Bien!')
      + sec('Cuando quieras', 'Libres, cualquier día', anyday, '')
      + (others.length ? sec('Cogidas por otros', '', others, '') : '')
      + (done.length ? sec('Hechas', 'hoy o esta semana', done, '') : '')
      + (later.length ? sec('Otros días', 'Hoy no tocan', later, '', 'later') : '');
  }


  function shop(m) {
    const h = hucha(m.id);
    const rewards = S.rewards.filter(r => r.active).sort((a, b) => a.cost - b.cost);
    const mine = S.redemptions.filter(r => r.member === m.id).sort((a, b) => b.at - a.at).slice(0, 8);
    return `<h2 class="section-title">Tienda de premios <span class="muted">Tienes ${h} puntos en la hucha</span></h2>
      ${rewards.length ? `<div class="rewards">${rewards.map(r => `
        <div class="reward ${m.saving === r.id ? 'target' : ''}">
          <span class="remoji" aria-hidden="true">${esc(r.icon)}</span>
          <span class="rtitle">${esc(r.title)}</span>
          <span class="rcost">${r.cost} puntos</span>
          <div class="row">
            <button class="btn primary small" data-a="redeem" data-id="${r.id}" ${h < r.cost ? 'disabled' : ''}>Canjear</button>
            ${h < r.cost ? `<button class="btn ghost small" data-a="saveFor" data-id="${r.id}">${m.saving === r.id ? '✓ Ahorrando' : 'Ahorrar para esto'}</button>` : ''}
          </div>
          ${h < r.cost ? `<span class="small-text muted" style="font-weight:700">Te faltan ${r.cost - h}</span>` : ''}
        </div>`).join('')}</div>` : '<p class="empty">Todavía no hay premios en la tienda.</p>'}
      ${mine.length ? `<h2 class="section-title">Mis canjes</h2><div class="list">${mine.map(r => `
        <div class="item"><span class="iemoji">${esc(r.icon)}</span><div><div class="ititle">${esc(r.title)}</div><div class="isub">${when(r.at)} · ${r.cost} puntos</div></div>
        <span class="spacer"></span>${r.refunded ? '<span class="badge warn">Devuelto</span>' : r.delivered ? '<span class="badge tienda">✓ Entregado</span>' : '<span class="badge warn">Por entregar</span>'}</div>`).join('')}</div>` : ''}`;
  }

  function kidBoard(m) {
    const items = itemsFor(m).map(it => ({ it, s: stateOf(it, m) }))
      .filter(x => !(x.s === 'done' && x.it.c.by !== m.id))
      .filter(x => onToday(x.it.t) || x.s !== 'free');
    const order = { mine: 0, free: 1, pending: 2, done: 3, taken: 4 };
    items.sort((a, b) => order[a.s] - order[b.s] || (dueToday(b.it.t) - dueToday(a.it.t)));
    if (!items.length) return '<p class="empty" style="font-size:1.4rem">Ahora no hay tareas para ti. 🌈</p>';
    return `<div class="task-grid">${items.map(({ it, s }) => {
      const c = it.c, p = c && c.pts != null ? c.pts : it.t.points;
      const st = s === 'pending' && c.by !== m.id ? 'taken' : s;
      const label = { free: `+${p} puntos`, mine: '¡Es tuya! Toca cuando acabes', pending: 'Esperando a que la miren', done: `¡Hecho! +${p}`, taken: `La tiene ${esc(nameOf(c && c.by))}` }[st];
      const cls = st === 'taken' ? 'other' : st;
      return `<button class="kid-card ${cls}" ${s === 'free' || s === 'mine' ? `data-a="kidTask" data-k="${esc(it.k)}"` : ''}>
        <span class="kemoji" aria-hidden="true">${esc(it.t.icon)}</span><span class="klabel">${esc(it.t.title)}</span><span class="kstate">${label}</span></button>`;
    }).join('')}</div>`;
  }

  function kidShop(m) {
    const h = hucha(m.id);
    const rewards = S.rewards.filter(r => r.active).sort((a, b) => a.cost - b.cost);
    const pend = S.redemptions.filter(r => r.member === m.id && !r.delivered && !r.refunded);
    return `${pend.length ? `<div class="callout info" style="font-size:1.1rem">🎁 Premios que te van a dar: ${pend.map(r => esc(r.title)).join(', ')}</div>` : ''}
      <div class="task-grid">${rewards.map(r => `
      <button class="kid-card ${m.saving === r.id ? 'mine' : ''} ${h >= r.cost ? 'done' : ''}" data-a="kidReward" data-id="${r.id}">
        <span class="kemoji" aria-hidden="true">${esc(r.icon)}</span><span class="klabel">${esc(r.title)}</span>
        <span class="kstate">${h >= r.cost ? `¡Puedes! ${r.cost} puntos` : `${r.cost} puntos · te faltan ${r.cost - h}`}</span></button>`).join('')}</div>`;
  }

  /* ---------- panel de control ---------- */
  function viewAdmin() {
    const np = pendingClaims().length, nd = toDeliver().length;
    const tabs = [
      ['pendientes', 'Por aprobar', np], ['bonos', 'Dar bonos', 0], ['entregas', 'Premios por entregar', nd], ['semana', 'Semana y modo', 0],
      ['tareas', 'Tablón de tareas', 0], ['premios', 'Premios', 0], ['familia', 'Familia y metas', 0], ['historial', 'Historial', 0], ['copia', 'Copia de seguridad', backupOverdue() ? '!' : 0]
    ];
    const body = {
      pendientes: adminPending, bonos: adminBonus, entregas: adminDeliver, semana: adminWeek, tareas: adminTasks,
      premios: adminRewards, familia: adminFamily, historial: adminHistory, copia: adminBackup
    }[ui.adminTab] || adminPending;
    return `<div class="admin">
      <nav class="admin-nav">
        <h1>Panel de control</h1>
        ${tabs.map(([k, l, n]) => `<button class="nav-btn ${ui.adminTab === k ? 'active' : ''}" data-a="adminTab" data-tab="${k}">${l}${n ? `<span class="badge count">${n}</span>` : ''}</button>`).join('')}
        <span class="spacer"></span>
        <button class="nav-btn" data-a="home">${ICON.lock} Cerrar panel</button>
      </nav>
      <main class="admin-main" data-scroll="admin">${body()}</main>
    </div>`;
  }

  function adminPending() {
    const list = pendingClaims();
    return `<h2>Por aprobar</h2><p class="lead">Tareas marcadas como hechas que necesitan tu visto bueno antes de sumar.</p>
      ${list.length ? `<div class="row" style="margin-bottom:0.8rem"><button class="btn ok" data-a="approveAll">Aprobar todas (${list.length})</button></div>
      <div class="list">${list.map(([k, c]) => `<div class="item">
        <span class="iemoji">${esc(c.icon)}</span>
        <div><div class="ititle">${esc(c.title)}</div><div class="isub">${esc(nameOf(c.by))} · ${when(c.at)} · +${c.pts}</div></div>
        <span class="spacer"></span>
        <button class="btn danger small" data-a="reject" data-k="${esc(k)}">No está bien hecha</button>
        <button class="btn ok small" data-a="approve" data-k="${esc(k)}">Aprobar</button></div>`).join('')}</div>`
      : '<div class="callout ok">No hay nada pendiente. 👍</div>'}`;
  }

  function adminBonus() {
    const b = ui.bonus || (ui.bonus = { member: null, amount: 10, reason: '' });
    const reasons = ['Ayudó sin que se lo pidieran', 'Resolvió un imprevisto', 'Echó un cable extra', 'Muy buena actitud'];
    return `<h2>Dar bonos</h2><p class="lead">Puntos extra por iniciativa. ${S.week.mode === 'liga' ? 'Esta semana es de Liga: el bono suma al marcador.' : 'Esta semana es de Tienda: el bono va a la hucha.'} Usa un número negativo para corregir un error.</p>
      <div class="field"><span class="label">¿Para quién?</span><div class="row">${S.members.map(m => `<button class="btn ${b.member === m.id ? 'primary' : ''}" data-a="bonusMember" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div></div>
      <div class="field"><span class="label">¿Cuántos puntos?</span><div class="row">
        ${[5, 10, 15, 20].map(v => `<button class="btn small ${b.amount === v ? 'primary' : ''}" data-a="bonusAmt" data-v="${v}">+${v}</button>`).join('')}
        <input class="input" style="max-width:7rem" type="number" inputmode="numeric" value="${b.amount}" data-bonus="amount" aria-label="Otra cantidad"></div></div>
      <div class="field"><span class="label">¿Por qué? (opcional)</span>
        <div class="row" style="margin-bottom:0.4rem">${reasons.map(r => `<button class="btn soft small" data-a="bonusReason" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div>
        <input class="input" maxlength="60" value="${esc(b.reason)}" data-bonus="reason" placeholder="Motivo"></div>
      <button class="btn primary big" data-a="bonusGive" ${b.member ? '' : 'disabled'}>Dar el bono</button>`;
  }

  function adminDeliver() {
    const list = toDeliver();
    const done = S.redemptions.filter(r => r.delivered || r.refunded).sort((a, b) => b.at - a.at).slice(0, 15);
    return `<h2>Premios por entregar</h2><p class="lead">Premios que alguien ha canjeado en la tienda. Márcalos cuando los hayas dado.</p>
      ${list.length ? `<div class="list">${list.map(r => `<div class="item"><span class="iemoji">${esc(r.icon)}</span>
        <div><div class="ititle">${esc(r.title)}</div><div class="isub">${esc(nameOf(r.member))} · ${when(r.at)} · ${r.cost} puntos</div></div><span class="spacer"></span>
        <button class="btn danger small" data-a="refund" data-id="${r.id}">Devolver puntos</button>
        <button class="btn ok small" data-a="deliver" data-id="${r.id}">Entregado</button></div>`).join('')}</div>` : '<div class="callout ok">No hay premios pendientes.</div>'}
      ${done.length ? `<h2 class="section-title" style="margin-top:1.4rem">Últimos entregados</h2><div class="list">${done.map(r => `<div class="item"><span class="iemoji">${esc(r.icon)}</span><div><div class="ititle">${esc(r.title)}</div><div class="isub">${esc(nameOf(r.member))} · ${when(r.at)}</div></div><span class="spacer"></span>${r.refunded ? '<span class="badge warn">Devuelto</span>' : '<span class="badge tienda">Entregado</span>'}</div>`).join('')}</div>` : ''}`;
  }

  function adminWeek() {
    const st = standings();
    const modeTxt = m => m === 'liga' ? 'Liga' : 'Tienda';
    return `<h2>Semana y modo</h2><p class="lead">La semana va de lunes a domingo y se cierra sola el domingo a medianoche.</p>
      <div class="callout ${S.week.mode === 'liga' ? 'warn' : 'info'}">Esta semana (${weekLabel(S.week.key)}) es de <b>${modeTxt(S.week.mode)}</b>.</div>
      <table class="tbl" style="margin-bottom:1.4rem"><thead><tr><th>Quién</th><th class="num">Puntos semana</th><th class="num">Meta</th><th class="num">%</th><th class="num">Hucha</th></tr></thead>
      <tbody>${st.map(r => `<tr><td>${esc(r.m.name)}</td><td class="num">${r.pts}</td><td class="num">${r.m.goal}</td><td class="num">${r.pct} %</td><td class="num">${hucha(r.m.id)}</td></tr>`).join('')}</tbody></table>
      <div class="panel" style="margin-bottom:1rem">
        <h2>Modo de la semana que viene</h2>
        <div class="seg" style="margin-bottom:0.8rem"><button class="${S.nextMode === 'tienda' ? 'on' : ''}" data-a="nextMode" data-v="tienda">🐷 Tienda</button><button class="${S.nextMode === 'liga' ? 'on' : ''}" data-a="nextMode" data-v="liga">🏆 Liga</button></div>
        <p class="muted" style="font-weight:600">${S.nextMode === 'liga'
          ? `<b>Liga:</b> marcador a cero el lunes. Gana quien llegue más lejos en <b>su</b> meta (en %). Quien llegue al 100 % gana +${S.settings.ligaBonus} para la hucha. Los puntos de tareas de esa semana van al marcador, no a la hucha.`
          : '<b>Tienda:</b> los puntos de cada tarea van a la hucha de cada uno, que no caduca, y se canjean por premios.'}</p>
        <div class="field" style="margin-top:0.9rem"><span class="label">Premio para la hucha al llegar al 100 % en la Liga</span>
          <div class="stepper"><button class="btn small" data-a="ligaBonus" data-d="-5">−5</button><input class="input" value="${S.settings.ligaBonus}" readonly aria-label="Premio Liga"><button class="btn small" data-a="ligaBonus" data-d="5">+5</button></div></div>
      </div>
      <div class="row" style="margin-bottom:1.6rem"><button class="btn ghost small" data-a="switchNow">Cambiar el modo de esta semana ya (no recomendado)</button></div>
      ${S.history.length ? `<h2 class="section-title">Semanas anteriores</h2>
      <table class="tbl"><thead><tr><th>Semana</th><th>Modo</th><th>Resultado</th></tr></thead><tbody>
      ${S.history.slice(0, 12).map(h => `<tr><td>${weekLabel(h.week)}</td><td>${modeTxt(h.mode)}</td><td>${h.results.map(r => `${esc(r.name)} ${r.pts} (${r.pct} %)`).join(' · ')}${h.winners && h.winners.length ? ` — 🏆 ${esc(h.winners.map(nameOf).join(', '))}` : ''}</td></tr>`).join('')}
      </tbody></table>` : ''}`;
  }

  function taskSub(t) {
    const bits = [`${t.points} pts`, WHO[t.who], REC_SHORT[t.rec]];
    if (daysText(t)) bits.push(daysText(t).toLowerCase());
    if (t.everyDay && t.rec !== 'diaria') bits.push('toca a diario');
    if (t.perPerson) bits.push('cada uno la suya');
    if (t.approval) bits.push('con revisión');
    if (t.assignee) bits.push(`solo ${nameOf(t.assignee)}`);
    return bits.join(' · ');
  }
  function adminTasks() {
    const list = [...S.tasks].sort((a, b) => (b.active - a.active) || a.title.localeCompare(b.title, 'es'));
    return `<h2>Tablón de tareas</h2><p class="lead">Las tareas que aparecen en el tablón. Cada uno se pide las que quiere; tú decides cuánto vale cada una y quién puede hacerla.</p>
      <div class="row" style="margin-bottom:0.9rem"><button class="btn primary" data-a="taskNew">${ICON.plus} Nueva tarea</button><button class="btn soft" data-a="taskBase">Recuperar tareas de base que falten</button></div>
      <div class="list">${list.map(t => `<div class="item ${t.active ? '' : 'inactive'}"><span class="iemoji">${esc(t.icon)}</span>
        <div><div class="ititle">${esc(t.title)}${t.active ? '' : ' (desactivada)'}</div><div class="isub">${esc(taskSub(t))}</div></div><span class="spacer"></span>
        <button class="btn small" data-a="taskEdit" data-id="${t.id}">Editar</button></div>`).join('')}</div>`;
  }
  function adminRewards() {
    const list = [...S.rewards].sort((a, b) => (b.active - a.active) || a.cost - b.cost);
    return `<h2>Premios</h2><p class="lead">Lo que se puede conseguir con los puntos de la hucha. Mezcla cosas sin coste (elegir plan, librarse de una tarea) con algún capricho.</p>
      <div class="row" style="margin-bottom:0.9rem"><button class="btn primary" data-a="rewardNew">${ICON.plus} Nuevo premio</button></div>
      <div class="list">${list.map(r => `<div class="item ${r.active ? '' : 'inactive'}"><span class="iemoji">${esc(r.icon)}</span>
        <div><div class="ititle">${esc(r.title)}${r.active ? '' : ' (oculto)'}</div><div class="isub">${r.cost} puntos</div></div><span class="spacer"></span>
        <button class="btn small" data-a="rewardEdit" data-id="${r.id}">Editar</button></div>`).join('')}</div>`;
  }
  function adminFamily() {
    return `<h2>Familia y metas</h2><p class="lead">La meta semanal es lo que se espera de cada uno; en la Liga se compite por el % de la meta propia.</p>
      <div class="list" style="margin-bottom:0.9rem">${S.members.map(m => `<div class="item">${avatar(m)}
        <div><div class="ititle">${esc(m.name)}</div><div class="isub">Meta ${m.goal} pts/semana · ${m.simple ? 'pantalla sencilla (peque)' : 'pantalla normal'} · hucha ${hucha(m.id)}</div></div><span class="spacer"></span>
        <button class="btn small" data-a="memberEdit" data-id="${m.id}">Editar</button></div>`).join('')}</div>
      <div class="row"><button class="btn soft" data-a="memberNew">${ICON.plus} Añadir persona</button><button class="btn soft" data-a="pinChange">${ICON.lock} Cambiar el PIN</button></div>`;
  }
  function adminHistory() {
    const rows = [
      ...S.ledger.map(e => ({ at: e.at, who: e.member, what: `${e.icon || ''} ${e.title}`, pts: e.pts, where: e.bucket === 'hucha' ? 'Hucha' : 'Liga', id: e.id, type: 'l' })),
      ...S.redemptions.map(r => ({ at: r.at, who: r.member, what: `${r.icon} Canje: ${r.title}`, pts: r.refunded ? 0 : -r.cost, where: r.refunded ? 'Devuelto' : 'Hucha', type: 'r' }))
    ].sort((a, b) => b.at - a.at).slice(0, 150);
    return `<h2>Historial</h2><p class="lead">Los últimos movimientos de puntos. Si algo se marcó por error, puedes deshacerlo: la tarea vuelve al tablón.</p>
      ${rows.length ? `<table class="tbl"><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th class="num">Puntos</th><th>Dónde</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${when(r.at)}</td><td>${esc(nameOf(r.who))}</td><td>${esc(r.what)}</td><td class="num">${r.pts > 0 ? '+' : ''}${r.pts}</td><td>${r.where}</td>
        <td>${r.type === 'l' ? `<button class="btn ghost small" data-a="undo" data-id="${r.id}">Deshacer</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="callout info">Todavía no hay movimientos.</div>'}`;
  }
  function adminBackup() {
    const d = daysSince(S.lastBackup);
    const snaps = getSnaps();
    return `<h2>Copia de seguridad</h2>
      <p class="lead">Los datos viven solo en esta tablet. Si se borran los datos de Chrome, se desinstala la app o se rompe la tablet, se pierden. La copia es un archivo pequeño que puedes guardar en Drive, mandarte por WhatsApp o al correo.</p>
      ${S.lastBackup ? `<div class="callout ${d >= BACKUP_DAYS ? 'warn' : 'ok'}">Última copia: ${when(S.lastBackup)}${d >= 1 ? ` (hace ${d} ${d === 1 ? 'día' : 'días'})` : ''}.${d >= BACKUP_DAYS ? ' Toca hacer una.' : ''}</div>` : '<div class="callout warn">Todavía no has hecho ninguna copia.</div>'}
      <div class="row" style="margin-bottom:1.6rem">
        ${canShareFiles() ? `<button class="btn primary big" data-a="share">${ICON.share} Enviar copia (Drive, WhatsApp, correo…)</button>` : ''}
        <button class="btn ${canShareFiles() ? '' : 'primary'} big" data-a="download">${ICON.down} Descargar copia</button>
      </div>
      <div class="panel" style="margin-bottom:1rem"><h2>Restaurar</h2>
        <p class="muted" style="margin-bottom:0.8rem;font-weight:600">Para pasar los datos a otra tablet, o recuperar los de un día concreto: elige el archivo de copia.</p>
        <button class="btn soft" data-a="import">${ICON.up} Restaurar desde un archivo</button></div>
      <div class="panel" style="margin-bottom:1rem"><h2>Copias automáticas dentro de la tablet</h2>
        <p class="muted" style="margin-bottom:0.8rem;font-weight:600">La app guarda sola una copia al día de los últimos 10 días. Sirven si algo sale mal, pero se pierden si se borra la app: no sustituyen a la copia de arriba.</p>
        ${snaps.length ? `<div class="list">${snaps.map((s, i) => `<div class="item"><div><div class="ititle">${when(s.at)}</div>${s.note ? `<div class="isub">${esc(s.note)}</div>` : ''}</div><span class="spacer"></span><button class="btn small" data-a="snapRestore" data-i="${i}">Volver a este punto</button></div>`).join('')}</div>` : '<p class="muted">Aún no hay.</p>'}
      </div>
      <div class="panel"><h2>Empezar de cero</h2><p class="muted" style="margin-bottom:0.8rem;font-weight:600">Borra todos los datos de esta tablet. Haz una copia antes.</p>
        <button class="btn danger" data-a="wipe">Borrar todo</button></div>
      <p class="muted small-text" style="margin-top:1.2rem">Tareas en casa · versión ${VERSION}</p>`;
  }

  /* ---------- modales ---------- */
  function viewModal() {
    const md = ui.modal;
    if (!md) return '';
    let inner = '';
    if (md.type === 'pin') {
      inner = `<div class="modal" style="width:auto;text-align:center"><h2>${ICON.lock} Panel de control</h2><p class="muted">Introduce el PIN</p>
        <div class="pin-dots ${md.shake ? 'shake' : ''}">${[0, 1, 2, 3].map(i => `<span class="${md.val.length > i ? 'on' : ''}"></span>`).join('')}</div>
        <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-a="pinKey" data-v="${n}">${n}</button>`).join('')}
        <button data-a="closeModal" style="font-size:1rem">Cancelar</button><button data-a="pinKey" data-v="0">0</button><button data-a="pinDel" aria-label="Borrar">⌫</button></div></div>`;
    } else if (md.type === 'confirm') {
      inner = `<div class="modal"><h2>${esc(md.title)}</h2><p style="font-weight:600;line-height:1.45">${esc(md.text)}</p>
        <div class="actions"><button class="btn ghost" data-a="closeModal">Cancelar</button><button class="btn ${md.danger ? 'danger' : 'primary'}" data-a="confirmOk">${esc(md.ok)}</button></div></div>`;
    } else if (md.type === 'task') inner = taskEditor(md);
    else if (md.type === 'reward') inner = rewardEditor(md);
    else if (md.type === 'member') inner = memberEditor(md);
    else if (md.type === 'pinChange') {
      inner = `<div class="modal"><h2>Cambiar el PIN</h2>
        <div class="field"><label for="pa">PIN nuevo (4 cifras)</label><input id="pa" class="input" type="password" inputmode="numeric" maxlength="4" data-f="pin"></div>
        <div class="field"><label for="pb">Repite el PIN</label><input id="pb" class="input" type="password" inputmode="numeric" maxlength="4" data-f="pin2"></div>
        <div class="actions"><button class="btn ghost" data-a="closeModal">Cancelar</button><button class="btn primary" data-a="pinSave">Guardar</button></div></div>`;
    } else if (md.type === 'kidTask') {
      const m = member(ui.memberId), it = itemsFor(m).find(x => x.k === md.k);
      if (!it) { ui.modal = null; return ''; }
      const s = stateOf(it, m);
      inner = `<div class="modal kid-modal"><div class="kemoji">${esc(it.t.icon)}</div><h2>${esc(it.t.title)}</h2>
        <p style="font-size:1.3rem;font-weight:800" class="muted">+${it.t.points} puntos</p>
        <div class="actions">
          ${s === 'free' ? `<button class="btn primary big" data-a="claim" data-k="${esc(md.k)}">✋ ¡Me la pido!</button>` : `<button class="btn ghost big" data-a="release" data-k="${esc(md.k)}">Soltar</button>`}
          <button class="btn ok big" data-a="finish" data-k="${esc(md.k)}">✅ ¡Ya la hice!</button>
        </div>
        <button class="btn ghost" style="margin-top:1rem" data-a="closeModal">Cerrar</button></div>`;
    } else if (md.type === 'kidReward') {
      const m = member(ui.memberId), r = rewardById(md.id), h = hucha(m.id);
      inner = `<div class="modal kid-modal"><div class="kemoji">${esc(r.icon)}</div><h2>${esc(r.title)}</h2>
        <p style="font-size:1.3rem;font-weight:800" class="muted">Cuesta ${r.cost} puntos. Tienes ${h}.</p>
        <div class="actions">${h >= r.cost ? `<button class="btn ok big" data-a="redeemDo" data-id="${r.id}">🎁 ¡Lo quiero!</button>` : `<button class="btn primary big" data-a="saveFor" data-id="${r.id}">🐷 Ahorrar para esto</button>`}</div>
        <button class="btn ghost" style="margin-top:1rem" data-a="closeModal">Cerrar</button></div>`;
    }
    return `<div class="overlay" data-a="overlay">${inner}</div>`;
  }

  const seg = (field, value, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(value) === String(v) ? 'on' : ''}" data-a="set" data-f="${field}" data-v="${esc(v)}">${l}</button>`).join('')}</div>`;
  const emojiPick = (field, value, list) => `<div class="emoji-grid">${list.map(e => `<button class="${value === e ? 'on' : ''}" data-a="set" data-f="${field}" data-v="${e}">${e}</button>`).join('')}</div>`;

  function taskEditor(md) {
    const d = md.draft;
    return `<div class="modal"><h2>${md.isNew ? 'Nueva tarea' : 'Editar tarea'}</h2>
      <div class="field"><label for="tt">Nombre</label><input id="tt" class="input" maxlength="40" value="${esc(d.title)}" data-f="title" placeholder="Ej.: Sacar la basura"></div>
      <div class="field"><span class="label">Dibujo</span>${emojiPick('icon', d.icon, TASK_EMOJIS)}</div>
      <div class="field"><span class="label">Puntos</span><div class="stepper"><button class="btn small" data-a="step" data-f="points" data-d="-5">−5</button><button class="btn small" data-a="step" data-f="points" data-d="-1">−1</button><input class="input" type="number" inputmode="numeric" value="${d.points}" data-f="points" data-num="1"><button class="btn small" data-a="step" data-f="points" data-d="1">+1</button><button class="btn small" data-a="step" data-f="points" data-d="5">+5</button></div></div>
      <div class="field"><span class="label">¿Quién puede hacerla?</span>${seg('who', d.who, [['todos', 'Todos'], ['mayores', 'Mayores'], ['peques', 'Solo peques']])}</div>
      <div class="field"><span class="label">¿Cada cuánto?</span>${seg('rec', d.rec, Object.entries(REC))}</div>
      <div class="field"><span class="label">¿Qué días toca?</span>
        <div class="row"><div class="seg">${WEEKDAYS.map((l, i) => `<button class="${!d.days || !d.days.length || d.days.includes(i + 1) ? 'on' : ''}" data-a="dayToggle" data-v="${i + 1}" aria-label="${WEEKDAY_NAMES[i]}">${l}</button>`).join('')}</div>
        <button class="btn ghost small" data-a="dayPreset" data-v="all">Todos</button><button class="btn ghost small" data-a="dayPreset" data-v="lab">Lun–Vie</button><button class="btn ghost small" data-a="dayPreset" data-v="fin">Fin de semana</button></div>
        <span class="muted small-text">Los días que toca sale arriba con la etiqueta «Toca hoy». Los demás días aparece al final, en «Otros días».</span></div>
      ${d.rec !== 'diaria' ? `<label class="toggle"><input type="checkbox" data-f="everyDay" ${d.everyDay ? 'checked' : ''}> Hay que hacerla todos los días que toca (sale arriba con «Toca hoy»)</label>` : ''}
      ${d.rec !== 'varias' ? `<label class="toggle"><input type="checkbox" data-f="perPerson" ${d.perPerson ? 'checked' : ''}> Cada uno la suya (p. ej. «hacer la cama»: cada persona puede hacerla y sumar)</label>` : ''}
      <label class="toggle"><input type="checkbox" data-f="approval" ${d.approval ? 'checked' : ''}> Necesita tu aprobación antes de sumar puntos</label>
      <div class="field" style="margin-top:0.6rem"><label for="ta">Asignar a alguien (opcional)</label>
        <select id="ta" class="input" data-f="assignee"><option value="">Nadie: libre en el tablón</option>${S.members.map(m => `<option value="${m.id}" ${d.assignee === m.id ? 'selected' : ''}>Solo ${esc(m.name)}</option>`).join('')}</select></div>
      <label class="toggle"><input type="checkbox" data-f="active" ${d.active ? 'checked' : ''}> Activa (se ve en el tablón)</label>
      <div class="actions">${md.isNew ? '' : '<button class="btn danger" data-a="taskDelete">Borrar</button><span class="spacer"></span>'}
        <button class="btn ghost" data-a="closeModal">Cancelar</button><button class="btn primary" data-a="taskSave">Guardar</button></div></div>`;
  }
  function rewardEditor(md) {
    const d = md.draft;
    return `<div class="modal"><h2>${md.isNew ? 'Nuevo premio' : 'Editar premio'}</h2>
      <div class="field"><label for="rt">Nombre</label><input id="rt" class="input" maxlength="40" value="${esc(d.title)}" data-f="title" placeholder="Ej.: Elegir la cena"></div>
      <div class="field"><span class="label">Dibujo</span>${emojiPick('icon', d.icon, REWARD_EMOJIS)}</div>
      <div class="field"><span class="label">Coste en puntos</span><div class="stepper"><button class="btn small" data-a="step" data-f="cost" data-d="-10">−10</button><button class="btn small" data-a="step" data-f="cost" data-d="-5">−5</button><input class="input" type="number" inputmode="numeric" value="${d.cost}" data-f="cost" data-num="1"><button class="btn small" data-a="step" data-f="cost" data-d="5">+5</button><button class="btn small" data-a="step" data-f="cost" data-d="10">+10</button></div></div>
      <label class="toggle"><input type="checkbox" data-f="active" ${d.active ? 'checked' : ''}> Visible en la tienda</label>
      <div class="actions">${md.isNew ? '' : '<button class="btn danger" data-a="rewardDelete">Borrar</button><span class="spacer"></span>'}
        <button class="btn ghost" data-a="closeModal">Cancelar</button><button class="btn primary" data-a="rewardSave">Guardar</button></div></div>`;
  }
  function memberEditor(md) {
    const d = md.draft;
    return `<div class="modal"><h2>${md.isNew ? 'Añadir persona' : `Editar a ${esc(d.name)}`}</h2>
      <div class="field"><label for="mn">Nombre</label><input id="mn" class="input" maxlength="20" value="${esc(d.name)}" data-f="name"></div>
      <div class="field"><span class="label">Color</span><div class="row">${COLORS.map(c => `<button class="color-dot ${d.color === c ? 'on' : ''}" style="background:${c}" data-a="set" data-f="color" data-v="${c}" aria-label="Color"></button>`).join('')}</div></div>
      <div class="field"><span class="label">Meta semanal (puntos)</span><div class="stepper"><button class="btn small" data-a="step" data-f="goal" data-d="-10">−10</button><input class="input" type="number" inputmode="numeric" value="${d.goal}" data-f="goal" data-num="1"><button class="btn small" data-a="step" data-f="goal" data-d="10">+10</button></div></div>
      <label class="toggle"><input type="checkbox" data-f="simple" ${d.simple ? 'checked' : ''}> Pantalla sencilla con dibujos grandes (peque)</label>
      <div class="actions">${md.isNew ? '' : '<button class="btn danger" data-a="memberDelete">Quitar de la familia</button><span class="spacer"></span>'}
        <button class="btn ghost" data-a="closeModal">Cancelar</button><button class="btn primary" data-a="memberSave">Guardar</button></div></div>`;
  }

  /* ================= render ================= */
  function render() {
    const app = document.getElementById('app');
    app.querySelectorAll('[data-scroll]').forEach(el => { ui.scroll[ui.view + ':' + el.dataset.scroll] = el.scrollTop; });
    let html;
    if (!S) html = viewSetup();
    else if (ui.view === 'member') html = viewMember();
    else if (ui.view === 'admin' && ui.admin) html = viewAdmin();
    else { ui.view = 'home'; html = viewHome(); }
    app.innerHTML = html + (S || ui.modal ? viewModal() : '');
    app.querySelectorAll('[data-scroll]').forEach(el => { const v = ui.scroll[ui.view + ':' + el.dataset.scroll]; if (v) el.scrollTop = v; });
  }

  function toast(text, small) {
    const el = document.createElement('div');
    el.className = 'toast' + (small ? ' small' : '');
    el.innerHTML = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), small ? 2700 : 2000);
  }
  function confirmBox(title, text, ok, onOk, danger) {
    ui.modal = { type: 'confirm', title, text, ok, onOk, danger };
    render();
  }
  function goHome() { ui.view = 'home'; ui.memberId = null; ui.modal = null; ui.admin = false; ui.tab = 'tareas'; ui.scroll = {}; render(); }

  /* ================= acciones ================= */
  const A = {
    // configuración inicial
    setupColor(d) { const r = ui.setup.rows[d.i]; r.color = COLORS[(COLORS.indexOf(r.color) + 1) % COLORS.length]; render(); },
    setupAdd() { ui.setup.rows.push({ name: '', goal: 150, simple: false, color: COLORS[ui.setup.rows.length % COLORS.length] }); render(); },
    setupDel(d) { if (ui.setup.rows.length > 1) ui.setup.rows.splice(+d.i, 1); render(); },
    setupDone() {
      const st = ui.setup;
      const rows = st.rows.filter(r => r.name.trim());
      if (!rows.length) return toast('Escribe al menos un nombre', true);
      if (!/^\d{4}$/.test(st.pin)) return toast('El PIN tiene que tener 4 cifras', true);
      if (st.pin !== st.pin2) return toast('Los dos PIN no coinciden', true);
      const members = rows.map(r => ({ id: uid(), name: r.name.trim(), color: r.color, goal: clampInt(r.goal, 0, 5000), simple: !!r.simple, saving: null }));
      S = newState(members, st.pin);
      ui.setup = null; save(); dailySnapshot();
      toast('¡Listo! Ya podéis empezar', true);
      render();
    },
    import() { const f = document.getElementById('fileImport'); f.value = ''; f.click(); },

    // navegación
    open(d) { ui.view = 'member'; ui.memberId = d.id; ui.tab = 'tareas'; ui.scroll = {}; render(); },
    home() { goHome(); },
    tab(d) { ui.tab = d.tab; render(); },
    install() { if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.finally(() => { deferredInstall = null; render(); }); } },
    adminTo(d) {
      ui.adminTab = d.tab;
      if (ui.admin) { ui.view = 'admin'; render(); return; }
      ui.modal = { type: 'pin', val: '' }; render();
    },
    pinKey(d) {
      const md = ui.modal; if (md.val.length >= 4) return;
      md.val += d.v; md.shake = false;
      if (md.val.length === 4) {
        if (md.val === S.pin) { ui.modal = null; ui.admin = true; ui.view = 'admin'; ui.scroll = {}; }
        else { md.val = ''; md.shake = true; }
      }
      render();
    },
    pinDel() { ui.modal.val = ui.modal.val.slice(0, -1); render(); },
    closeModal() { ui.modal = null; render(); },
    overlay(d, el, e) { if (e.target === el && ui.modal && ui.modal.type !== 'pin') { ui.modal = null; render(); } },
    confirmOk() { const fn = ui.modal.onOk; ui.modal = null; fn(); render(); },

    // tareas
    claim(d) { const m = member(ui.memberId); claimTask(d.k, m); ui.modal = null; toast(m.simple ? '✋ ¡Es tuya!' : 'Te la has pedido', true); render(); },
    release(d) { releaseTask(d.k, member(ui.memberId)); ui.modal = null; render(); },
    finish(d) {
      const m = member(ui.memberId); const c = finishTask(d.k, m); ui.modal = null;
      if (!c) { render(); return; }
      if (c.status === 'pending') toast(`<span class="tbig">⏳</span>${m.simple ? '¡Muy bien! Ahora la tienen que mirar' : 'Hecha. Falta que la aprueben'}`);
      else toast(`<span class="tbig">⭐</span>${m.simple ? `¡Bien hecho, ${esc(m.name)}! ` : ''}+${c.pts} puntos`);
      render();
    },
    kidTask(d) { ui.modal = { type: 'kidTask', k: d.k }; render(); },
    kidReward(d) { ui.modal = { type: 'kidReward', id: d.id }; render(); },

    // tienda
    redeem(d) {
      const m = member(ui.memberId), r = rewardById(d.id);
      confirmBox(`¿Canjear «${r.title}»?`, `Se quitarán ${r.cost} puntos de tu hucha (te quedarán ${hucha(m.id) - r.cost}). Le aparecerá al administrador para que te lo dé.`, 'Canjear', () => {
        if (redeem(m, r)) toast(`<span class="tbig">🎁</span>¡Canjeado!`);
      });
    },
    redeemDo(d) { const m = member(ui.memberId), r = rewardById(d.id); ui.modal = null; if (redeem(m, r)) toast(`<span class="tbig">🎁</span>¡Es tuyo! Ahora te lo darán`); render(); },
    saveFor(d) { const m = member(ui.memberId); m.saving = m.saving === d.id ? null : d.id; save(); ui.modal = null; render(); },

    // panel
    adminTab(d) { ui.adminTab = d.tab; ui.scroll = {}; render(); },
    approve(d) { award(d.k); save(); render(); },
    approveAll() { pendingClaims().forEach(([k]) => award(k)); save(); toast('Todo aprobado', true); render(); },
    reject(d) {
      const c = S.claims[d.k];
      confirmBox('¿No está bien hecha?', `«${c.title}» volverá a ${nameOf(c.by)} como pedida, sin puntos, para que la termine.`, 'Devolver', () => {
        S.claims[d.k] = { task: c.task, period: c.period, status: 'taken', by: c.by, at: Date.now() }; save();
      });
    },
    bonusMember(d) { ui.bonus.member = d.id; render(); },
    bonusAmt(d) { ui.bonus.amount = +d.v; render(); },
    bonusReason(d) { ui.bonus.reason = d.v; render(); },
    bonusGive() {
      const b = ui.bonus; const amt = parseInt(b.amount, 10);
      if (!b.member || !amt) return toast('Elige a quién y cuántos puntos', true);
      giveBonus(b.member, amt, b.reason.trim() || (amt > 0 ? 'Bono' : 'Corrección'));
      toast(`${amt > 0 ? '+' : ''}${amt} para ${esc(nameOf(b.member))}`, true);
      ui.bonus = { member: null, amount: 10, reason: '' }; render();
    },
    deliver(d) { const r = S.redemptions.find(x => x.id === d.id); r.delivered = true; r.deliveredAt = Date.now(); save(); render(); },
    refund(d) {
      const r = S.redemptions.find(x => x.id === d.id);
      confirmBox('¿Devolver los puntos?', `${nameOf(r.member)} recupera ${r.cost} puntos y el canje de «${r.title}» se anula.`, 'Devolver', () => { r.refunded = true; save(); });
    },
    nextMode(d) { S.nextMode = d.v; save(); render(); },
    ligaBonus(d) { S.settings.ligaBonus = clampInt(S.settings.ligaBonus + +d.d, 0, 500); save(); render(); },
    switchNow() {
      const to = S.week.mode === 'liga' ? 'tienda' : 'liga';
      confirmBox(`¿Pasar esta semana a ${to === 'liga' ? 'Liga' : 'Tienda'}?`, 'Cambiar las reglas a mitad de semana puede parecer injusto: mejor avisad a todos. Los puntos ya ganados se quedan donde están; los nuevos irán según el nuevo modo.', 'Cambiar', () => { S.week.mode = to; save(); });
    },
    undo(d) {
      const e = S.ledger.find(x => x.id === d.id);
      confirmBox('¿Deshacer este movimiento?', `Se quitan ${e.pts} puntos a ${nameOf(e.member)} («${e.title}»).${e.claim ? ' La tarea vuelve a estar libre en el tablón.' : ''}`, 'Deshacer', () => {
        S.ledger = S.ledger.filter(x => x.id !== e.id);
        if (e.claim && S.claims[e.claim]) delete S.claims[e.claim];
        save();
      }, true);
    },

    // editores
    taskBase() {
      const n = addMissingBase(S); save();
      toast(n ? `Añadidas ${n} tareas de base` : 'Ya están todas las tareas de base', true); render();
    },
    taskNew() { ui.modal = { type: 'task', isNew: true, draft: { title: '', icon: '⭐', points: 10, who: 'todos', rec: 'diaria', perPerson: false, approval: false, assignee: null, active: true } }; render(); },
    taskEdit(d) { const t = taskById(d.id); ui.modal = { type: 'task', id: t.id, draft: { ...t } }; render(); },
    taskSave() {
      const md = ui.modal, d = md.draft;
      if (!d.title.trim()) return toast('Ponle un nombre a la tarea', true);
      d.title = d.title.trim(); d.points = clampInt(d.points, 0, 1000); d.assignee = d.assignee || null;
      if (d.rec === 'varias') d.perPerson = false;
      if (md.isNew) S.tasks.push({ ...d, id: uid() }); else Object.assign(taskById(md.id), d);
      save(); ui.modal = null; render();
    },
    taskDelete() {
      const id = ui.modal.id, t = taskById(id);
      confirmBox(`¿Borrar «${t.title}»?`, 'Desaparece del tablón. Los puntos que ya se ganaron con ella se mantienen. Si solo quieres quitarla un tiempo, mejor desactívala.', 'Borrar', () => {
        S.tasks = S.tasks.filter(x => x.id !== id);
        for (const [k, c] of Object.entries(S.claims)) if (c.task === id && c.status === 'taken') delete S.claims[k];
        save();
      }, true);
    },
    rewardNew() { ui.modal = { type: 'reward', isNew: true, draft: { title: '', icon: '🎁', cost: 30, active: true } }; render(); },
    rewardEdit(d) { const r = rewardById(d.id); ui.modal = { type: 'reward', id: r.id, draft: { ...r } }; render(); },
    rewardSave() {
      const md = ui.modal, d = md.draft;
      if (!d.title.trim()) return toast('Ponle un nombre al premio', true);
      d.title = d.title.trim(); d.cost = clampInt(d.cost, 1, 100000);
      if (md.isNew) S.rewards.push({ ...d, id: uid() }); else Object.assign(rewardById(md.id), d);
      save(); ui.modal = null; render();
    },
    rewardDelete() {
      const id = ui.modal.id, r = rewardById(id);
      confirmBox(`¿Borrar «${r.title}»?`, 'Los canjes que ya se hicieron se mantienen.', 'Borrar', () => {
        S.rewards = S.rewards.filter(x => x.id !== id);
        S.members.forEach(m => { if (m.saving === id) m.saving = null; });
        save();
      }, true);
    },
    memberNew() { ui.modal = { type: 'member', isNew: true, draft: { name: '', color: COLORS[S.members.length % COLORS.length], goal: 150, simple: false } }; render(); },
    memberEdit(d) { const m = member(d.id); ui.modal = { type: 'member', id: m.id, draft: { ...m } }; render(); },
    memberSave() {
      const md = ui.modal, d = md.draft;
      if (!d.name.trim()) return toast('Escribe un nombre', true);
      d.name = d.name.trim(); d.goal = clampInt(d.goal, 0, 5000);
      if (md.isNew) S.members.push({ ...d, id: uid(), saving: null }); else Object.assign(member(md.id), d);
      save(); ui.modal = null; render();
    },
    memberDelete() {
      const id = ui.modal.id, m = member(id);
      if (S.members.length <= 1) return toast('Tiene que quedar al menos una persona', true);
      confirmBox(`¿Quitar a ${m.name}?`, 'Desaparece de la pantalla de inicio. Su historial de puntos se queda en las copias.', 'Quitar', () => {
        S.members = S.members.filter(x => x.id !== id);
        S.tasks.forEach(t => { if (t.assignee === id) t.assignee = null; });
        for (const [k, c] of Object.entries(S.claims)) if (c.by === id && c.status === 'taken') delete S.claims[k];
        save();
      }, true);
    },
    pinChange() { ui.modal = { type: 'pinChange', draft: { pin: '', pin2: '' } }; render(); },
    pinSave() {
      const d = ui.modal.draft;
      if (!/^\d{4}$/.test(d.pin)) return toast('El PIN tiene que tener 4 cifras', true);
      if (d.pin !== d.pin2) return toast('Los dos PIN no coinciden', true);
      S.pin = d.pin; save(); ui.modal = null; toast('PIN cambiado', true); render();
    },
    set(d) {
      const dr = ui.modal.draft;
      dr[d.f] = d.v;
      render();
    },
    dayToggle(d) {
      const dr = ui.modal.draft, n = +d.v;
      let days = !dr.days || !dr.days.length ? [1, 2, 3, 4, 5, 6, 7] : dr.days.slice();
      days = days.includes(n) ? days.filter(x => x !== n) : [...days, n].sort((a, b) => a - b);
      if (!days.length) return toast('Tiene que tocar al menos un día', true);
      dr.days = days.length === 7 ? null : days; render();
    },
    dayPreset(d) { ui.modal.draft.days = d.v === 'all' ? null : d.v === 'lab' ? [1, 2, 3, 4, 5] : [6, 7]; render(); },
    step(d) {
      const dr = ui.modal.draft;
      dr[d.f] = Math.max(0, (parseInt(dr[d.f], 10) || 0) + +d.d);
      render();
    },

    // copias
    download() { downloadBackup(); },
    share() { shareBackup(); },
    snapRestore(d) {
      const s = getSnaps()[+d.i];
      confirmBox('¿Volver a este punto?', `Los datos volverán a como estaban el ${when(s.at)}. Se perderá lo que se haya hecho después (antes guardo una copia interna de lo actual).`, 'Volver', () => {
        const st = JSON.parse(s.data);
        if (!validState(st)) return toast('Esa copia interna está dañada', true);
        safetySnapshot(); S = st; migrate(S); save(); rollover(); toast('Datos restaurados', true);
      }, true);
    },
    wipe() {
      confirmBox('¿Borrar todos los datos?', 'Se borra todo lo de esta tablet: familia, tareas, puntos y premios. Solo podrás recuperarlo con un archivo de copia.', 'Sí, borrar todo', () => {
        localStorage.removeItem(KEY); localStorage.removeItem(SNAPS); S = null; ui.admin = false; ui.view = 'home'; ui.setup = freshSetup();
      }, true);
    }
  };

  /* ================= eventos ================= */
  document.addEventListener('click', e => {
    lastTouch = Date.now();
    const el = e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    const fn = A[el.dataset.a];
    if (fn) fn(el.dataset, el, e);
  });
  // Campos de texto: se guardan en el borrador sin repintar (para no perder el foco)
  document.addEventListener('input', e => {
    lastTouch = Date.now();
    const el = e.target;
    if (el.dataset.setup !== undefined) {
      const r = ui.setup.rows[+el.dataset.setup];
      r[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
      if (el.dataset.f === 'name') { const av = el.parentElement.querySelector('.avatar'); if (av) av.textContent = initial(el.value); }
    } else if (el.dataset.setupf) ui.setup[el.dataset.setupf] = el.value;
    else if (el.dataset.bonus) ui.bonus[el.dataset.bonus] = el.value;
    else if (el.dataset.f && ui.modal && ui.modal.draft) ui.modal.draft[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'fileImport') { if (el.files[0]) importFile(el.files[0]); return; }
    if (el.type === 'checkbox' && el.dataset.setup !== undefined) ui.setup.rows[+el.dataset.setup][el.dataset.f] = el.checked;
    else if (el.type === 'checkbox' && el.dataset.f && ui.modal && ui.modal.draft) { ui.modal.draft[el.dataset.f] = el.checked; if (ui.modal.type === 'task') render(); }
    else if (el.tagName === 'SELECT' && el.dataset.f && ui.modal && ui.modal.draft) ui.modal.draft[el.dataset.f] = el.value || null;
  });
  ['touchstart', 'keydown'].forEach(ev => document.addEventListener(ev, () => { lastTouch = Date.now(); }, { passive: true }));

  // Volver al inicio si nadie toca la tablet (y cerrar el panel)
  let lastDay = dayKey();
  setInterval(() => {
    if (!S) return;
    if (ui.view !== 'home' && Date.now() - lastTouch > IDLE_MS) goHome();
    const changed = rollover();
    if (changed || dayKey() !== lastDay) { lastDay = dayKey(); dailySnapshot(); if (!ui.modal || ui.view === 'home') render(); }
  }, 20000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S) {
      if (Date.now() - lastTouch > IDLE_MS) { ui.view = 'home'; ui.admin = false; ui.modal = null; }
      rollover(); dailySnapshot(); render();
    }
  });

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (ui.view === 'home' && !ui.modal) render(); });
  window.addEventListener('appinstalled', () => { deferredInstall = null; render(); });

  function freshSetup() {
    return {
      pin: '', pin2: '',
      rows: [
        { name: '', goal: 200, simple: false, color: COLORS[0] },
        { name: '', goal: 200, simple: false, color: COLORS[1] },
        { name: '', goal: 150, simple: false, color: COLORS[2] },
        { name: '', goal: 150, simple: false, color: COLORS[3] },
        { name: '', goal: 60, simple: true, color: COLORS[4] }
      ]
    };
  }

  /* ================= arranque ================= */
  load();
  if (S) {
    dailySnapshot();
    const up = upgradeCatalog(S);
    rollover(); save();
    if (up && up.added) setTimeout(() => toast(`Tablón actualizado: ${up.added} tareas nuevas`, true), 600);
  } else ui.setup = freshSetup();
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
  window.__tareas = { get state() { return S; }, ui, rollover }; // para pruebas
})();
