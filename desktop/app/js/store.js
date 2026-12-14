'use strict';
(function () {
  const TT = window.TT;
  const U = TT.utils;

  function defaultSettings() {
    return {
      theme: 'mist',
      mode: 'system',
      accent: '#4863eb',
      accent2: '#7a58ee',
      customAccent: false,
      cardOpacity: 84,
      wallpaperScrim: 12,
      wallpaperBlur: 0,
      calendarMode: 'cover',
      calendarDim: 55,
      fontZoom: 100
    };
  }

  function normalizeTask(raw, ctx) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim().slice(0, 80);
    if (!title) return null;
    let date = U.isValidDate(raw.date) ? raw.date : '';
    let start = /^\d{2}:\d{2}$/.test(raw.start || '') ? raw.start : '';
    let end = /^\d{2}:\d{2}$/.test(raw.end || '') ? raw.end : '';
    if (!date) { start = ''; end = ''; }
    if (date) {
      if (!start || !end) { start = ''; end = ''; }
      else {
        if (U.timeToMin(end) <= U.timeToMin(start)) end = U.minToTime(U.timeToMin(start) + 60);
        if (U.timeToMin(end) <= U.timeToMin(start)) end = '23:59';
      }
    }
    let reminders = [];
    if (Array.isArray(raw.reminders)) {
      const seen = {};
      raw.reminders.forEach(r => {
        if (!r || typeof r !== 'object') return;
        const v = Math.round(Number(r.offsetMin));
        if (!isFinite(v) || v < 0 || v > 10080 || seen[v]) return;
        seen[v] = true;
        reminders.push({ id: typeof r.id === 'string' && r.id ? r.id : U.uid('r'), offsetMin: v });
      });
    } else if (Number.isFinite(Number(raw.remind)) && Number(raw.remind) >= 0 && Number(raw.remind) <= 10080) {
      reminders.push({ id: U.uid('r'), offsetMin: Math.round(Number(raw.remind)) });
    }
    reminders = reminders.slice(0, 8);
    const tags = [];
    if (Array.isArray(raw.tags)) {
      raw.tags.forEach(t => {
        const s = String(t || '').trim().slice(0, 20);
        if (s && tags.indexOf(s) < 0 && tags.length < 5) tags.push(s);
      });
    }
    const subtasks = [];
    if (Array.isArray(raw.subtasks)) {
      raw.subtasks.forEach(s => {
        if (!s || typeof s !== 'object') return;
        const tt = String(s.title || '').trim().slice(0, 80);
        if (!tt || subtasks.length >= 30) return;
        subtasks.push({ id: typeof s.id === 'string' && s.id ? s.id : U.uid('st'), title: tt, done: !!s.done });
      });
    }
    let repeat = null;
    if (raw.repeat && typeof raw.repeat === 'object' && date) {
      const freq = ['daily', 'weekly', 'monthly', 'yearly'].indexOf(raw.repeat.freq) >= 0 ? raw.repeat.freq : '';
      if (freq) {
        const base = U.parseDate(date);
        let weekdays = [];
        if (freq === 'weekly') {
          if (Array.isArray(raw.repeat.weekdays)) {
            raw.repeat.weekdays.forEach(n => { n = Number(n); if (n >= 1 && n <= 7 && weekdays.indexOf(n) < 0) weekdays.push(n); });
          }
          if (!weekdays.length) weekdays = [U.mondayIndex(date)];
          weekdays.sort((a, b) => a - b);
        }
        let month = Number(raw.repeat.month);
        if (!(month >= 1 && month <= 12)) month = base.getMonth() + 1;
        let day = Number(raw.repeat.day);
        if (!(day >= 1 && day <= 31)) day = base.getDate();
        repeat = {
          freq: freq,
          weekdays: weekdays,
          day: day,
          month: month,
          until: U.isValidDate(raw.repeat.until) ? raw.repeat.until : '',
          seriesId: typeof raw.repeat.seriesId === 'string' && raw.repeat.seriesId ? raw.repeat.seriesId : U.uid('s')
        };
      }
    }
    const remind = reminders.length ? reminders[0].offsetMin : -1;
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : U.uid('t'),
      title: title,
      note: String(raw.note || '').slice(0, 2000),
      date: date,
      start: start,
      end: end,
      done: !!raw.done,
      goalId: typeof raw.goalId === 'string' ? raw.goalId : '',
      subGoalId: typeof raw.subGoalId === 'string' ? raw.subGoalId : '',
      priority: U.clamp(Math.round(Number(raw.priority) || 0), 0, 3),
      tags: tags,
      subtasks: subtasks,
      reminders: reminders,
      remind: remind,
      repeat: repeat,
      deletedAt: Number(raw.deletedAt) > 0 ? Number(raw.deletedAt) : 0,
      rescheduledFrom: U.isValidDate(raw.rescheduledFrom) ? raw.rescheduledFrom : '',
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
      completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : 0,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : (typeof raw.createdAt === 'number' ? raw.createdAt : Date.now()),
      habitReminder: !!raw.habitReminder,
      habitId: typeof raw.habitId === 'string' ? raw.habitId : ''
    };
  }

  function normalizeGoal(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim().slice(0, 80);
    if (!title) return null;
    const subs = Array.isArray(raw.subGoals) ? raw.subGoals.map(s => {
      if (!s || typeof s !== 'object') return null;
      const t = String(s.title || '').trim().slice(0, 80);
      if (!t) return null;
      return { id: typeof s.id === 'string' && s.id ? s.id : U.uid('g'), title: t, note: String(s.note || '').slice(0, 200), createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now() };
    }).filter(Boolean) : [];
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : U.uid('g'),
      title: title,
      note: String(raw.note || '').slice(0, 300),
      color: /^#[0-9a-fA-F]{6}$/.test(raw.color || '') ? raw.color : TT.COLORS[0],
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
      subGoals: subs
    };
  }

  function normalizeMemo(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim().slice(0, 80);
    const content = String(raw.content || '').slice(0, 5000);
    if (!title && !content) return null;
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : U.uid('m'),
      title: title || '无标题备忘',
      content: content,
      pinned: !!raw.pinned,
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now()
    };
  }

  function normalizeHabit(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim().slice(0, 80);
    if (!title) return null;
    const days = [];
    const rawDays = raw.schedule && Array.isArray(raw.schedule.weekdays) ? raw.schedule.weekdays : raw.weekdays;
    if (Array.isArray(rawDays)) {
      rawDays.forEach(n => { n = Number(n); if (n >= 1 && n <= 7 && days.indexOf(n) < 0) days.push(n); });
    }
    days.sort((a, b) => a - b);
    if (!days.length) days.push(1, 2, 3, 4, 5, 6, 7);
    let schedule = { type: 'weekdays', weekdays: days.slice() };
    if (raw.schedule && raw.schedule.type === 'weekly') {
      schedule = { type: 'weekly', count: U.clamp(Math.round(Number(raw.schedule.count) || 1), 1, 7) };
    } else if (raw.schedule && raw.schedule.type === 'monthly') {
      schedule = { type: 'monthly', count: U.clamp(Math.round(Number(raw.schedule.count) || 1), 1, 31) };
    }
    const remindTime = /^\d{2}:\d{2}$/.test(String(raw.remindTime || '')) ? String(raw.remindTime) : '';
    const records = [];
    if (Array.isArray(raw.records)) {
      raw.records.forEach(d => {
        const ds = typeof d === 'string' ? d : (d && d.date);
        if (U.isValidDate(ds) && records.indexOf(ds) < 0) records.push(ds);
      });
    }
    records.sort();
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : U.uid('h'),
      title: title,
      note: String(raw.note || '').slice(0, 200),
      goalId: typeof raw.goalId === 'string' ? raw.goalId : '',
      weekdays: schedule.type === 'weekdays' ? days.slice() : [],
      schedule: schedule,
      remindTime: remindTime,
      records: records.slice(-4000),
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now()
    };
  }

  // 打卡频率：每周固定几天 / 每周 N 次 / 每月 N 次
  function habitSchedule(h) {
    if (h && h.schedule && h.schedule.type === 'weekly') return { type: 'weekly', count: U.clamp(Math.round(Number(h.schedule.count) || 1), 1, 7) };
    if (h && h.schedule && h.schedule.type === 'monthly') return { type: 'monthly', count: U.clamp(Math.round(Number(h.schedule.count) || 1), 1, 31) };
    const days = h && Array.isArray(h.weekdays) && h.weekdays.length ? h.weekdays.slice() : [1, 2, 3, 4, 5, 6, 7];
    return { type: 'weekdays', weekdays: days };
  }
  function habitWeekCount(h, dateStr) {
    const ws = U.startOfWeek(dateStr || U.todayStr());
    const we = U.addDays(ws, 6);
    return (h.records || []).filter(d => d >= ws && d <= we).length;
  }
  function habitMonthRange(dateStr) {
    const d = U.parseDate(dateStr || U.todayStr());
    const start = new Date(d.getFullYear(), d.getMonth(), 1);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { start: U.dateStr(start), end: U.dateStr(end) };
  }
  function habitMonthCount(h, dateStr) {
    const r = habitMonthRange(dateStr);
    return (h.records || []).filter(d => d >= r.start && d <= r.end).length;
  }
  function habitTargetMet(h, dateStr) {
    const sch = habitSchedule(h);
    if (sch.type === 'weekly') return habitWeekCount(h, dateStr) >= sch.count;
    if (sch.type === 'monthly') return habitMonthCount(h, dateStr) >= sch.count;
    return (h.records || []).indexOf(dateStr || U.todayStr()) >= 0;
  }
  function habitStats(h) {
    const sch = habitSchedule(h);
    const today = U.todayStr();
    const records = h.records || [];
    if (sch.type === 'weekly') {
      const ws = U.startOfWeek(today);
      const done = records.filter(d => d >= ws && d <= U.addDays(ws, 6)).length;
      let w = ws;
      if (habitWeekCount(h, w) < sch.count) w = U.addDays(w, -7);
      let streak = 0;
      for (let guard = 0; guard < 600; guard++) {
        if (habitWeekCount(h, w) < sch.count) break;
        streak++; w = U.addDays(w, -7);
      }
      return { type: 'weekly', done: done, target: sch.count, streak: streak, label: '本周 ' + done + '/' + sch.count, streakUnit: '周达标' };
    }
    if (sch.type === 'monthly') {
      const r = habitMonthRange(today);
      const done = records.filter(d => d >= r.start && d <= r.end).length;
      const first = U.parseDate(r.start);
      let y = first.getFullYear(), m = first.getMonth();
      if (habitMonthCount(h, r.start) < sch.count) { m -= 1; if (m < 0) { m = 11; y--; } }
      let streak = 0;
      for (let guard = 0; guard < 240; guard++) {
        const ms = U.dateStr(new Date(y, m, 1));
        if (habitMonthCount(h, ms) < sch.count) break;
        streak++; m -= 1; if (m < 0) { m = 11; y--; }
      }
      return { type: 'monthly', done: done, target: sch.count, streak: streak, label: '本月 ' + done + '/' + sch.count, streakUnit: '月达标' };
    }
    const days = sch.weekdays;
    const ws = U.startOfWeek(today);
    const done = records.filter(d => d >= ws && d <= U.addDays(ws, 6)).length;
    const set = {};
    records.forEach(d => { set[d] = true; });
    let d = today;
    if (!set[d]) d = U.addDays(d, -1);
    let streak = 0;
    for (let guard = 0; guard < 4000; guard++) {
      if (days.indexOf(U.mondayIndex(d)) >= 0) {
        if (set[d]) streak++; else break;
      }
      d = U.addDays(d, -1);
    }
    return { type: 'weekdays', done: done, target: days.length, streak: streak, label: '本周 ' + done + '/' + days.length, streakUnit: '天连续', weekdays: days };
  }

  // 为手机端习惯提醒生成“隐藏的提醒任务”：复用原生已有的任务闹钟和通知，界面不显示它们
  function syncHabitReminders(state) {
    const today = U.todayStr();
    const horizon = 20;
    const habits = state.habits || [];
    const habitMap = {};
    habits.forEach(h => { habitMap[h.id] = h; });
    let changed = false;
    // 原生通知点“完成” → 隐藏任务 done → 记回习惯打卡
    state.tasks.forEach(t => {
      if (!t.habitReminder || !t.done) return;
      const h = habitMap[t.habitId];
      if (!h || !U.isValidDate(t.date)) return;
      h.records = h.records || [];
      if (h.records.indexOf(t.date) < 0) { h.records.push(t.date); h.records.sort(); changed = true; }
    });
    const desired = {};
    habits.forEach(h => {
      const rt = /^\d{2}:\d{2}$/.test(String(h.remindTime || '')) ? h.remindTime : '';
      if (!rt) return;
      const sch = habitSchedule(h);
      const recs = h.records || [];
      for (let i = 0; i <= horizon; i++) {
        const d = U.addDays(today, i);
        if (sch.type === 'weekdays' && (sch.weekdays || []).indexOf(U.mondayIndex(d)) < 0) continue;
        if (recs.indexOf(d) >= 0) continue;
        if (sch.type !== 'weekdays' && habitTargetMet(h, d)) continue;
        const id = 'hr_' + h.id + '_' + d;
        desired[id] = {
          id: id,
          title: ('打卡提醒 · ' + h.title).slice(0, 80),
          note: '习惯打卡提醒（自动生成，勿手动新建）',
          date: d,
          start: rt,
          end: U.minToTime(U.timeToMin(rt) + 15),
          done: false,
          goalId: h.goalId || '',
          subGoalId: '',
          priority: 0,
          tags: [],
          subtasks: [],
          reminders: [{ id: 'hr', offsetMin: 0 }],
          remind: 0,
          repeat: null,
          deletedAt: 0,
          rescheduledFrom: '',
          updatedAt: Date.now(),
          habitReminder: true,
          habitId: h.id
        };
      }
    });
    const keep = [];
    const seen = {};
    state.tasks.forEach(t => {
      if (!t.habitReminder) { keep.push(t); return; }
      const want = desired[t.id];
      if (!want) { changed = true; return; }
      seen[t.id] = true;
      const differs = t.title !== want.title || t.date !== want.date || t.start !== want.start || t.end !== want.end || t.goalId !== want.goalId || t.done !== false || !Array.isArray(t.reminders) || t.reminders.length !== 1 || Number(t.reminders[0] && t.reminders[0].offsetMin) !== 0;
      if (differs) {
        const createdAt = t.createdAt || Date.now();
        Object.assign(t, want, { createdAt: createdAt, completedAt: 0, updatedAt: Date.now() });
        changed = true;
      }
      keep.push(t);
    });
    Object.keys(desired).forEach(id => {
      if (seen[id]) return;
      const t = desired[id];
      t.createdAt = Date.now();
      t.completedAt = 0;
      keep.push(t);
      changed = true;
    });
    state.tasks = keep;
    return changed;
  }

  function normalizeTemplate(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim().slice(0, 80);
    if (!title) return null;
    const tags = [];
    if (Array.isArray(raw.tags)) raw.tags.forEach(t => { const s = String(t || '').trim().slice(0, 20); if (s && tags.indexOf(s) < 0 && tags.length < 5) tags.push(s); });
    const reminders = [];
    if (Array.isArray(raw.reminders)) raw.reminders.forEach(r => { const v = Math.round(Number(r && r.offsetMin)); if (isFinite(v) && v >= 0 && v <= 10080 && !reminders.some(x => x.offsetMin === v)) reminders.push({ id: U.uid('r'), offsetMin: v }); });
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : U.uid('tpl'),
      title: title,
      note: String(raw.note || '').slice(0, 500),
      priority: U.clamp(Math.round(Number(raw.priority) || 0), 0, 3),
      tags: tags,
      reminders: reminders,
      durationMin: U.clamp(Math.round(Number(raw.durationMin) || 60), 15, 720)
    };
  }

  function defaultState() {
    return {
      schemaVersion: 2,
      tasks: [],
      goals: [],
      memos: [],
      habits: [],
      tags: [],
      templates: [],
      stats: { focusMinutes: 0, focusSessions: 0, focusDays: [] },
      settings: defaultSettings(),
      selectedDate: U.todayStr(),
      activeTab: 'today',
      view: 'day'
    };
  }

  function normalizeState(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const s = defaultState();
    s.tasks = Array.isArray(raw.tasks) ? raw.tasks.map(t => normalizeTask(t)).filter(Boolean) : [];
    s.goals = Array.isArray(raw.goals) ? raw.goals.map(normalizeGoal).filter(Boolean) : [];
    s.memos = Array.isArray(raw.memos) ? raw.memos.map(normalizeMemo).filter(Boolean) : [];
    s.habits = Array.isArray(raw.habits) ? raw.habits.map(normalizeHabit).filter(Boolean) : [];
    s.habits.forEach(h => { if (h.goalId && !s.goals.some(g => g.id === h.goalId)) h.goalId = ''; });
    s.templates = Array.isArray(raw.templates) ? raw.templates.map(normalizeTemplate).filter(Boolean) : [];
    const tags = [];
    if (Array.isArray(raw.tags)) raw.tags.forEach(t => { const v = String(t || '').trim().slice(0, 20); if (v && tags.indexOf(v) < 0) tags.push(v); });
    s.tasks.forEach(t => t.tags.forEach(v => { if (tags.indexOf(v) < 0) tags.push(v); }));
    s.tags = tags;
    const stats = raw.stats || {};
    s.stats = {
      focusMinutes: Number(stats.focusMinutes) || 0,
      focusSessions: Number(stats.focusSessions) || 0,
      focusDays: Array.isArray(stats.focusDays) ? stats.focusDays.filter(x => typeof x === 'string') : []
    };
    const rs = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    const st = Object.assign(defaultSettings(), rs);
    if (st.theme !== 'custom' && !TT.THEMES.some(t => t.id === st.theme)) st.theme = 'mist';
    if (!/^#[0-9a-fA-F]{6}$/.test(st.accent || '')) st.accent = '#4863eb';
    if (!/^#[0-9a-fA-F]{6}$/.test(st.accent2 || '')) st.accent2 = st.accent;
    if (!['system', 'light', 'dark'].includes(st.mode)) st.mode = (rs.theme === 'night' ? 'dark' : 'system');
    if (rs.theme === 'night' && !rs.mode) st.mode = 'dark';
    st.customAccent = !!st.customAccent;
    st.cardOpacity = U.clamp(Number(st.cardOpacity) || 84, 40, 100);
    st.wallpaperScrim = U.clamp(Number(st.wallpaperScrim) || 0, 0, 70);
    st.wallpaperBlur = U.clamp(Number(st.wallpaperBlur) || 0, 0, 20);
    st.calendarDim = U.clamp(Number(st.calendarDim) || 55, 30, 95);
    st.calendarMode = st.calendarMode === 'tile' ? 'tile' : 'cover';
    st.fontZoom = U.clamp(Math.round(Number(st.fontZoom) || 100), 80, 150);
    s.settings = st;
    // 打开应用时默认回到今天，不再默认定位到明天
    s.selectedDate = U.todayStr();
    if (raw.activeTab === 'mine') raw.activeTab = 'settings';
    s.activeTab = ['today', 'goals', 'calendar', 'memo', 'checkin', 'focus', 'settings', 'all'].includes(raw.activeTab) ? raw.activeTab : 'today';
    if (s.activeTab === 'all') s.activeTab = 'today';
    s.view = raw.view === 'week' ? 'week' : 'day';
    s.schemaVersion = 2;
    return s;
  }

  function cloneRepeatInstance(template, date) {
    return Object.assign({}, template, {
      id: U.uid('t'),
      date: date,
      done: false,
      completedAt: 0,
      deletedAt: 0,
      rescheduledFrom: '',
      subtasks: (template.subtasks || []).map(s => ({ id: U.uid('st'), title: s.title, done: false })),
      reminders: (template.reminders || []).map(r => ({ id: U.uid('r'), offsetMin: r.offsetMin })),
      tags: (template.tags || []).slice(),
      repeat: template.repeat ? Object.assign({}, template.repeat, { weekdays: (template.repeat.weekdays || []).slice() }) : null,
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
  }

  function ensureRepeatInstances(state) {
    const active = state.tasks.filter(t => !t.deletedAt && t.repeat && t.repeat.seriesId);
    if (!active.length) return false;
    const groups = {};
    active.forEach(t => { (groups[t.repeat.seriesId] = groups[t.repeat.seriesId] || []).push(t); });
    const today = U.todayStr();
    const horizon = U.addDays(today, 21);
    let changed = false;
    Object.keys(groups).forEach(sid => {
      const list = groups[sid].slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      const latest = list[list.length - 1];
      if (!latest || !latest.date) return;
      let base = latest.date;
      let next = TT.nextOccurrence(latest, base);
      let guard = 0;
      while (next && next <= today && guard++ < 800) {
        base = next;
        next = TT.nextOccurrence(latest, base);
      }
      let first = true;
      while (next && guard++ < 800) {
        if (!first && next > horizon) break;
        // 已删除（回收站里）的实例也算存在，避免刚删掉一个重复实例又被重新生成
        const exists = state.tasks.some(t => t.repeat && t.repeat.seriesId === sid && t.date === next);
        if (!exists) {
          const clone = cloneRepeatInstance(latest, next);
          state.tasks.push(clone);
          list.push(clone);
          changed = true;
        }
        base = next;
        next = TT.nextOccurrence(latest, base);
        first = false;
      }
    });
    return changed;
  }

  function activeTasks(state) { return state.tasks.filter(t => !t.deletedAt && !t.habitReminder); }
  function deletedTasks(state) { return state.tasks.filter(t => t.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt); }
  function tasksForDate(state, date) {
    return activeTasks(state).filter(t => t.date === date).sort((a, b) => {
      const as = a.start ? U.timeToMin(a.start) : 9999, bs = b.start ? U.timeToMin(b.start) : 9999;
      return as - bs || U.timeToMin(a.end) - U.timeToMin(b.end) || (b.priority || 0) - (a.priority || 0);
    });
  }
  function unscheduledTasks(state) {
    return activeTasks(state).filter(t => !t.date || !t.start).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }
  function overdueTasks(state) {
    const today = U.todayStr();
    return activeTasks(state).filter(t => !t.done && t.date && t.date < today).sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
  }
  // ---------- 目标 / 行动 / 打卡（实时推导，不另存打卡表） ----------
  // 打卡事件来源：已完成任务（按完成时间） + 打卡项记录（按日期）
  function checkinEvents(state) {
    const events = [];
    activeTasks(state).forEach(t => {
      if (t.done && t.completedAt) {
        events.push({
          kind: 'task', id: t.id, title: t.title,
          date: U.dateStr(new Date(t.completedAt)), at: t.completedAt,
          goalId: t.goalId || '', subGoalId: t.subGoalId || ''
        });
      }
    });
    (state.habits || []).forEach(h => {
      (h.records || []).forEach(d => {
        if (U.isValidDate(d)) {
          events.push({
            kind: 'habit', id: h.id, title: h.title,
            date: d, at: U.parseDate(d).getTime(),
            goalId: h.goalId || '', subGoalId: h.subGoalId || ''
          });
        }
      });
    });
    return events;
  }
  function eventsForGoal(state, goalId) {
    const list = checkinEvents(state);
    return goalId ? list.filter(e => e.goalId === goalId) : list;
  }
  // 连续打卡：连续多少天至少有一次打卡；今天还没打不会立刻清零
  function eventsStreak(events) {
    const set = {};
    events.forEach(e => { set[e.date] = true; });
    let d = U.todayStr();
    if (!set[d]) d = U.addDays(d, -1);
    let count = 0;
    while (set[d]) { count++; d = U.addDays(d, -1); }
    return count;
  }
  function eventsWeekCount(events) {
    const start = U.startOfWeek(U.todayStr());
    const today = U.todayStr();
    return events.filter(e => e.date >= start && e.date <= today).length;
  }
  function eventsForDate(events, date) { return events.filter(e => e.date === date); }
  // 某目标今天的行动：今天日期的任务 + 今天计划/已打勾的打卡项
  function todayActionsForGoal(state, goalId) {
    const today = U.todayStr();
    const dayIdx = U.mondayIndex(today);
    const actions = [];
    activeTasks(state).forEach(t => {
      if (t.goalId === goalId && t.date === today) actions.push({ kind: 'task', ref: t, done: !!t.done });
    });
    (state.habits || []).forEach(h => {
      if (h.goalId !== goalId) return;
      const sch = habitSchedule(h);
      const recs = h.records || [];
      const checked = recs.indexOf(today) >= 0;
      let scheduled;
      if (sch.type === 'weekdays') scheduled = (sch.weekdays || []).indexOf(dayIdx) >= 0;
      else scheduled = !habitTargetMet(h, today);
      if (scheduled || checked) actions.push({ kind: 'habit', ref: h, done: checked });
    });
    return actions;
  }
  function searchText(task, state) {
    const parts = [task.title, task.note, (task.tags || []).join(' '), (task.subtasks || []).map(s => s.title).join(' ')];
    if (task.goalId) {
      const g = state.goals.find(x => x.id === task.goalId);
      if (g) {
        parts.push(g.title);
        const sg = (g.subGoals || []).find(x => x.id === task.subGoalId);
        if (sg) parts.push(sg.title);
      }
    }
    return parts.join(' ').toLowerCase();
  }
  function filterTasks(state, opts) {
    opts = opts || {};
    const today = U.todayStr();
    const q = String(opts.query || '').trim().toLowerCase();
    let list = activeTasks(state).filter(t => {
      if (opts.status === 'todo' && t.done) return false;
      if (opts.status === 'done' && !t.done) return false;
      if (opts.status === 'overdue' && (t.done || !t.date || t.date >= today)) return false;
      if (opts.status === 'today' && t.date !== today) return false;
      if (opts.status === 'week') {
        const end = U.addDays(today, 7);
        if (!t.date || t.date < today || t.date > end) return false;
      }
      if (opts.priority !== undefined && opts.priority !== '' && opts.priority !== 'all' && Number(t.priority || 0) !== Number(opts.priority)) return false;
      if (opts.tag && opts.tag !== 'all' && (t.tags || []).indexOf(opts.tag) < 0) return false;
      if (q && searchText(t, state).indexOf(q) < 0) return false;
      return true;
    });
    const sort = opts.sort || 'time';
    list.sort((a, b) => {
      if (sort === 'priority') return (b.priority || 0) - (a.priority || 0) || ((a.date || '9999') + (a.start || '99:99')).localeCompare((b.date || '9999') + (b.start || '99:99'));
      if (sort === 'created') return (b.createdAt || 0) - (a.createdAt || 0);
      if (sort === 'title') return (a.title || '').localeCompare(b.title || '', 'zh-CN');
      return ((a.date || '9999') + (a.start || '99:99')).localeCompare((b.date || '9999') + (b.start || '99:99'));
    });
    return list;
  }

  TT.store = {
    defaultSettings: defaultSettings,
    defaultState: defaultState,
    normalizeTask: normalizeTask,
    normalizeHabit: normalizeHabit,
    normalizeState: normalizeState,
    habitSchedule: habitSchedule,
    habitWeekCount: habitWeekCount,
    habitMonthCount: habitMonthCount,
    habitTargetMet: habitTargetMet,
    habitStats: habitStats,
    syncHabitReminders: syncHabitReminders,
    normalizeTemplate: normalizeTemplate,
    ensureRepeatInstances: ensureRepeatInstances,
    cloneRepeatInstance: cloneRepeatInstance,
    activeTasks: activeTasks,
    deletedTasks: deletedTasks,
    tasksForDate: tasksForDate,
    unscheduledTasks: unscheduledTasks,
    overdueTasks: overdueTasks,
    checkinEvents: checkinEvents,
    eventsForGoal: eventsForGoal,
    eventsStreak: eventsStreak,
    eventsWeekCount: eventsWeekCount,
    eventsForDate: eventsForDate,
    todayActionsForGoal: todayActionsForGoal,
    searchText: searchText,
    filterTasks: filterTasks
  };
})();
