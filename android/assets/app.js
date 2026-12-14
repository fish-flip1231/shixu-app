'use strict';
(function () {
  const TT = window.TT;
  const U = TT.utils;
  const S = TT.store;
  const ICONS = TT.ICONS;
  const HOUR = TT.HOUR;
  const WEEK_HOUR = TT.WEEK_HOUR;
  const isDesktop = !!window.TT_DESKTOP;

  const nativeAvailable = !!(window.Android && typeof window.Android.saveData === 'function');
  let nativeSettings = {};
  let images = { wallpaper: '', icon: '', calendar: '' };
  let state = loadState();
  let lastSavedJson = '';
  let ui = {
    sheet: null,
    goalDetail: null,
    calMonth: firstOfMonth(state.selectedDate),
    memoSearch: '',
    timelineScroll: null,
    focus: { duration: 25 * 60, remaining: 25 * 60, running: false, endAt: 0, taskId: '' },
    settingsPage: 'home',
    allQuery: '', allStatus: 'all', allPriority: 'all', allTag: 'all', allSort: 'time',
    sysEvents: [], sysLoadedKey: '', sysPendingKey: '', calendarPermission: null,
    reminderHealth: null,
    checkinGoal: '',
    feedbackText: '', toastAction: null, toastTimer: 0,
    drag: null, suppressClickUntil: 0
  };

  function firstOfMonth(dateStrValue) {
    const d = U.parseDate(dateStrValue);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }

  function loadState() {
    try {
      if (window.Android && window.Android.loadData) {
        const raw = window.Android.loadData();
        if (raw) return S.normalizeState(JSON.parse(raw));
      }
    } catch (e) { /* ignore */ }
    try {
      const raw = localStorage.getItem(TT.STORAGE_KEY);
      if (raw) return S.normalizeState(JSON.parse(raw));
    } catch (e) { /* ignore */ }
    return S.defaultState();
  }

  function callNative(method) {
    if (!window.Android || typeof window.Android[method] !== 'function') return null;
    try {
      const args = Array.prototype.slice.call(arguments, 1);
      return window.Android[method].apply(window.Android, args);
    } catch (e) { return null; }
  }

  function saveState() {
    if (!isDesktop) S.syncHabitReminders(state);
    S.ensureRepeatInstances(state);
    const json = JSON.stringify(state);
    lastSavedJson = json;
    if (nativeAvailable) {
      try { window.Android.saveData(json); } catch (e) { /* ignore */ }
    }
    try { localStorage.setItem(TT.STORAGE_KEY, json); } catch (e) { /* ignore */ }
    updateWidget();
  }

  function updateWidget() {
    if (!nativeAvailable) return;
    const d = U.tomorrowStr();
    const list = S.tasksForDate(state, d).filter(t => t.start);
    const done = list.filter(t => t.done).length;
    const percent = list.length ? Math.round(done / list.length * 100) : 0;
    const lines = list.slice(0, 4).map(t => t.start + '–' + t.end + ' ' + t.title);
    const payload = {
      title: '明天 · ' + U.monthDay(d),
      date: U.weekdayName(d) + ' · 共 ' + list.length + ' 项',
      percent: percent,
      percentText: percent + '%',
      lines: lines,
      footer: list.length ? '贤哥设计的时序app · 已完成 ' + done + ' / ' + list.length : '贤哥设计的时序app'
    };
    try { window.Android.updateWidget(JSON.stringify(payload)); } catch (e) { /* ignore */ }
  }

  function resolvedMode() {
    const m = state.settings.mode || 'system';
    if (m === 'light' || m === 'dark') return m;
    try { return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }
  function themeTokens() {
    const s = state.settings;
    const themeId = s.theme === 'custom' ? 'mist' : (TT.THEMES.some(t => t.id === s.theme) ? s.theme : 'mist');
    const mode = resolvedMode();
    const base = TT.THEME_TOKENS[mode][themeId] || TT.THEME_TOKENS[mode].mist;
    return { base: base, themeId: themeId, mode: mode };
  }

  function applyAppearance() {
    const s = state.settings || S.defaultSettings();
    const info = themeTokens();
    const t = info.base;
    const root = document.documentElement;
    root.dataset.theme = info.themeId;
    root.dataset.mode = info.mode;
    root.style.colorScheme = info.mode;
    const accent = s.accent || '#4863eb';
    const accent2 = s.accent2 || accent;
    const vars = {
      '--bg': t.bg, '--bg-rgb': U.hexToRgb(t.bg),
      '--surface': t.surface, '--surface-rgb': U.hexToRgb(t.surface),
      '--surface-2': t.surface2, '--surface-2-rgb': U.hexToRgb(t.surface2),
      '--ink': t.ink, '--ink-rgb': U.hexToRgb(t.ink),
      '--muted': t.muted, '--line': t.line, '--line-soft': t.lineSoft, '--line-strong': t.lineStrong,
      '--header-bg': t.header, '--good': t.good, '--good-soft': t.goodSoft,
      '--danger': t.danger, '--danger-soft': t.dangerSoft,
      '--primary': accent, '--primary-rgb': U.hexToRgb(accent), '--primary-2': accent2,
      '--accent': accent, '--accent-soft': U.hexToRgba(accent, info.mode === 'dark' ? .18 : .11),
      '--accent-border': U.hexToRgba(accent, .28),
      '--primary-shadow': U.hexToRgba(accent, .32),
      '--card-a': String(U.clamp(Number(s.cardOpacity) || 84, 40, 100) / 100),
      '--scrim-a': String(U.clamp(Number(s.wallpaperScrim) || 0, 0, 70) / 100),
      '--wall-blur': U.clamp(Number(s.wallpaperBlur) || 0, 0, 20) + 'px',
      '--calendar-dim': String(U.clamp(Number(s.calendarDim) || 55, 30, 95) / 100)
    };
    Object.keys(vars).forEach(k => root.style.setProperty(k, vars[k]));
    if (images.calendar) root.style.setProperty('--calendar-image', 'url("' + images.calendar + '")');
    else root.style.removeProperty('--calendar-image');
    try {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', t.bg);
    } catch (e) {}
    if (nativeAvailable) callNative('setSystemBars', t.bg, info.mode === 'light');
  }

  function applyImages() {
    const root = document.documentElement;
    if (images.wallpaper) {
      root.style.setProperty('--wallpaper-image', 'url("' + images.wallpaper + '")');
      document.body.classList.add('has-wallpaper');
    } else {
      root.style.removeProperty('--wallpaper-image');
      document.body.classList.remove('has-wallpaper');
    }
    if (images.calendar) root.style.setProperty('--calendar-image', 'url("' + images.calendar + '")');
    else root.style.removeProperty('--calendar-image');
    const brand = document.getElementById('brandIcon');
    if (brand) brand.innerHTML = images.icon ? '<img src="' + images.icon + '" alt="">' : ICONS.calendar;
    applyAppearance();
  }

  function applyFontZoom() {
    const z = U.clamp(Math.round(Number(state.settings.fontZoom) || 100), 80, 150);
    if (nativeAvailable) callNative('setTextZoom', z);
    try { document.documentElement.style.setProperty('--ui-font-zoom', String(z / 100)); } catch (e) {}
  }

  function toast(message, actionLabel, actionFn) {
    const host = document.getElementById('toastHost');
    if (!host) return;
    host.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span>' + U.esc(message) + '</span>';
    if (actionLabel && actionFn) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action';
      btn.setAttribute('data-action', 'toast-action');
      btn.textContent = actionLabel;
      el.appendChild(btn);
      ui.toastAction = actionFn;
    } else {
      ui.toastAction = null;
    }
    host.appendChild(el);
    if (ui.toastTimer) clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      ui.toastAction = null;
    }, actionLabel ? 5500 : 2400);
  }

  function askConfirm(message) {
    try { if (typeof window.confirm === 'function') return window.confirm(message); } catch (e) { return true; }
    return true;
  }

  function goalById(id) { return state.goals.find(g => g.id === id) || null; }
  function subGoalById(goalId, subId) {
    const g = goalById(goalId);
    return g ? (g.subGoals || []).find(s => s.id === subId) || null : null;
  }
  function goalTasks(goalId, subGoalId) {
    return S.activeTasks(state).filter(t => t.goalId === goalId && (!subGoalId || t.subGoalId === subGoalId));
  }
  function percentOf(tasks) {
    if (!tasks.length) return 0;
    return Math.round(tasks.filter(t => t.done).length / tasks.length * 100);
  }
  function habitById(id) { return (state.habits || []).find(h => h.id === id) || null; }
  function habitScheduleText(h) {
    const sch = S.habitSchedule(h);
    if (sch.type === 'weekly') return '每周 ' + sch.count + ' 次';
    if (sch.type === 'monthly') return '每月 ' + sch.count + ' 次';
    return U.weekdayList(sch.weekdays);
  }
  function habitMiniMeta(h) {
    const st = S.habitStats(h);
    return habitScheduleText(h) + (h.remindTime ? ' · ' + h.remindTime + ' 提醒' : '') + ' · ' + st.label + ' · 连续 ' + st.streak + ' ' + st.streakUnit;
  }
  function habitCardHtml(h) {
    const today = U.todayStr();
    const sch = S.habitSchedule(h);
    const st = S.habitStats(h);
    const records = h.records || [];
    const checked = records.indexOf(today) >= 0;
    let scheduled;
    if (sch.type === 'weekdays') scheduled = (sch.weekdays || []).indexOf(U.mondayIndex(today)) >= 0;
    else scheduled = !S.habitTargetMet(h, today);
    const goal = goalById(h.goalId);
    const meta = habitScheduleText(h) + (h.remindTime ? ' · ' + h.remindTime + ' 提醒' : '') + ' · ' + st.label + (goal ? ' · ' + U.esc(goal.title) : '');
    let strip = '';
    for (let i = 6; i >= 0; i--) {
      const d = U.addDays(today, -i);
      const done = records.indexOf(d) >= 0;
      const on = sch.type === 'weekdays' ? (sch.weekdays || []).indexOf(U.mondayIndex(d)) >= 0 : true;
      strip += '<button type="button" class="habit-day ' + (done ? 'done ' : '') + (on ? 'on ' : '') + (i === 0 ? 'today' : '') + '" data-action="toggle-habit" data-id="' + U.esc(h.id) + '" data-date="' + d + '" title="' + U.monthDay(d) + (done ? ' 已打卡' : ' 未打卡') + '"><span>' + TT.WEEK_SHORT[U.mondayIndex(d) - 1] + '</span><i></i></button>';
    }
    return '<div class="card habit-card">' +
      '<div class="habit-main">' +
      '<button type="button" class="habit-check ' + (checked ? 'done' : '') + '" data-action="toggle-habit" data-id="' + U.esc(h.id) + '" data-date="' + today + '" aria-label="' + (checked ? '取消今日打卡' : (scheduled ? '今日打卡' : '本周期已达标或今天不在计划内，仍可打卡')) + '">' + ICONS.check + '</button>' +
      '<button type="button" class="habit-info" data-action="open-habit" data-id="' + U.esc(h.id) + '">' +
      '<span class="habit-title">' + U.esc(h.title) + '</span>' +
      '<span class="habit-meta">' + meta + '</span>' +
      '</button>' +
      '<div class="habit-streak"><b>' + st.streak + '</b><small>' + st.streakUnit + '</small></div>' +
      '</div>' +
      '<div class="habit-week">' + strip + '</div>' +
      '</div>';
  }
  function renderHabitCards(habits) {
    if (!habits.length) return '<div class="empty-card habit-empty"><div class="empty-icon">' + ICONS.flame + '</div><strong>还没有习惯打卡</strong><p>把每天想坚持的小事建成打卡项，不用每次都新建任务</p><button class="btn-primary btn-sm" data-action="new-habit">新建打卡项</button></div>';
    return '<div class="habit-list">' + habits.map(habitCardHtml).join('') + '</div>';
  }
  // ---------- 目标 <-> 任务/打卡项 <-> 打卡 的联动 ----------
  function checkinScopeEvents() {
    const all = S.checkinEvents(state);
    return ui.checkinGoal ? all.filter(e => e.goalId === ui.checkinGoal) : all;
  }
  function eventsCountByDate(events) {
    const map = {};
    events.forEach(e => { map[e.date] = (map[e.date] || 0) + 1; });
    return map;
  }
  function renderGoalMiniHeat(events) {
    const today = U.todayStr();
    const start = U.addDays(U.startOfWeek(today), -49);
    const counts = eventsCountByDate(events);
    let cells = '';
    for (let week = 0; week < 8; week++) {
      for (let day = 0; day < 7; day++) {
        const date = U.addDays(start, week * 7 + day);
        const future = date > today;
        const count = future ? 0 : (counts[date] || 0);
        const level = count <= 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count >= 4 ? 4 : 3;
        cells += '<button type="button" class="mini-heat-cell ' + (level ? 'level' + level : '') + (date === today ? ' today' : '') + '" ' + (future ? 'disabled' : '') + ' data-action="heatmap-day" data-date="' + date + '" title="' + U.monthDay(date) + ' 打卡 ' + count + ' 次"></button>';
      }
    }
    return '<div class="mini-heat-wrap"><span class="mini-heat-label">最近 8 周</span><div class="mini-heat">' + cells + '</div></div>';
  }
  function goalActionRowHtml(a) {
    const today = U.todayStr();
    if (a.kind === 'task') {
      const t = a.ref;
      const time = t.start ? (t.start + '–' + t.end) : '待安排';
      return '<div class="task-row ' + (t.done ? 'done ' : '') + '">' +
        '<button class="check ' + (t.done ? 'checked' : '') + '" data-action="toggle-task" data-id="' + U.esc(t.id) + '" aria-label="' + (t.done ? '恢复未完成' : '标记完成') + '">' + ICONS.check + '</button>' +
        '<button class="row-main" data-action="open-task" data-id="' + U.esc(t.id) + '"><span class="row-time">' + U.esc(time) + '</span><span class="row-dot" style="--c:' + taskColor(t) + '"></span><span class="row-info"><span class="row-title">' + U.esc(t.title) + '</span></span></button>' +
        '</div>';
    }
    const h = a.ref;
    const checked = (h.records || []).indexOf(today) >= 0;
    const st = S.habitStats(h);
    const hmeta = habitScheduleText(h) + (h.remindTime ? ' · ' + h.remindTime + ' 提醒' : '') + ' · ' + st.label;
    return '<div class="task-row ' + (checked ? 'done ' : '') + '">' +
      '<button class="check ' + (checked ? 'checked' : '') + '" data-action="toggle-habit" data-id="' + U.esc(h.id) + '" data-date="' + today + '" aria-label="' + (checked ? '取消今日打卡' : '今日打卡') + '">' + ICONS.check + '</button>' +
      '<button class="row-main" data-action="open-habit" data-id="' + U.esc(h.id) + '"><span class="row-time">打卡项</span><span class="row-dot" style="--c:' + taskColor({ goalId: h.goalId }) + '"></span><span class="row-info"><span class="row-title">' + U.esc(h.title) + '</span><span class="row-meta-line">' + U.esc(hmeta) + '</span></span></button>' +
      '</div>';
  }
  function taskColor(task) {
    if (task && task.priority === 3) return '#e0454b';
    const g = goalById(task.goalId);
    return g && g.color ? g.color : '#4863eb';
  }
  function taskColorSoft(task) { return U.hexToRgba(taskColor(task), 0.14); }
  function selectedDateIsToday() { return state.selectedDate === U.todayStr(); }

  function eventRange(ev) {
    const s = new Date(ev.begin), e = new Date(Math.max(ev.begin, (ev.end || ev.begin) - 1));
    return {
      startDate: U.dateStr(s), endDate: U.dateStr(e),
      startTime: ev.allDay ? '全天' : U.pad(s.getHours()) + ':' + U.pad(s.getMinutes()),
      endTime: ev.allDay ? '' : U.pad(e.getHours()) + ':' + U.pad(e.getMinutes())
    };
  }
  function sysEventsForDate(date) {
    return (ui.sysEvents || []).filter(ev => {
      const r = eventRange(ev);
      return r.startDate <= date && date <= r.endDate;
    }).sort((a, b) => a.begin - b.begin);
  }
  function ensureSystemEvents(startDate, endDate, key) {
    if (isDesktop) return;
    if (!nativeAvailable || !window.Android.loadCalendarEvents) return;
    if (ui.calendarPermission === false) return;
    if (ui.sysLoadedKey === key || ui.sysPendingKey === key || ui.sysPendingKey) return;
    const a = U.parseDate(startDate); a.setHours(0, 0, 0, 0);
    const b = U.parseDate(endDate); b.setHours(23, 59, 59, 999);
    ui.sysPendingKey = key;
    callNative('loadCalendarEvents', a.getTime(), b.getTime());
  }

  // ================= render =================
  function render() {
    const oldScroll = window.scrollY;
    const timeline = document.getElementById('timelineScroll');
    if (timeline) ui.timelineScroll = timeline.scrollTop;
    updateHeader();
    const view = document.getElementById('view');
    if (!view) return;
    if (state.activeTab === 'goals' && ui.goalDetail) {
      const g = goalById(ui.goalDetail);
      view.innerHTML = g ? renderGoalDetail(g) : renderGoals();
    } else if (state.activeTab === 'today') view.innerHTML = renderToday();
    else if (state.activeTab === 'goals') view.innerHTML = renderGoals();
    else if (state.activeTab === 'calendar') view.innerHTML = renderCalendar();
    else if (state.activeTab === 'memo') view.innerHTML = renderMemoTab();
    else if (state.activeTab === 'checkin') view.innerHTML = renderCheckin();
    else if (state.activeTab === 'focus') view.innerHTML = renderFocus();
    else if (state.activeTab === 'all') view.innerHTML = renderAllTasks();
    else view.innerHTML = renderSettings();
    updateNav();
    renderFab();
    if (ui.sheet) renderSheet();
    requestAnimationFrame(function () {
      window.scrollTo(0, oldScroll);
      const scroller = document.getElementById('timelineScroll');
      if (scroller) {
        if (ui.timelineScroll != null) scroller.scrollTop = ui.timelineScroll;
        else {
          const base = state.selectedDate === U.todayStr() ? Math.max(0, (U.nowMin() / 60) * HOUR - HOUR * 2) : HOUR * 7;
          scroller.scrollTop = base;
        }
      }
      updateFocusDom();
      updateCountdownDom();
    });
  }

  function renderWithTop() { window.scrollTo(0, 0); render(); }

  function updateHeader() {
    const sub = document.getElementById('headerSub');
    if (!sub) return;
    const pending = S.activeTasks(state).filter(t => !t.done).length;
    if (state.activeTab === 'settings') sub.textContent = '外观 · 提醒 · 桌面';
    else if (state.activeTab === 'checkin') sub.textContent = '打卡统计与专注';
    else if (state.activeTab === 'memo') sub.textContent = state.memos.length + ' 条备忘 · 记录灵感';
    else if (state.activeTab === 'focus') sub.textContent = '专注与任务倒计时';
    else if (state.activeTab === 'goals') sub.textContent = state.goals.length + ' 个目标 · ' + pending + ' 项待办';
    else if (state.activeTab === 'all') sub.textContent = '搜索 · 筛选 · 排序';
    else sub.textContent = U.fullDate(state.selectedDate) + ' · ' + pending + ' 项待办';
  }

  function updateNav() {
    let active = state.activeTab;
    if (active === 'focus') active = 'checkin';
    if (active === 'all') active = '';
    let activeBtn = null;
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      const isActive = btn.getAttribute('data-tab') === active;
      btn.classList.toggle('active', isActive);
      if (isActive) activeBtn = btn;
    });
    if (activeBtn && activeBtn.scrollIntoView) {
      try { activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (e) {}
    }
  }

  function renderFab() {
    const host = document.getElementById('fabHost');
    if (!host) return;
    if (['focus', 'settings', 'checkin', 'all'].indexOf(state.activeTab) >= 0) { host.innerHTML = ''; return; }
    let label = '添加安排', action = 'fab-task';
    if (state.activeTab === 'memo') { label = '新建备忘'; action = 'new-memo'; }
    else if (state.activeTab === 'goals' && !ui.goalDetail) { label = '新建目标'; action = 'fab-goal'; }
    else if (state.activeTab === 'goals' && ui.goalDetail) { label = '添加任务'; action = 'fab-task'; }
    else if (state.activeTab === 'calendar') label = '添加任务';
    host.innerHTML = '<button class="fab" data-action="' + action + '" aria-label="' + label + '" title="' + label + '">' + ICONS.plus + '</button>';
  }

  // ---------- today ----------
  function renderToday() {
    const selected = state.selectedDate;
    ensureSystemEvents(selected, selected, 'day-' + selected);
    const tasks = S.tasksForDate(state, selected).filter(t => t.start);
    const unscheduled = S.unscheduledTasks(state);
    const overdue = S.overdueTasks(state);
    const done = tasks.filter(t => t.done).length;
    const percent = percentOf(tasks);
    const todayActive = selected === U.todayStr();
    const tomorrowActive = selected === U.tomorrowStr();
    const dayAfter = U.addDays(U.todayStr(), 2);
    let html = '<div class="date-nav">' +
      '<button class="nav-btn" data-action="shift-day" data-delta="-1" aria-label="前一天">' + ICONS.left + '</button>' +
      '<button class="date-center" data-action="today"><span class="date-main">' + (U.parseDate(selected).getMonth() + 1) + '月' + U.parseDate(selected).getDate() + '日</span><span class="date-sub">' + U.weekdayName(selected) + (todayActive ? '<span class="today-tag">今天</span>' : '') + '</span></button>' +
      '<button class="nav-btn" data-action="shift-day" data-delta="1" aria-label="后一天">' + ICONS.right + '</button>' +
      '</div>';
    html += '<div class="quick-row">' +
      '<button class="quick-chip ' + (todayActive ? 'active' : '') + '" data-action="quick-date" data-date="' + U.todayStr() + '">今天</button>' +
      '<button class="quick-chip ' + (tomorrowActive ? 'active' : '') + '" data-action="quick-date" data-date="' + U.tomorrowStr() + '">明天</button>' +
      '<button class="quick-chip ' + (selected === dayAfter ? 'active' : '') + '" data-action="quick-date" data-date="' + dayAfter + '">后天</button>' +
      '</div>';
    html += '<div class="segmented" style="margin-bottom:10px">' +
      '<button class="' + (state.view === 'day' ? 'active' : '') + '" data-action="switch-view" data-view="day">日时间轴</button>' +
      '<button class="' + (state.view === 'week' ? 'active' : '') + '" data-action="switch-view" data-view="week">周时间轴</button>' +
      '</div>';
    html += '<form id="quickAddForm" class="quick-add"><input id="quickAddInput" type="text" maxlength="80" placeholder="快速添加任务，标题就行"><button type="submit" aria-label="快速添加">' + ICONS.plus + '</button></form>';
    html += '<div class="summary-row">' +
      '<span class="chip">共 <strong>' + tasks.length + '</strong> 项</span>' +
      '<span class="chip good">完成 <strong>' + percent + '%</strong></span>' +
      (unscheduled.length ? '<span class="chip accent">待安排 <strong>' + unscheduled.length + '</strong> 项</span>' : '') +
      (overdue.length ? '<button class="chip danger" data-action="open-overdue">逾期 <strong>' + overdue.length + '</strong> 项</button>' : '') +
      (tasks.length && done === tasks.length ? '<span class="chip good">全部完成</span>' : '') +
      '</div>';
    if (state.view === 'week') {
      html += renderWeekTimeline();
    } else {
      const layoutOpen = '<div class="today-layout"><div class="today-main">';
      html += layoutOpen + '<div class="timeline-scroll" id="timelineScroll"><div class="timeline-inner">' +
        '<div class="timeline-hours">' + Array.from({ length: 24 }, (_, h) => '<span class="hour-label" style="top:' + h * HOUR + 'px">' + U.pad(h) + ':00</span>').join('') + '</div>' +
        '<div class="timeline-track" data-date="' + selected + '">' + renderTimelineBlocks(tasks, selected) + nowLine(selected) + '</div>' +
        '</div></div>' +
        '<div class="section-note" style="text-align:center">长按任务拖动改时间 · 拖上下边缘改时长 · 点空白添加</div>' +
        (tasks.length ? '' : '<div class="empty-card" style="margin-top:10px"><div class="empty-icon">' + ICONS.calendar + '</div><strong>这一天还没有时间轴安排</strong><p>点右下角添加，或直接点时间轴空格</p><button class="btn-primary btn-sm" data-action="fab-task">添加安排</button></div>') +
        '</div>';
      html += '<div class="today-side">';
      const sys = sysEventsForDate(selected).filter(ev => ev.allDay || true);
      if (sys.length) {
        html += '<div class="section-title"><h2>系统日历</h2><span class="count">' + sys.length + ' 项</span></div><div class="card sys-event-list">' +
          sys.map(ev => {
            const r = eventRange(ev);
            return '<button class="sys-event-row" data-action="open-sys-event" data-event-id="' + U.esc(ev.eventId) + '"><span class="sys-dot" style="background:' + U.esc(ev.calendarColor || '#4863eb') + '"></span><span class="sys-event-time">' + U.esc(r.startTime + (r.endTime ? '–' + r.endTime : '')) + '</span><span class="sys-event-title">' + U.esc(ev.title || '未命名日程') + '</span><span class="sys-badge">系统</span></button>';
          }).join('') + '</div>';
        html += '<div class="section-note">系统日历仅展示，点击可跳转系统日历查看。</div>';
      }
      if (unscheduled.length) {
        html += '<div class="unscheduled"><div class="section-title"><h2>待安排</h2><span class="count">' + unscheduled.length + ' 项</span></div><div class="card task-list">' + renderTaskRows(unscheduled, { showDate: false }) + '</div></div>';
      }
      html += '</div></div>';
    }
    return '<div class="view">' + html + '</div>';
  }

  function nowLine(date) {
    if (date !== U.todayStr()) return '';
    const min = U.nowMin();
    return '<div class="now-line" style="top:' + (min / 60 * HOUR) + 'px"><span>现在 ' + U.minToTime(min) + '</span></div>';
  }

  function assignLanes(items) {
    const sorted = items.map(function (t) {
      return Object.assign({}, t, { startMin: U.timeToMin(t.start), endMin: U.timeToMin(t.end) });
    }).sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
    const result = [];
    let cluster = [], clusterEnd = -1;
    function flush() {
      if (!cluster.length) return;
      const lanes = [];
      cluster.forEach(t => {
        let lane = -1;
        for (let i = 0; i < lanes.length; i++) if (lanes[i] <= t.startMin) { lane = i; break; }
        if (lane < 0) { lane = lanes.length; lanes.push(0); }
        lanes[lane] = t.endMin;
        t.lane = lane;
      });
      cluster.forEach(t => { t.lanes = lanes.length; result.push(t); });
      cluster = []; clusterEnd = -1;
    }
    sorted.forEach(t => {
      if (cluster.length && t.startMin >= clusterEnd) flush();
      cluster.push(t); clusterEnd = Math.max(clusterEnd, t.endMin);
    });
    flush();
    return result;
  }

  function renderTimelineBlocks(tasks, date) {
    const items = tasks.map(t => ({ kind: 'task', ref: t, start: t.start, end: t.end }));
    sysEventsForDate(date).forEach(ev => {
      if (ev.allDay) return;
      const r = eventRange(ev);
      let start = r.startTime === '全天' ? '00:00' : r.startTime;
      let end = r.endTime || '23:59';
      if (r.startDate < date) start = '00:00';
      if (r.endDate > date) end = '23:59';
      if (!start || !end || U.timeToMin(end) <= U.timeToMin(start)) end = '23:59';
      items.push({ kind: 'system', ref: ev, start: start, end: end });
    });
    return assignLanes(items).map(item => {
      const top = U.timeToMin(item.start) / 60 * HOUR;
      const height = Math.max((U.timeToMin(item.end) - U.timeToMin(item.start)) / 60 * HOUR, 26);
      const lane = item.lane || 0, lanes = item.lanes || 1;
      const left = lane / lanes * 100, width = 100 / lanes;
      const compact = height < 40;
      if (item.kind === 'system') {
        const ev = item.ref;
        const color = ev.calendarColor || '#4863eb';
        return '<div class="task-block sys-block ' + (compact ? 'compact' : '') + '" data-action="open-sys-event" data-event-id="' + U.esc(ev.eventId) + '" style="top:' + top + 'px;height:' + height + 'px;left:calc(' + left + '% + 1px);width:calc(' + width + '% - 2px);--c:' + color + ';--soft:' + U.hexToRgba(color, .12) + '">' +
          '<span class="tb-time">' + item.start + '–' + item.end + '</span><span class="tb-title" data-time="' + item.start + '–' + item.end + '">' + U.esc(ev.title || '系统日程') + '</span><span class="sys-badge tb-badge">系统</span></div>';
      }
      const t = item.ref;
      const color = taskColor(t), soft = taskColorSoft(t);
      const timeText = t.start + '–' + t.end;
      let badges = '';
      if (t.priority > 0) badges += '<span class="pri-dot p' + t.priority + '" title="' + U.priorityMeta(t.priority).label + '优先级">' + ICONS.flag + '</span>';
      if (t.repeat) badges += '<span class="rep-dot" title="' + U.esc(TT.formatRepeat(t.repeat)) + '">' + ICONS.repeat + '</span>';
      return '<div class="task-block ' + (t.done ? 'done ' : '') + (compact ? 'compact' : '') + '" data-action="open-task" data-id="' + U.esc(t.id) + '" style="top:' + top + 'px;height:' + height + 'px;left:calc(' + left + '% + 1px);width:calc(' + width + '% - 2px);--c:' + color + ';--soft:' + soft + '">' +
        '<span class="tb-time">' + timeText + (badges ? ' ' + badges : '') + '</span><span class="tb-title" data-time="' + timeText + '">' + U.esc(t.title) + '</span>' +
        '<button class="block-check ' + (t.done ? 'checked' : '') + '" data-action="toggle-task" data-id="' + U.esc(t.id) + '" aria-label="' + (t.done ? '恢复未完成' : '完成打卡') + '">' + ICONS.check + '</button></div>';
    }).join('');
  }

  function renderWeekTimeline() {
    const start = U.startOfWeek(state.selectedDate);
    const days = Array.from({ length: 7 }, (_, i) => U.addDays(start, i));
    let html = '<div class="week-toolbar"><button class="nav-btn" data-action="shift-week" data-delta="-1">' + ICONS.left + '</button><div class="week-range"><strong>' + U.monthDay(days[0]) + ' – ' + U.monthDay(days[6]) + '</strong><span>' + days.reduce((n, d) => n + S.tasksForDate(state, d).length, 0) + ' 项安排</span></div><button class="nav-btn" data-action="shift-week" data-delta="1">' + ICONS.right + '</button></div>';
    html += '<div class="week-scroll"><div class="week-grid"><div class="week-head">';
    days.forEach(d => {
      html += '<div class="wk-day ' + (d === U.todayStr() ? 'today' : '') + '"><span>' + U.weekdayName(d).replace('周', '') + '</span><b>' + U.parseDate(d).getDate() + '</b></div>';
    });
    html += '</div><div class="week-body"><div class="week-hours">' + Array.from({ length: 24 }, (_, h) => '<span class="h" style="top:' + h * WEEK_HOUR + 'px">' + U.pad(h) + '</span>').join('') + '</div><div class="week-cols">';
    days.forEach(d => {
      const list = S.tasksForDate(state, d).filter(t => t.start);
      html += '<div class="week-col" data-date="' + d + '">';
      list.forEach(t => {
        const top = U.timeToMin(t.start) / 60 * WEEK_HOUR;
        const height = Math.max((U.timeToMin(t.end) - U.timeToMin(t.start)) / 60 * WEEK_HOUR, 18);
        html += '<div class="week-task ' + (t.done ? 'done' : '') + '" data-action="open-task" data-id="' + U.esc(t.id) + '" style="top:' + top + 'px;height:' + height + 'px;--c:' + taskColor(t) + ';--soft:' + taskColorSoft(t) + '"><b>' + U.esc(t.title) + '</b><span>' + t.start + '</span></div>';
      });
      html += '</div>';
    });
    html += '</div></div></div></div><div class="section-note" style="text-align:center;margin-top:8px">点周视图空白处可按时间添加任务</div>';
    return html;
  }

  function renderTaskRows(tasks, opts) {
    opts = opts || {};
    if (!tasks.length) return '<div class="section-note" style="padding:8px 2px">还没有任务</div>';
    return tasks.map(t => {
      const goal = goalById(t.goalId);
      const sub = subGoalById(t.goalId, t.subGoalId);
      let subText = '';
      if (goal && sub) subText = goal.title + ' / ' + sub.title;
      else if (goal) subText = goal.title;
      const dateText = opts.showDate && t.date ? U.monthDay(t.date) + ' ' : '';
      const timeText = t.start ? dateText + t.start + '–' + t.end : (t.date ? dateText + '待安排' : '待安排');
      const isOverdue = !t.done && t.date && t.date < U.todayStr();
      let meta = '';
      if (t.priority > 0) meta += '<span class="pri-flag p' + t.priority + '">' + ICONS.flag + U.priorityMeta(t.priority).label + '</span>';
      if (t.repeat) meta += '<span class="meta-chip repeat-chip">' + ICONS.repeat + U.esc(TT.formatRepeat(t.repeat)) + '</span>';
      if (t.subtasks && t.subtasks.length) {
        const sd = t.subtasks.filter(x => x.done).length;
        meta += '<span class="meta-chip">' + sd + '/' + t.subtasks.length + ' 子任务</span>';
      }
      if (t.tags && t.tags.length) meta += t.tags.slice(0, 3).map(tag => '<span class="tag-chip" style="--tc:' + U.tagColor(tag) + '">#' + U.esc(tag) + '</span>').join('');
      if (subText) meta += '<span class="meta-chip">' + U.esc(subText) + '</span>';
      if (t.reminders && t.reminders.length) meta += '<span class="meta-chip">提醒×' + t.reminders.length + '</span>';
      return '<div class="task-row ' + (t.done ? 'done ' : '') + (isOverdue ? 'overdue ' : '') + 'priority-' + (t.priority || 0) + '">' +
        '<button class="check ' + (t.done ? 'checked' : '') + '" data-action="toggle-task" data-id="' + U.esc(t.id) + '" aria-label="' + (t.done ? '恢复未完成' : '标记完成') + '">' + ICONS.check + '</button>' +
        '<button class="row-main" data-action="open-task" data-id="' + U.esc(t.id) + '">' +
        '<span class="row-time">' + U.esc(timeText) + '</span><span class="row-dot" style="--c:' + taskColor(t) + '"></span>' +
        '<span class="row-info"><span class="row-title">' + U.esc(t.title) + '</span>' + (meta ? '<span class="row-meta-line">' + meta + '</span>' : '') + '</span>' +
        '</button></div>';
    }).join('');
  }

  // ---------- all tasks ----------
  function renderAllTasks() {
    const statuses = [['all', '全部'], ['todo', '待办'], ['overdue', '逾期'], ['today', '今天'], ['week', '未来 7 天'], ['done', '已完成']];
    const priorities = [['all', '全部优先级'], ['3', '高'], ['2', '中'], ['1', '低'], ['0', '无']];
    const initialList = S.filterTasks(state, { query: ui.allQuery, status: ui.allStatus, priority: ui.allPriority, tag: ui.allTag, sort: ui.allSort });
    let html = '<div class="section-title page-title"><button class="back-btn" data-action="exit-all" aria-label="返回">' + ICONS.left + '</button><h2 style="margin-left:8px">全部任务</h2><span class="count" id="allCount">' + initialList.length + ' 项</span></div>';
    html += '<div class="search-box">' + ICONS.search + '<input id="allSearch" type="search" placeholder="搜索任务、备注、标签、目标" value="' + U.esc(ui.allQuery) + '"></div>';
    html += '<div class="filter-row"><div class="filter-scroll">' + statuses.map(s => '<button class="quick-chip ' + (ui.allStatus === s[0] ? 'active' : '') + '" data-action="all-status" data-value="' + s[0] + '">' + s[1] + '</button>').join('') + '</div></div>';
    html += '<div class="filter-row"><div class="filter-scroll">' + priorities.map(p => '<button class="quick-chip ' + (String(ui.allPriority) === p[0] ? 'active' : '') + '" data-action="all-priority" data-value="' + p[0] + '">' + p[1] + '</button>').join('') + '</div></div>';
    if (state.tags.length) {
      html += '<div class="filter-row"><div class="filter-scroll"><button class="quick-chip ' + (ui.allTag === 'all' ? 'active' : '') + '" data-action="all-tag" data-value="all">全部标签</button>' + state.tags.map(tag => '<button class="quick-chip ' + (ui.allTag === tag ? 'active' : '') + '" data-action="all-tag" data-value="' + U.esc(tag) + '">#' + U.esc(tag) + '</button>').join('') + '</div></div>';
    }
    html += '<div class="all-toolbar"><label>排序 <select id="allSort"><option value="time"' + (ui.allSort === 'time' ? ' selected' : '') + '>按时间</option><option value="priority"' + (ui.allSort === 'priority' ? ' selected' : '') + '>按优先级</option><option value="created"' + (ui.allSort === 'created' ? ' selected' : '') + '>按创建时间</option><option value="title"' + (ui.allSort === 'title' ? ' selected' : '') + '>按标题</option></select></label><button class="text-link" data-action="all-reset">重置筛选</button></div>';
    html += '<div id="allList">' + renderAllList(initialList) + '</div>';
    return '<div class="view">' + html + '</div>';
  }

  function renderAllList(providedList) {
    const list = providedList || S.filterTasks(state, { query: ui.allQuery, status: ui.allStatus, priority: ui.allPriority, tag: ui.allTag, sort: ui.allSort });
    const count = document.getElementById('allCount');
    if (count) count.textContent = list.length + ' 项';
    if (!list.length) return '<div class="empty-card"><div class="empty-icon">' + ICONS.list + '</div><strong>没有符合条件的任务</strong><p>调整搜索词或筛选条件试试</p></div>';
    return '<div class="card task-list all-list">' + renderTaskRows(list, { showDate: true }) + '</div>';
  }

  // ---------- goals ----------
  function renderGoals() {
    const active = S.activeTasks(state);
    const total = active.length;
    const done = active.filter(t => t.done).length;
    const pct = total ? Math.round(done / total * 100) : 0;
    const overallStreak = S.eventsStreak(S.checkinEvents(state));
    let todayTotal = 0, todayDone = 0;
    state.goals.forEach(g => {
      const acts = S.todayActionsForGoal(state, g.id);
      todayTotal += acts.length;
      todayDone += acts.filter(a => a.done).length;
    });
    let html = '<div class="section-title"><h2>目标</h2><button class="text-link" data-action="fab-goal">+ 新建目标</button></div>';
    html += '<div class="card pad" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-end"><div><div class="stat-label">总完成率</div><div class="stat-value">' + pct + '<small>%</small></div></div><div style="text-align:right;font-size:11px;color:var(--muted)">' + done + ' / ' + total + ' 个任务<br>' + state.goals.length + ' 个大目标</div></div><div class="progress-line" style="margin-top:10px"><i style="width:' + pct + '%"></i></div><div class="goal-meta" style="margin-top:8px"><span>连续打卡 ' + overallStreak + ' 天</span><span>今日目标行动 ' + todayDone + ' / ' + todayTotal + '</span></div></div>';
    if (!state.goals.length) {
      html += '<div class="empty-card"><div class="empty-icon">' + ICONS.target + '</div><strong>还没有大目标</strong><p>先写下一个大目标，再往下拆小目标和任务</p><button class="btn-primary btn-sm" data-action="fab-goal">新建目标</button></div>';
      return '<div class="view">' + html + '</div>';
    }
    html += state.goals.map(g => {
      const tasks = goalTasks(g.id);
      const gp = percentOf(tasks);
      const d = tasks.filter(t => t.done).length;
      const streak = S.eventsStreak(S.eventsForGoal(state, g.id));
      return '<button class="card goal-card" data-action="open-goal" data-id="' + U.esc(g.id) + '" style="display:block;width:100%;text-align:left;--goal:' + g.color + '">' +
        '<div class="goal-top"><div class="goal-name"><h3>' + U.esc(g.title) + '</h3><p>' + (g.note ? U.esc(g.note) : ((g.subGoals || []).length + ' 个小目标')) + '</p></div><div class="percent">' + gp + '%</div></div>' +
        '<div class="progress-line"><i style="width:' + gp + '%"></i></div>' +
        '<div class="goal-meta"><span>' + (g.subGoals || []).length + ' 个小目标</span><span>' + d + ' / ' + tasks.length + ' 个任务</span><span>连续打卡 ' + streak + ' 天</span></div></button>';
    }).join('');
    return '<div class="view">' + html + '</div>';
  }

  function renderGoalDetail(g) {
    const tasks = goalTasks(g.id);
    const pct = percentOf(tasks);
    const direct = tasks.filter(t => !t.subGoalId);
    let html = '<div class="card goal-detail-head" style="--goal:' + g.color + '"><button class="back-btn" data-action="back-goals">' + ICONS.left + '</button><div class="detail-title"><h2>' + U.esc(g.title) + '</h2><p>' + (g.note ? U.esc(g.note) : '把大目标拆成能做的小步') + '</p></div><div class="percent" style="font-size:20px">' + pct + '%</div></div>';
    html += '<div class="card pad" style="margin-bottom:11px"><div class="progress-line"><i style="width:' + pct + '%"></i></div><div class="goal-meta"><span>已完成 ' + tasks.filter(t => t.done).length + ' / ' + tasks.length + '</span><button class="text-link" data-action="edit-goal" data-id="' + U.esc(g.id) + '" style="padding:0">编辑目标</button></div></div>';
    const goalHabits = (state.habits || []).filter(h => h.goalId === g.id);
    const goalEvents = S.eventsForGoal(state, g.id);
    const goalStreak = S.eventsStreak(goalEvents);
    const goalWeek = S.eventsWeekCount(goalEvents);
    const todayActs = S.todayActionsForGoal(state, g.id);
    const todayDone = todayActs.filter(a => a.done).length;
    html += '<div class="card pad goal-checkin-card" style="margin-bottom:11px"><strong style="font-size:13px">行动打卡</strong><div class="goal-checkin-stats"><span>连续行动 <b>' + goalStreak + '</b> 天</span><span>本周 <b>' + goalWeek + '</b> 次</span><span>累计 <b>' + goalEvents.length + '</b> 次</span></div>' + renderGoalMiniHeat(goalEvents) + '</div>';
    html += '<div class="section-title"><h2>今日行动</h2><span class="count">' + todayDone + ' / ' + todayActs.length + '</span></div>';
    html += todayActs.length ? '<div class="card task-list goal-today-list">' + todayActs.map(goalActionRowHtml).join('') + '</div>' : '<div class="section-note" style="padding:4px 2px 10px">今天没有这个目标的行动安排</div>';
    html += '<div class="section-title"><h2>打卡项</h2><span class="count">' + goalHabits.length + ' 项</span></div>';
    if (goalHabits.length) {
      html += '<div class="card habit-mini-list">' + goalHabits.map(h => '<button class="habit-mini-row" data-action="open-habit" data-id="' + U.esc(h.id) + '"><span class="habit-mini-main"><strong>' + U.esc(h.title) + '</strong><span>' + U.esc(habitMiniMeta(h)) + '</span></span><span class="settings-arrow">›</span></button>').join('') + '</div>';
    }
    html += '<button class="add-inline" data-action="new-habit" data-goal="' + U.esc(g.id) + '">+ 为这个目标添加打卡项</button>';
    (g.subGoals || []).forEach(s => {
      const st = tasks.filter(t => t.subGoalId === s.id);
      const sp = percentOf(st);
      html += '<div class="card subgoal-card"><div class="subgoal-head"><strong>' + U.esc(s.title) + '</strong><span class="percent">' + sp + '%</span></div>' + (s.note ? '<div class="subgoal-note">' + U.esc(s.note) + '</div>' : '') + '<div class="progress-line"><i style="width:' + sp + '%"></i></div>';
      html += '<div class="task-list goal-tasks">' + renderTaskRows(st, { showDate: false }) + '</div>';
      html += '<button class="add-inline" data-action="add-task-inline" data-goal="' + U.esc(g.id) + '" data-sub="' + U.esc(s.id) + '">+ 给这个小目标加任务</button></div>';
    });
    if (direct.length) {
      html += '<div class="section-title"><h2>直接挂在目标下的任务</h2><span class="count">' + direct.length + ' 项</span></div><div class="card task-list" style="padding:0 14px">' + renderTaskRows(direct, { showDate: false }) + '</div>';
    }
    html += '<button class="add-inline" style="margin-top:12px" data-action="new-subgoal" data-goal="' + U.esc(g.id) + '">+ 新建小目标</button>';
    html += '<button class="add-inline" data-action="add-task-inline" data-goal="' + U.esc(g.id) + '">+ 给大目标加一个任务</button>';
    return '<div class="view">' + html + '</div>';
  }

  // ---------- calendar ----------
  function renderCalendar() {
    const anchor = ui.calMonth || firstOfMonth(state.selectedDate);
    const year = anchor.getFullYear(), month = anchor.getMonth();
    const first = new Date(year, month, 1);
    const gridStart = U.parseDate(U.startOfWeek(U.dateStr(first)));
    const days = Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      return U.dateStr(d);
    });
    ensureSystemEvents(days[0], days[41], 'cal-' + year + '-' + month);
    let html = '<div class="section-title"><h2>日历</h2><div class="cal-actions">' + (isDesktop ? '' : '<button class="text-link" data-action="request-calendar">系统日历</button>') + '<button class="text-link" data-action="pick-calendar">背景图</button><button class="text-link" data-action="calendar-today">今天</button></div></div>';
    html += '<div class="calendar-layout"><div class="cal-main">';
    html += '<div class="card calendar-card ' + (images.calendar ? 'has-calendar mode-' + (state.settings.calendarMode || 'cover') : '') + '"><div class="cal-head"><button class="nav-btn" data-action="calendar-prev">' + ICONS.left + '</button><div class="cal-title">' + year + '年' + (month + 1) + '月</div><button class="nav-btn" data-action="calendar-next">' + ICONS.right + '</button></div>';
    html += '<div class="cal-week">' + TT.WEEK_SHORT.map(w => '<span>' + w + '</span>').join('') + '</div><div class="cal-grid">';
    days.forEach(d => {
      const inMonth = U.parseDate(d).getMonth() === month;
      const list = S.tasksForDate(state, d);
      const sys = sysEventsForDate(d);
      let dots = list.slice(0, 3).map(t => '<i style="background:' + taskColor(t) + '"></i>').join('');
      if (sys.length) dots += '<i class="sys" style="border-color:' + U.esc(sys[0].calendarColor || '#4863eb') + '"></i>';
      html += '<button class="cal-cell ' + (inMonth ? '' : 'other ') + (d === U.todayStr() ? 'today ' : '') + (d === state.selectedDate ? 'selected' : '') + '" data-action="cal-select" data-date="' + d + '"><span class="num">' + U.parseDate(d).getDate() + '</span><span class="dots">' + dots + '</span></button>';
    });
    html += '</div></div>';
    if (!isDesktop && ui.calendarPermission === false) {
      html += '<div class="card pad sys-cal-card"><strong>接入系统日历</strong><p>授权后可在月历和日时间轴里只读查看系统日程，不影响现有任务。</p><button class="btn-primary btn-sm" data-action="request-calendar">授权读取系统日历</button></div>';
    }
    html += '</div><div class="cal-side">';
    const selTasks = S.tasksForDate(state, state.selectedDate);
    const selSys = sysEventsForDate(state.selectedDate);
    html += '<div class="cal-list-head"><strong>' + U.fullDate(state.selectedDate) + '</strong><span>' + (selTasks.length + selSys.length ? (selTasks.length + selSys.length) + ' 项安排' : '没有安排') + '</span></div>';
    html += '<div class="card task-list" style="padding:0 14px">' + (selTasks.length ? renderTaskRows(selTasks, { showDate: false }) : '<div class="section-note" style="padding:12px 2px">这一天暂时空着，可以点右下角添加任务。</div>') + '</div>';
    if (selSys.length) {
      html += '<div class="section-title"><h2>系统日程</h2><span class="count">' + selSys.length + ' 项</span></div><div class="card sys-event-list">';
      selSys.forEach(ev => {
        const r = eventRange(ev);
        html += '<button class="sys-event-row" data-action="open-sys-event" data-event-id="' + U.esc(ev.eventId) + '"><span class="sys-dot" style="background:' + U.esc(ev.calendarColor || '#4863eb') + '"></span><span class="sys-event-time">' + U.esc(r.startTime + (r.endTime ? '–' + r.endTime : '')) + '</span><span class="sys-event-title">' + U.esc(ev.title || '未命名日程') + (ev.location ? ' · ' + U.esc(ev.location) : '') + '</span><span class="sys-badge">系统</span></button>';
      });
      html += '</div>';
    }
    html += '<button class="add-inline" style="margin-top:10px" data-action="open-day">在日时间轴里查看这一天</button>';
    html += '</div></div>';
    return '<div class="view">' + html + '</div>';
  }

  // ---------- focus ----------
  function renderFocus() {
    const f = ui.focus;
    const ringA = state.settings.accent || '#4863eb';
    const ringB = state.settings.accent2 || '#7a58ee';
    const total = f.duration || 1500;
    const progress = U.clamp(f.remaining / total, 0, 1);
    const circumference = 2 * Math.PI * 92;
    const offset = circumference * (1 - progress);
    const undone = S.activeTasks(state).filter(t => !t.done).sort((a, b) => {
      const da = a.date ? a.date + a.start : '9999';
      const db = b.date ? b.date + b.start : '9999';
      return da.localeCompare(db);
    });
    let html = '<div class="section-title" style="justify-content:flex-start"><button class="back-btn" data-action="back-checkin" aria-label="返回打卡">' + ICONS.left + '</button><h2 style="margin-left:8px">专注</h2><span class="count" style="margin-left:auto">让时间真正属于你</span></div>';
    html += '<div class="card focus-card"><div class="focus-ring-wrap"><svg class="focus-ring" viewBox="0 0 230 230"><defs><linearGradient id="focusGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="' + ringA + '"/><stop offset="100%" stop-color="' + ringB + '"/></linearGradient></defs><circle class="bg" cx="115" cy="115" r="92"></circle><circle class="fg" id="focusRing" cx="115" cy="115" r="92" stroke-dasharray="' + circumference.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"></circle></svg><div class="focus-center"><div class="focus-time" id="focusTime">' + focusClock(f.remaining) + '</div><div class="focus-label" id="focusLabel">' + (f.running ? '保持专注' : '准备开始') + '</div></div></div><div class="focus-side"><div class="focus-presets">' +
      [[1500, '25 分'], [2700, '45 分'], [3600, '60 分'], [300, '休息 5 分']].map(p => '<button class="preset ' + (f.duration === p[0] ? 'active' : '') + '" data-action="focus-preset" data-seconds="' + p[0] + '">' + p[1] + '</button>').join('') +
      '</div><div class="focus-actions"><button class="btn-primary" data-action="focus-start">' + (f.running ? '暂停' : '开始专注') + '</button><button class="btn-ghost" data-action="focus-reset">重置</button></div><div class="focus-task"><span style="color:var(--muted);font-size:12px">关联任务</span><select id="focusTask"><option value="">不关联任务</option>' + undone.map(t => '<option value="' + U.esc(t.id) + '" ' + (f.taskId === t.id ? 'selected' : '') + '>' + (t.date ? U.monthDay(t.date) + ' ' + (t.start || '') + ' ' : '') + U.esc(t.title) + '</option>').join('') + '</select></div></div></div>';
    html += '<div class="countdown-card card" id="countdownCard"><div class="countdown-icon">' + ICONS.clock + '</div><div class="countdown-body"><strong id="countdownTitle">任务倒计时</strong><span id="countdownText">选择一个任务查看剩余时间</span></div><div class="countdown-big" id="countdownValue">--</div></div>';
    html += '<div class="stats-grid" style="margin-top:11px"><div class="card stat-card"><div class="stat-label">累计专注</div><div class="stat-value">' + Math.round(focusMinutesToday()) + '<small>分钟</small></div><div class="stat-foot">累计记录</div></div><div class="card stat-card"><div class="stat-label">专注次数</div><div class="stat-value">' + (state.stats.focusSessions || 0) + '<small>次</small></div><div class="stat-foot">已完成轮次</div></div></div>';
    html += '</div>';
    return '<div class="view">' + html + '</div>';
  }

  function focusClock(seconds) {
    const s = Math.max(0, Math.round(seconds));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? (h + ':' + U.pad(m) + ':' + U.pad(sec)) : (U.pad(m) + ':' + U.pad(sec));
  }
  function selectedFocusTask() {
    if (!ui.focus.taskId) return null;
    return state.tasks.find(t => t.id === ui.focus.taskId && !t.deletedAt) || null;
  }
  function updateFocusDom() {
    const timeEl = document.getElementById('focusTime');
    if (!timeEl) return;
    const f = ui.focus;
    timeEl.textContent = focusClock(f.remaining);
    const label = document.getElementById('focusLabel');
    if (label) label.textContent = f.running ? '保持专注' : (f.remaining === f.duration ? '准备开始' : '已暂停');
    const ring = document.getElementById('focusRing');
    if (ring) {
      const circumference = 2 * Math.PI * 92;
      ring.setAttribute('stroke-dashoffset', (circumference * (1 - U.clamp(f.remaining / (f.duration || 1500), 0, 1))).toFixed(1));
    }
    const btn = document.querySelector('[data-action="focus-start"]');
    if (btn) btn.textContent = f.running ? '暂停' : '开始专注';
  }
  function updateCountdownDom() {
    const title = document.getElementById('countdownTitle');
    if (!title) return;
    let task = selectedFocusTask();
    if (!task) {
      const list = S.activeTasks(state).filter(t => !t.done && t.date && t.start).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
      task = list[0] || null;
    }
    const text = document.getElementById('countdownText');
    const value = document.getElementById('countdownValue');
    if (!task) {
      title.textContent = '任务倒计时';
      if (text) text.textContent = '还没有待办任务';
      if (value) value.textContent = '--';
      return;
    }
    title.textContent = task.title;
    if (!task.date || !task.start || !task.end) {
      if (text) text.textContent = '这个任务还没有安排时间';
      if (value) value.textContent = '待安排';
      return;
    }
    const start = U.dateTime(task.date, task.start), end = U.dateTime(task.date, task.end);
    const now = new Date();
    let label = '', val = '';
    if (start && now < start) { label = U.monthDay(task.date) + ' ' + task.start + ' 开始'; val = U.formatDuration((start - now) / 1000); }
    else if (end && now < end) { label = '进行中 · ' + task.start + '–' + task.end; val = U.formatDuration((end - now) / 1000); }
    else { label = '已结束 · ' + task.start + '–' + task.end; val = '结束'; }
    if (text) text.textContent = label;
    if (value) value.textContent = val;
  }

  // ---------- memo tab ----------
  function renderMemoTab() {
    const memorized = state.memos.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
    const q = ui.memoSearch.trim().toLowerCase();
    const memos = q ? memorized.filter(m => (m.title + ' ' + m.content).toLowerCase().includes(q)) : memorized;
    let html = '<div class="section-title"><h2>备忘录</h2><button class="text-link" data-action="new-memo">+ 新建备忘</button></div>';
    html += '<div class="search-box">' + ICONS.search + '<input id="memoSearch" type="search" placeholder="搜索备忘录" value="' + U.esc(ui.memoSearch) + '"></div>';
    html += '<div id="memoList">' + renderMemoItems(memos) + '</div>';
    return '<div class="view">' + html + '</div>';
  }
  function renderMemoItems(memos) {
    if (!memos.length) return '<div class="empty-card"><div class="empty-icon">' + ICONS.note + '</div><strong>' + (ui.memoSearch ? '没有找到相关备忘' : '还没有备忘录') + '</strong><p>记录灵感、会议要点或临时想法</p><button class="btn-primary btn-sm" data-action="new-memo">新建备忘</button></div>';
    return memos.map(m => '<div class="card memo-card" data-action="open-memo" data-id="' + U.esc(m.id) + '"><div class="memo-top"><div class="memo-title">' + U.esc(m.title) + '</div><button class="pin-btn ' + (m.pinned ? 'on' : '') + '" data-action="pin-memo" data-id="' + U.esc(m.id) + '" aria-label="置顶">' + (m.pinned ? '★' : '☆') + '</button></div><div class="memo-body">' + U.esc(m.content || '空白备忘') + '</div><div class="memo-foot"><span>' + U.monthDay(U.dateStr(new Date(m.updatedAt || Date.now()))) + '</span><span>' + (m.pinned ? '已置顶' : '点按编辑') + '</span></div></div>').join('');
  }

  // ---------- check-in tab ----------
  function completedToday() {
    return S.eventsForDate(S.checkinEvents(state), U.todayStr()).length;
  }
  function streakDays() {
    return S.eventsStreak(S.checkinEvents(state));
  }
  function focusMinutesToday() { return Number(state.stats.focusMinutes) || 0; }
  function completionCount(date) {
    return S.eventsForDate(S.checkinEvents(state), date).length;
  }
  function renderHeatmap(events) {
    events = events || S.checkinEvents(state);
    const today = U.todayStr();
    const start = U.addDays(U.startOfWeek(today), -49);
    const counts = eventsCountByDate(events);
    let cells = '';
    for (let week = 0; week < 8; week++) {
      for (let day = 0; day < 7; day++) {
        const date = U.addDays(start, week * 7 + day);
        const future = date > today;
        const count = future ? 0 : (counts[date] || 0);
        const level = count <= 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count >= 4 ? 4 : 3;
        cells += '<button class="heatmap-cell ' + (level ? 'level' + level : '') + (date === today ? ' today' : '') + '" ' + (future ? 'disabled' : '') + ' data-action="heatmap-day" data-date="' + date + '" aria-label="' + U.monthDay(date) + ' 打卡 ' + count + ' 次"></button>';
      }
    }
    const sub = ui.checkinGoal ? '仅当前目标' : '任务 + 打卡项';
    return '<div class="card heatmap-card"><div class="heatmap-head"><strong>最近 8 周打卡</strong><span>' + sub + '</span></div><div class="heatmap-wrap"><div class="heatmap-days"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="heatmap">' + cells + '</div></div></div>';
  }
  function renderTodayGoalProgress() {
    if (!state.goals.length) return '';
    const rows = state.goals.map(g => {
      const acts = S.todayActionsForGoal(state, g.id);
      const done = acts.filter(a => a.done).length, total = acts.length;
      const pct = total ? Math.round(done / total * 100) : 0;
      return '<button class="goal-progress-row" data-action="checkin-open-goal" data-id="' + U.esc(g.id) + '" style="--goal:' + g.color + '">' +
        '<span class="gp-name">' + U.esc(g.title) + '</span>' +
        '<span class="gp-count">' + (total ? done + ' / ' + total : '今日无安排') + '</span>' +
        '<span class="gp-bar"><i style="width:' + pct + '%"></i></span></button>';
    }).join('');
    return '<div class="section-title"><h2>今日目标推进</h2><span class="count">点目标看详情</span></div><div class="card goal-progress-list">' + rows + '</div>';
  }
  function renderCheckin() {
    if (ui.checkinGoal && !goalById(ui.checkinGoal)) ui.checkinGoal = '';
    const filterGoal = ui.checkinGoal ? goalById(ui.checkinGoal) : null;
    const allEvents = S.checkinEvents(state);
    const scopeEvents = filterGoal ? allEvents.filter(e => e.goalId === filterGoal.id) : allEvents;
    const scopeTasks = filterGoal ? S.activeTasks(state).filter(t => t.goalId === filterGoal.id) : S.activeTasks(state);
    const total = scopeTasks.length;
    const done = scopeTasks.filter(t => t.done).length;
    const pct = total ? Math.round(done / total * 100) : 0;
    const streak = S.eventsStreak(scopeEvents);
    const todayCount = S.eventsForDate(scopeEvents, U.todayStr()).length;
    const recent = scopeEvents.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)).slice(0, 8);
    let html = '<div class="card checkin-hero"><h2>打卡</h2><p>完成任务或打卡项都算打卡，持续记录你的进度。</p></div>';
    html += renderTodayGoalProgress();
    html += '<div class="section-title"><h2>统计范围</h2><span class="count">' + (filterGoal ? '只看这个目标' : '全部目标') + '</span></div>';
    html += '<div class="filter-row"><div class="filter-scroll"><button class="quick-chip ' + (!filterGoal ? 'active' : '') + '" data-action="checkin-goal" data-id="">全部目标</button>' + state.goals.map(g => '<button class="quick-chip ' + (filterGoal && filterGoal.id === g.id ? 'active' : '') + '" data-action="checkin-goal" data-id="' + U.esc(g.id) + '">' + U.esc(g.title) + '</button>').join('') + '</div></div>';
    html += '<div class="stats-grid checkin-stats">' +
      '<div class="card stat-card"><div class="stat-label">' + (filterGoal ? '目标完成率' : '总完成率') + '</div><div class="stat-value">' + pct + '<small>%</small></div><div class="stat-foot">' + done + ' / ' + total + ' 个任务</div></div>' +
      '<div class="card stat-card"><div class="stat-label">今日打卡</div><div class="stat-value">' + todayCount + '<small>次</small></div><div class="stat-foot">' + U.fullDate(U.todayStr()) + '</div></div>' +
      '<div class="card stat-card"><div class="stat-label">连续打卡</div><div class="stat-value">' + streak + '<small>天</small></div><div class="stat-foot">' + (filterGoal ? U.esc(filterGoal.title) : '任务 + 打卡项') + '</div></div>' +
      '<div class="card stat-card"><div class="stat-label">累计专注</div><div class="stat-value">' + Math.round(focusMinutesToday()) + '<small>分钟</small></div><div class="stat-foot">' + (state.stats.focusSessions || 0) + ' 次专注</div></div>' +
      '</div>';
    html += '<div class="section-title"><h2>习惯打卡</h2><span class="count">' + (state.habits || []).length + ' 项</span></div>';
    html += renderHabitCards(state.habits || []);
    if ((state.habits || []).length) html += '<div style="margin-top:8px"><button class="add-inline" data-action="new-habit">+ 新建打卡项</button></div>';
    html += renderHeatmap(scopeEvents);
    html += '<div class="card focus-entry"><div class="focus-entry-icon">' + ICONS.focus + '</div><div class="focus-entry-body"><strong>专注时间</strong><span>25 分钟一轮，专注时也可以关联任务</span></div><button class="btn-primary btn-sm" data-action="open-focus">开始专注</button></div>';
    html += '<div class="section-title"><h2>最近打卡</h2><span class="count">' + recent.length + ' 条</span></div>';
    html += '<div class="card recent-list">' + (recent.length ? recent.map(e => {
      if (e.kind === 'task') {
        const t = state.tasks.find(x => x.id === e.id && !x.deletedAt) || { id: e.id, title: e.title, goalId: e.goalId };
        return '<div class="task-row"><button class="check checked" data-action="toggle-task" data-id="' + U.esc(e.id) + '">' + ICONS.check + '</button><button class="row-main" data-action="open-task" data-id="' + U.esc(e.id) + '"><span class="row-time">' + U.monthDay(e.date) + '</span><span class="row-dot" style="--c:' + taskColor(t) + '"></span><span class="row-title">' + U.esc(e.title) + '</span></button></div>';
      }
      const h = (state.habits || []).find(x => x.id === e.id);
      return '<div class="task-row"><button class="check checked" data-action="toggle-habit" data-id="' + U.esc(e.id) + '" data-date="' + e.date + '">' + ICONS.check + '</button><button class="row-main" data-action="open-habit" data-id="' + U.esc(e.id) + '"><span class="row-time">' + U.monthDay(e.date) + '</span><span class="row-dot" style="--c:' + taskColor({ goalId: e.goalId }) + '"></span><span class="row-title">' + U.esc(h ? h.title : e.title) + '<span style="color:var(--muted);font-size:10px"> · 打卡项</span></span></button></div>';
    }).join('') : '<div class="section-note" style="padding:12px 2px">还没有打卡记录，去时间轴或目标里完成一项吧。</div>') + '</div>';
    return '<div class="view">' + html + '</div>';
  }

  // ---------- settings ----------
  function rangeRow(key, label, value, min, max, unit) {
    return '<div class="setting-slider"><label>' + label + '<span id="range-' + key + '">' + value + (unit || '') + '</span></label><input type="range" min="' + min + '" max="' + max + '" value="' + value + '" data-setting="' + key + '"></div>';
  }
  function settingsRow(icon, title, sub, action, kind) {
    return '<button class="settings-row" data-action="' + action + '"' + (kind ? ' data-kind="' + kind + '"' : '') + '><span class="settings-ico">' + (ICONS[icon] || ICONS.info) + '</span><span class="settings-main"><strong>' + U.esc(title) + '</strong><span>' + U.esc(sub) + '</span></span><span class="settings-arrow">›</span></button>';
  }
  function settingsPageRow(icon, title, sub, page) {
    return '<button class="settings-row" data-action="settings-open" data-page="' + page + '"><span class="settings-ico">' + (ICONS[icon] || ICONS.info) + '</span><span class="settings-main"><strong>' + U.esc(title) + '</strong><span>' + U.esc(sub) + '</span></span><span class="settings-arrow">›</span></button>';
  }
  function settingsHeader(title, extra) {
    return '<div class="section-title page-title"><button class="back-btn" data-action="settings-back" aria-label="返回设置">' + ICONS.left + '</button><h2 style="margin-left:8px">' + U.esc(title) + '</h2><span class="count" style="margin-left:auto">' + U.esc(extra || '') + '</span></div>';
  }
  function themePreviewCard(t) {
    const tok = TT.THEME_TOKENS[t.mode === 'dark' ? 'dark' : 'light'][t.id] || TT.THEME_TOKENS.light.mist;
    const active = state.settings.theme === t.id && !state.settings.customAccent;
    return '<button class="theme-card ' + (active ? 'active' : '') + '" data-action="set-theme" data-theme="' + t.id + '"><span class="theme-preview" style="background:' + tok.bg + '"><span class="theme-preview-card" style="background:' + tok.surface + '"><i style="background:' + t.accent + '"></i><b style="background:' + tok.ink + '"></b><em style="background:' + tok.muted + '"></em></span></span><span class="theme-card-name"><strong>' + t.name + '</strong><span>' + t.desc + '</span></span></button>';
  }
  function renderSettings() {
    const st = state.settings || S.defaultSettings();
    const page = ui.settingsPage || 'home';
    if (page === 'appearance') {
      const themeName = st.customAccent ? '自定义主色' : ((TT.THEMES.find(t => t.id === st.theme) || TT.THEMES[0]).name);
      let html = settingsHeader('外观与显示', themeName + ' · ' + st.fontZoom + '%');
      html += '<div class="section-title"><h2>主题</h2><span class="count">点击立即生效</span></div><div class="theme-grid">' + TT.THEMES.map(themePreviewCard).join('') + '</div>';
      html += '<div class="section-title"><h2>明暗模式</h2></div><div class="segmented mode-seg">' +
        [['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']].map(m => '<button class="' + (st.mode === m[0] ? 'active' : '') + '" data-action="set-mode" data-mode="' + m[0] + '">' + m[1] + '</button>').join('') + '</div>';
      html += '<div class="card pad" style="margin-top:10px"><div class="color-control"><span>自定义主色</span><input type="color" id="accentColor" data-setting="accent" value="' + st.accent + '"><button class="text-link" data-action="reset-theme">恢复主题默认</button></div>' +
        rangeRow('cardOpacity', '卡片透明度', st.cardOpacity, 40, 100, '%') +
        rangeRow('wallpaperScrim', '壁纸遮罩', st.wallpaperScrim, 0, 70, '%') +
        rangeRow('wallpaperBlur', '壁纸模糊', st.wallpaperBlur, 0, 20, 'px') + '</div>';
      html += '<div class="section-title"><h2>字体大小</h2><span class="count">可滑动调节</span></div><div class="card pad"><div class="setting-slider"><label>字体缩放<span id="range-fontZoom">' + st.fontZoom + '%</span></label><input type="range" min="80" max="150" step="5" value="' + st.fontZoom + '" data-setting="fontZoom" id="fontZoomSlider"><div class="font-preview" id="fontPreview">今天 12月14日 · 任务示例 · 时序</div></div><div class="quick-row" style="justify-content:flex-start;margin-bottom:0">' + [100, 115, 130, 140].map(v => '<button class="quick-chip ' + (st.fontZoom === v ? 'active' : '') + '" data-action="set-font-preset" data-value="' + v + '">' + (v === 100 ? '标准' : '偏大 ' + v + '%').replace('偏大 115%', '偏大 115%').replace('偏大 130%', '特大 130%').replace('偏大 140%', '超大 140%') + '</button>').join('') + '</div></div>';
      return '<div class="view">' + html + '</div>';
    }
    if (page === 'background') {
      let html = settingsHeader('背景与图标', images.wallpaper ? '已设壁纸' : '可随时更换');
      html += '<div class="card settings-group">' +
        settingsRow('image', '更换 App 壁纸', images.wallpaper ? '已设置自定义壁纸' : '选择喜欢的图片作为全屏背景', 'pick-wallpaper') +
        settingsRow('calendar', '日历背景图', images.calendar ? '已设置日历图案' : '导入图片作为月历背景', 'pick-calendar') +
        settingsRow('image', '更换 App 图标', images.icon ? '已设置自定义图标' : '导入图片用于 App 内标识和桌面卡片', 'pick-icon') +
        '</div>';
      if (images.calendar) {
        html += '<div class="card pad" style="margin-top:10px"><div style="display:flex;gap:7px;margin-bottom:4px"><button class="preset ' + (st.calendarMode === 'cover' ? 'active' : '') + '" data-action="calendar-mode" data-mode="cover">铺满</button><button class="preset ' + (st.calendarMode === 'tile' ? 'active' : '') + '" data-action="calendar-mode" data-mode="tile">平铺图案</button></div>' + rangeRow('calendarDim', '日历图片遮罩', st.calendarDim, 30, 95, '%') + '<button class="btn-ghost btn-sm" data-action="clear-calendar" style="margin-top:6px">移除日历背景图</button></div>';
      }
      html += '<div class="section-note">图片只保存在本机；壁纸、图标、日历背景和铃声不进入 JSON 备份。</div>';
      return '<div class="view">' + html + '</div>';
    }
    if (page === 'reminder') {
      let html = settingsHeader('提醒与铃声', '通知 · 闹钟 · 白名单');
      html += '<div class="card settings-group">' +
        settingsRow('bellRing', '任务提醒铃声', nativeSettings.reminderRing || '使用系统默认通知铃声', 'pick-ring', 'reminder') +
        settingsRow('bellRing', '专注结束铃声', nativeSettings.focusRing || '使用系统默认铃声', 'pick-ring', 'focus') +
        settingsRow('bell', '通知权限', nativeSettings.notifications === false ? '未开启，点此去开启' : '已开启通知', 'request-notifications') +
        settingsRow('clock', '精确闹钟', nativeSettings.exactAlarm === false ? '未允许精确提醒，点此设置' : '允许准时提醒', 'request-exact') +
        settingsRow('health', '提醒体检与后台白名单', '权限状态 · 测试提醒 · 厂商设置指引', 'settings-open', 'health') +
        '</div>';
      html += '<div class="section-note">提醒由本机闹钟触发；重启、修改时间后会自动重排。最近一次触发时间只保存时间戳。</div>';
      return '<div class="view">' + html + '</div>';
    }
    if (page === 'desktop') {
      let html = settingsHeader('桌面卡片', '自定义图片');
      html += '<div class="card pad"><div style="font-size:12px;color:var(--muted);line-height:1.6">导入喜欢的图片后，可以生成两种桌面卡片：<br>1×1 桌面图标卡片：像图标一样点开 App，没有系统角标。<br>4×2 任务卡片：图片做背景，显示明日时间轴和完成率。<br>长按 App 图标仍可使用「新建任务 / 开始专注 / 查看明天」快捷入口。</div><div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn-primary btn-sm" data-action="pin-icon-widget">添加 1×1 桌面图标</button><button class="btn-ghost btn-sm" data-action="pin-widget">添加 4×2 任务卡片</button><button class="btn-ghost btn-sm" data-action="pick-icon">先导入图标图片</button></div></div>';
      return '<div class="view">' + html + '</div>';
    }
    if (page === 'data') {
      const trashCount = state.tasks.filter(t => t.deletedAt).length;
      let html = settingsHeader('数据与备份', '本机 JSON');
      html += '<div class="card settings-group">' +
        settingsRow('download', '导出备份', '保存为 JSON 文件（不含图片和铃声）', 'export-backup') +
        settingsRow('upload', '导入备份', '从 JSON 文件恢复，导入前会覆盖当前数据', 'import-backup') +
        settingsRow('trash', '回收站', trashCount ? trashCount + ' 项已删除任务' : '空', 'settings-open', 'trash') +
        '</div>';
      html += '<div class="section-note">' + (isDesktop ? '电脑版数据保存在本机浏览器存储中，请定期「导出备份」保存为 JSON 文件。手机与电脑通过同一份 JSON 备份同步；导入前建议先导出当前数据。' : '删除的任务会先进入回收站，30 天后自动清理。导入旧版备份时会自动迁移到新格式。') + '</div>';
      return '<div class="view">' + html + '</div>';
    }
    if (page === 'about') {
      const wv = nativeSettings.webViewVersion || (ui.reminderHealth && ui.reminderHealth.webViewVersion) || '未知';
      let html = settingsHeader('使用说明与关于', 'v1.6 修复版');
      html += '<div class="card pad" style="margin-bottom:10px"><div style="font-size:17px;font-weight:750">时序</div><div style="font-size:11.5px;color:var(--muted);margin-top:2px">贤哥设计的时序app · v1.6 修复版' + (isDesktop ? ' 电脑版' : '') + '</div><div style="font-size:11px;color:var(--muted);margin-top:7px">' + (isDesktop ? 'Windows 查看与编辑 · 通过 JSON 与手机同步' : '离线、本地保存、无账号、无广告') + '</div></div>';
      html += '<div class="card settings-group">' +
        settingsRow('book', '使用说明', '首次使用指南和常见问题', 'open-manual') +
        settingsRow('message', '问题反馈与诊断', '生成本地诊断文本，通过 QQ/微信分享', 'settings-open', 'feedback') +
        settingsRow('info', '系统 WebView 版本', wv, 'about-webview') +
        '</div>';
      html += '<div class="section-note">当前版本 v1.6 修复版（修复重复任务截止日期、重复任务删除复活、默认日期、顶栏滚动、新增独立习惯打卡；新增目标—任务—打卡联动统计；打卡项支持每周 N 次 / 每月 N 次和提醒时间）。更新记录：任务重复/优先级/标签/子任务/搜索；时间轴拖拽；多提醒与稍后提醒；系统日历只读；主题与字体；平板适配；崩溃日志。打卡模块：任务打卡 + 独立习惯打卡（新增）。</div>';
      return '<div class="view">' + html + '</div>';
    }
    if (page === 'health') {
      const h = ui.reminderHealth;
      const brand = (h && h.manufacturer) || 'Android';
      let html = settingsHeader('提醒体检', brand);
      if (!h) {
        html += '<div class="card pad">正在读取提醒状态…</div>';
        return '<div class="view">' + html + '</div>';
      }
      const statusRow = (label, ok, text, action, actionLabel) => '<div class="health-row"><span class="health-dot ' + (ok ? 'ok' : 'warn') + '"></span><span class="health-main"><strong>' + U.esc(label) + '</strong><span>' + U.esc(text) + '</span></span>' + (action ? '<button class="btn-ghost btn-sm" data-action="' + action + '">' + actionLabel + '</button>' : '') + '</div>';
      let lastText = '还没有触发记录';
      if (h.lastReminderAt) { try { lastText = new Date(h.lastReminderAt).toLocaleString(); } catch (e) { lastText = String(h.lastReminderAt); } }
      html += '<div class="card pad health-card">' +
        statusRow('通知总开关', !!h.notifications, h.notifications ? '已开启' : '未开启，提醒无法显示', 'request-notifications', '去开启') +
        statusRow('提醒通知渠道', h.channelImportance !== 0, h.channelImportance === 0 ? '渠道被关闭，请到系统通知设置里开启' : '渠道可弹出通知', 'open-channel-settings', '渠道设置') +
        statusRow('精确闹钟', !!h.exactAlarm, h.exactAlarm ? '允许准时提醒' : '未允许，提醒可能延后', 'request-exact', '去允许') +
        statusRow('电池优化', !!h.batteryIgnored, h.batteryIgnored ? '已忽略电池优化' : '建议加入“不优化”名单', 'request-ignore-battery', '去设置') +
        statusRow('自启动 / 后台运行', false, '系统不提供检测，请按下面步骤手动确认', 'open-app-settings', '应用详情') +
        statusRow('最近一次提醒触发', !!h.lastReminderAt, lastText, 'refresh-health', '刷新') +
        '</div>';
      html += '<div class="section-title"><h2>测试提醒</h2><span class="count">锁屏验证</span></div><div class="card pad"><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn-primary btn-sm" data-action="test-reminder" data-seconds="10">10 秒后测试</button><button class="btn-ghost btn-sm" data-action="test-reminder" data-seconds="60">1 分钟后测试</button></div><div class="section-note">点击后锁屏或切到桌面等待；触发后回到这里可以看到“最近一次提醒触发时间”。</div></div>';
      html += '<div class="section-title"><h2>后台白名单指引</h2><span class="count">' + U.esc(brand) + '</span></div><div class="card pad brand-guide">' + brandGuideHtml(brand) + '</div>';
      html += '<div class="section-note">提醒可靠性依赖系统闹钟和厂商后台策略；如在系统设置里“强行停止”本应用，闹钟会被清除，重新打开 App 即可恢复。</div>';
      return '<div class="view">' + html + '</div>';
    }
    if (page === 'feedback') {
      let html = settingsHeader('问题反馈', '仅本机生成');
      html += '<div class="card pad"><textarea id="feedbackText" class="feedback-box" maxlength="8000" placeholder="描述你遇到的问题；也可以点“生成诊断信息”自动附带版本、机型和最近崩溃摘要。">' + U.esc(ui.feedbackText) + '</textarea><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn-primary btn-sm" data-action="generate-feedback">生成诊断信息</button><button class="btn-ghost btn-sm" data-action="copy-feedback">复制</button><button class="btn-ghost btn-sm" data-action="share-feedback">通过系统分享</button></div><div class="section-note">诊断信息不包含任务、目标、备忘内容；只有你主动复制或分享时才会离开手机。</div></div>';
      return '<div class="view">' + html + '</div>';
    }
    if (page === 'trash') {
      const list = S.deletedTasks(state);
      let html = settingsHeader('回收站', list.length + ' 项');
      if (!list.length) html += '<div class="empty-card"><div class="empty-icon">' + ICONS.trash + '</div><strong>回收站是空的</strong><p>删除的任务会先放在这里，30 天后自动清理</p></div>';
      else html += '<div class="card pad">' + list.map(t => '<div class="trash-row"><div class="trash-info"><strong>' + U.esc(t.title) + '</strong><span>' + (t.date ? U.monthDay(t.date) + ' ' + (t.start || '') : '待安排') + '</span></div><button class="btn-ghost btn-sm" data-action="restore-task" data-id="' + U.esc(t.id) + '">恢复</button><button class="btn-danger btn-sm" data-action="purge-task" data-id="' + U.esc(t.id) + '">彻底删除</button></div>').join('') + '</div>';
      return '<div class="view">' + html + '</div>';
    }
    // home
    const themeName = st.customAccent ? '自定义主色' : ((TT.THEMES.find(t => t.id === st.theme) || TT.THEMES[0]).name);
    const trashCount = state.tasks.filter(t => t.deletedAt).length;
    let html = '<div class="section-title"><h2>设置</h2><span class="count">' + (nativeAvailable ? '本机保存' : '预览模式') + '</span></div>';
    html += '<div class="card settings-group">' +
      settingsPageRow('palette', '外观与显示', themeName + ' · 字体 ' + st.fontZoom + '% · 明暗', 'appearance') +
      (isDesktop ? '' : settingsPageRow('image', '背景与图标', images.wallpaper ? '已设置自定义壁纸' : '壁纸 · 日历背景 · 图标', 'background')) +
      (isDesktop ? '' : settingsPageRow('bellRing', '提醒与铃声', (nativeSettings.exactAlarm === false ? '精确闹钟未允许' : '提醒 · 铃声 · 白名单'), 'reminder')) +
      (isDesktop ? '' : settingsPageRow('widget', '桌面卡片', '1×1 图标卡片 · 4×2 任务卡片', 'desktop')) +
      settingsPageRow('download', '数据与备份', '导出 · 导入' + (trashCount ? ' · 回收站 ' + trashCount : ''), 'data') +
      settingsPageRow('book', '使用说明与关于', '说明书 · v1.6 修复版' + (isDesktop ? ' 电脑版' : '') + ' · 问题反馈', 'about') +
      '</div>';
    if (isDesktop) html += '<div class="section-note">电脑版用于查看和修改：手机导出 JSON 备份 → 在电脑「数据与备份 → 导入备份」；电脑修改后再导出 → 手机导入。数据保存在当前 Windows 用户的本机浏览器存储中。</div>';
    return '<div class="view">' + html + '</div>';
  }

  function brandGuideHtml(brand) {
    const b = String(brand || '').toLowerCase();
    let lines;
    if (/oppo|oneplus|realme/.test(b)) lines = ['设置 → 电池 → 应用耗电管理 → 时序：允许后台运行、允许自启动', '最近任务下拉，锁定“时序”', '设置 → 通知与状态栏 → 时序：允许通知'];
    else if (/xiaomi|redmi/.test(b)) lines = ['设置 → 应用设置 → 应用管理 → 时序：自启动开启、省电策略“无限制”', '最近任务里长按“时序”并锁定', '通知管理：允许通知、允许横幅和锁屏通知'];
    else if (/vivo|iqoo/.test(b)) lines = ['设置 → 电池 → 后台耗电管理 → 时序：允许后台高耗电', '设置 → 应用与权限 → 权限管理 → 自启动：允许时序', '通知：允许通知、锁屏通知'];
    else if (/huawei|honor/.test(b)) lines = ['设置 → 应用 → 应用启动管理 → 时序：关闭自动管理，手动开启自启动、关联启动、后台活动', '设置 → 电池 → 电池优化 → 时序 → 不允许优化', '通知：允许通知'];
    else if (/samsung/.test(b)) lines = ['设置 → 电池与设备维护 → 电池 → 后台使用限制 → 从不休眠的应用：添加时序', '设置 → 应用 → 时序 → 电池 → 不受限制'];
    else lines = ['设置 → 应用 → 时序 → 电池：选择“不受限制 / 不优化”', '允许自启动和后台运行', '允许通知、横幅和锁屏通知'];
    return '<ol class="guide-list">' + lines.map(l => '<li>' + U.esc(l) + '</li>').join('') + '</ol>';
  }

  // ================= sheets =================
  function closeSheet() {
    ui.sheet = null;
    document.body.classList.remove('sheet-open');
    const root = document.getElementById('sheetRoot');
    if (root) root.innerHTML = '';
  }

  function renderSheet() {
    const root = document.getElementById('sheetRoot');
    if (!root) return;
    document.body.classList.add('sheet-open');
    const s = ui.sheet;
    if (!s) { root.innerHTML = ''; return; }
    if (s.type === 'manual') {
      root.innerHTML = '<div class="manual-overlay"><iframe src="manual.html" title="使用说明"></iframe></div>';
      return;
    }
    if (s.type === 'crop') {
      root.innerHTML = cropSheetHtml(s);
      requestAnimationFrame(initCropEditor);
      return;
    }
    let body = '';
    if (s.type === 'task') body = taskSheetHtml(s);
    else if (s.type === 'habit') body = habitSheetHtml(s);
    else if (s.type === 'goal') body = goalSheetHtml(s);
    else if (s.type === 'subgoal') body = subgoalSheetHtml(s);
    else if (s.type === 'memo') body = memoSheetHtml(s);
    root.innerHTML = '<div class="sheet-overlay"><div class="sheet">' + body + '</div></div>';
    if (s.type === 'task') {
      updateTaskNoTimeDom();
      updateRepeatPanelDom();
    }
    if (s.type === 'habit') updateHabitScheduleDom();
  }

  function taskSheetHtml(s) {
    const t = s.data;
    const noTime = !t.start;
    const goalOptions = '<option value="">不挂目标</option>' + state.goals.map(g => '<option value="' + U.esc(g.id) + '" ' + (t.goalId === g.id ? 'selected' : '') + '>' + U.esc(g.title) + '</option>').join('');
    const subOptions = subGoalOptions(t.goalId, t.subGoalId);
    const tags = t.tags || [];
    const remVals = (t.reminders || []).map(r => Number(r.offsetMin));
    const customRem = remVals.find(v => TT.REMIND_PRESETS.indexOf(v) < 0);
    const r = t.repeat;
    const baseDate = t.date || state.selectedDate || U.todayStr();
    const baseD = U.parseDate(baseDate);
    const weekdays = r && r.freq === 'weekly' ? r.weekdays : [U.mondayIndex(baseDate)];
    const day = r ? r.day : baseD.getDate();
    const month = r ? r.month : baseD.getMonth() + 1;
    const isOverdue = s.mode === 'edit' && !t.done && t.date && t.date < U.todayStr();
    let html = '<div class="sheet-handle"></div><div class="sheet-head"><h2>' + (s.mode === 'edit' ? '编辑任务' : '新建任务') + '</h2><button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭">' + ICONS.close + '</button></div>';
    html += '<form id="taskForm" novalidate>';
    if (s.mode === 'add' && state.templates.length) {
      html += '<div class="field"><label for="taskTemplate">从模板开始</label><select id="taskTemplate"><option value="">不使用模板</option>' + state.templates.map(tpl => '<option value="' + U.esc(tpl.id) + '">' + U.esc(tpl.title) + '</option>').join('') + '</select></div>';
    }
    html += '<div class="field"><label for="taskTitle">任务名称</label><input id="taskTitle" type="text" maxlength="80" placeholder="例如：写报告、跑步、开会" value="' + U.esc(t.title) + '"></div>';
    html += '<label class="switch-row"><input id="taskNoTime" type="checkbox" ' + (noTime ? 'checked' : '') + '><span>不设具体时间（可稍后安排）</span></label>';
    html += '<div class="field"><label for="taskDate">日期</label><input id="taskDate" class="task-time-field" type="date" value="' + U.esc(t.date || '') + '"></div>';
    html += '<div class="field-row"><div class="field"><label for="taskStart">开始</label><input id="taskStart" class="task-clock-field" type="time" value="' + U.esc(t.start || '') + '"></div><div class="field"><label for="taskEnd">结束</label><input id="taskEnd" class="task-clock-field" type="time" value="' + U.esc(t.end || '') + '"></div></div>';
    html += '<div class="field"><label>优先级</label><div class="chip-picker pri-picker">' + TT.PRIORITIES.map(p => '<button type="button" class="pri-chip p' + p.value + ' ' + (Number(t.priority || 0) === p.value ? 'active' : '') + '" data-action="set-task-priority" data-priority="' + p.value + '">' + ICONS.flag + p.label + '</button>').join('') + '</div></div>';
    html += '<div class="field"><label>标签</label><div class="chip-picker tag-picker">' + (state.tags.length ? state.tags.map(tag => '<button type="button" class="tag-chip ' + (tags.indexOf(tag) >= 0 ? 'active' : '') + '" data-action="toggle-task-tag" data-tag="' + U.esc(tag) + '" style="--tc:' + U.tagColor(tag) + '">#' + U.esc(tag) + '</button>').join('') : '<span class="section-note">还没有标签，可在下面新建</span>') + '</div><input id="taskNewTags" type="text" maxlength="80" placeholder="新标签，用逗号分隔，例如：学习,重要" style="margin-top:7px;width:100%;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:13px;color:var(--ink)"></div>';
    html += '<div class="field"><label for="taskGoal">归属大目标</label><select id="taskGoal">' + goalOptions + '</select></div>';
    html += '<div class="field"><label for="taskSubGoal">归属小目标</label><select id="taskSubGoal" ' + (t.goalId ? '' : 'disabled') + '>' + subOptions + '</select></div>';
    html += '<div class="field"><label>提醒（可多选）</label><div class="remind-grid">' + TT.REMIND_PRESETS.map(v => {
      const o = TT.REMIND_OPTIONS.find(x => x.value === v);
      return '<label class="remind-check"><input type="checkbox" class="task-remind-cb" value="' + v + '" ' + (remVals.indexOf(v) >= 0 ? 'checked' : '') + '><span>' + o.label + '</span></label>';
    }).join('') + '</div><input id="taskRemindCustom" type="number" min="1" max="10080" step="1" placeholder="自定义提前分钟（例如 15）" value="' + (customRem != null ? customRem : '') + '" style="margin-top:7px;width:100%;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:13px;color:var(--ink)"></div>';
    html += '<div class="field repeat-field"><label class="switch-row" style="padding-bottom:0"><input id="taskRepeatOn" type="checkbox" ' + (r ? 'checked' : '') + '><span>重复任务</span></label><div id="taskRepeatPanel" class="repeat-panel ' + (r ? '' : 'hidden') + '">' +
      '<div class="field"><label for="repeatFreq">重复方式</label><select id="repeatFreq"><option value="daily"' + (r && r.freq === 'daily' ? ' selected' : '') + '>每天</option><option value="weekly"' + (!r || r.freq === 'weekly' ? ' selected' : '') + '>每周几</option><option value="monthly"' + (r && r.freq === 'monthly' ? ' selected' : '') + '>每月几号</option><option value="yearly"' + (r && r.freq === 'yearly' ? ' selected' : '') + '>每年几月几号</option></select></div>' +
      '<div class="field repeat-week-wrap"><label>重复星期</label><div class="weekday-picker">' + TT.WEEK_SHORT.map((w, i) => '<button type="button" class="weekday-chip ' + (weekdays.indexOf(i + 1) >= 0 ? 'active' : '') + '" data-action="toggle-repeat-day" data-day="' + (i + 1) + '">周' + w + '</button>').join('') + '<button type="button" class="weekday-chip preset" data-action="repeat-preset" data-days="1,2,3,4,5">工作日</button><button type="button" class="weekday-chip preset" data-action="repeat-preset" data-days="6,7">周末</button></div></div>' +
      '<div class="field-row repeat-day-wrap"><div class="field repeat-month-wrap"><label for="repeatMonth">月份</label><input id="repeatMonth" type="number" min="1" max="12" value="' + month + '"></div><div class="field"><label for="repeatDay" id="repeatDayLabel">每月几号</label><input id="repeatDay" type="number" min="1" max="31" value="' + day + '"></div></div>' +
      '<div class="field"><label for="repeatUntil">重复截止日期（可选）</label><input id="repeatUntil" type="date" value="' + U.esc(r && r.until ? r.until : '') + '"></div>' +
      '<div class="repeat-summary" id="repeatSummary"></div>' +
      '</div></div>';
    const subs = t.subtasks || [];
    html += '<div class="field"><label>子任务</label><div id="subtaskEditor" class="subtask-editor">' + subs.map(st => '<div class="subtask-edit" data-id="' + U.esc(st.id) + '"><input type="checkbox" class="subtask-done" ' + (st.done ? 'checked' : '') + '><input type="text" class="subtask-title" maxlength="80" value="' + U.esc(st.title) + '"><button type="button" class="subtask-remove" data-action="remove-subtask-row" aria-label="删除子任务">×</button></div>').join('') + '</div><button type="button" class="add-inline" data-action="add-subtask-row">+ 添加子任务</button></div>';
    html += '<div class="field"><label for="taskNote">备注</label><textarea id="taskNote" maxlength="2000" placeholder="可选">' + U.esc(t.note || '') + '</textarea></div>';
    if (s.mode === 'edit') {
      html += '<label class="switch-row"><input id="taskDone" type="checkbox" ' + (t.done ? 'checked' : '') + '><span>已完成打卡</span></label>';
      if (t.repeat) html += '<div class="field"><label for="taskEditScope">修改范围</label><select id="taskEditScope"><option value="current">仅本次</option><option value="future">本次及以后</option></select></div>';
      if (isOverdue) html += '<div class="overdue-actions"><span>已逾期</span><button type="button" class="btn-ghost btn-sm" data-action="reschedule-task" data-delta="0">顺延到今天</button><button type="button" class="btn-ghost btn-sm" data-action="reschedule-task" data-delta="1">顺延到明天</button></div>';
    }
    if (s.mode === 'edit') {
      html += '<div class="sheet-tools"><button type="button" class="btn-ghost btn-sm" data-action="duplicate-task">复制任务</button><button type="button" class="btn-ghost btn-sm" data-action="save-template-from-task">存为模板</button></div>';
    }
    html += '<div class="form-err" id="taskError"></div>';
    html += '<div class="form-actions">' + (s.mode === 'edit' ? '<button type="button" class="btn-danger" data-action="delete-task" data-id="' + U.esc(t.id) + '">删除</button>' : '') + '<button type="submit" class="btn-primary">保存任务</button></div>';
    html += '</form>';
    return html;
  }

  function subGoalOptions(goalId, selected) {
    const g = goalById(goalId);
    if (!g) return '<option value="">先选择大目标</option>';
    if (!(g.subGoals || []).length) return '<option value="">这个大目标还没有小目标</option>';
    return '<option value="">直接挂在目标下</option>' + g.subGoals.map(s => '<option value="' + U.esc(s.id) + '" ' + (selected === s.id ? 'selected' : '') + '>' + U.esc(s.title) + '</option>').join('');
  }

  function goalSheetHtml(s) {
    const g = s.data;
    return '<div class="sheet-handle"></div><div class="sheet-head"><h2>' + (s.mode === 'edit' ? '编辑目标' : '新建目标') + '</h2><button class="sheet-close" type="button" data-action="close-sheet">' + ICONS.close + '</button></div>' +
      '<form id="goalForm" novalidate><div class="field"><label for="goalTitle">大目标名称</label><input id="goalTitle" type="text" maxlength="80" placeholder="例如：通过考试、完成项目" value="' + U.esc(g.title) + '"></div>' +
      '<div class="field"><label for="goalNote">目标说明</label><textarea id="goalNote" maxlength="300" placeholder="为什么想完成它？">' + U.esc(g.note || '') + '</textarea></div>' +
      '<div class="field"><label>颜色</label><div class="color-row">' + TT.COLORS.map(c => '<button type="button" class="color-chip ' + (g.color === c ? 'active' : '') + '" data-action="pick-goal-color" data-color="' + c + '" style="background:' + c + '" aria-label="选择颜色"></button>').join('') + '</div></div>' +
      '<div class="form-err" id="goalError"></div><div class="form-actions">' + (s.mode === 'edit' ? '<button type="button" class="btn-danger" data-action="delete-goal" data-id="' + U.esc(g.id) + '">删除</button>' : '') + '<button type="submit" class="btn-primary">保存目标</button></div></form>';
  }
  function subgoalSheetHtml() {
    return '<div class="sheet-handle"></div><div class="sheet-head"><h2>新建小目标</h2><button class="sheet-close" type="button" data-action="close-sheet">' + ICONS.close + '</button></div>' +
      '<form id="subgoalForm" novalidate><div class="field"><label for="subgoalTitle">小目标名称</label><input id="subgoalTitle" type="text" maxlength="80" placeholder="把大目标拆成一小步" value=""></div>' +
      '<div class="field"><label for="subgoalNote">说明</label><textarea id="subgoalNote" maxlength="200" placeholder="可选"></textarea></div>' +
      '<div class="form-err" id="subgoalError"></div><div class="form-actions"><button type="submit" class="btn-primary">保存小目标</button></div></form>';
  }
  function memoSheetHtml(s) {
    const m = s.data;
    return '<div class="sheet-handle"></div><div class="sheet-head"><h2>' + (s.mode === 'edit' ? '编辑备忘' : '新建备忘') + '</h2><button class="sheet-close" type="button" data-action="close-sheet">' + ICONS.close + '</button></div>' +
      '<form id="memoForm" novalidate><div class="field"><label for="memoTitle">标题</label><input id="memoTitle" type="text" maxlength="80" placeholder="备忘标题" value="' + U.esc(m.title) + '"></div>' +
      '<div class="field"><label for="memoContent">内容</label><textarea id="memoContent" maxlength="5000" rows="6" placeholder="记下想法、会议要点、灵感……">' + U.esc(m.content || '') + '</textarea></div>' +
      '<label class="switch-row"><input id="memoPinned" type="checkbox" ' + (m.pinned ? 'checked' : '') + '><span>置顶这条备忘</span></label>' +
      '<div class="form-err" id="memoError"></div><div class="form-actions">' + (s.mode === 'edit' ? '<button type="button" class="btn-danger" data-action="delete-memo" data-id="' + U.esc(m.id) + '">删除</button>' : '') + '<button type="submit" class="btn-primary">保存备忘</button></div></form>';
  }

  function habitSheetHtml(s) {
    const h = s.data;
    const sch = S.habitSchedule(h);
    const type = sch.type;
    const days = type === 'weekdays' ? (sch.weekdays || []) : [1, 2, 3, 4, 5, 6, 7];
    const count = type === 'weekdays' ? 3 : sch.count;
    const goalOptions = '<option value="">不关联目标</option>' + state.goals.map(g => '<option value="' + U.esc(g.id) + '" ' + (h.goalId === g.id ? 'selected' : '') + '>' + U.esc(g.title) + '</option>').join('');
    return '<div class="sheet-handle"></div><div class="sheet-head"><h2>' + (s.mode === 'edit' ? '编辑打卡项' : '新建打卡项') + '</h2><button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭">' + ICONS.close + '</button></div>' +
      '<form id="habitForm" novalidate>' +
      '<div class="field"><label for="habitTitle">打卡项名称</label><input id="habitTitle" type="text" maxlength="80" placeholder="例如：早上背英语、哑铃训练" value="' + U.esc(h.title) + '"></div>' +
      '<div class="field"><label for="habitScheduleType">打卡频率</label><select id="habitScheduleType">' +
      '<option value="weekdays"' + (type === 'weekdays' ? ' selected' : '') + '>每周固定几天</option>' +
      '<option value="weekly"' + (type === 'weekly' ? ' selected' : '') + '>每周 N 次</option>' +
      '<option value="monthly"' + (type === 'monthly' ? ' selected' : '') + '>每月 N 次</option>' +
      '</select></div>' +
      '<div class="field' + (type === 'weekdays' ? '' : ' hidden') + '" id="habitWeekWrap"><label>打卡日</label><div class="weekday-picker" id="habitDays">' +
      TT.WEEK_SHORT.map((w, i) => '<button type="button" class="weekday-chip ' + (days.indexOf(i + 1) >= 0 ? 'active' : '') + '" data-action="toggle-habit-day" data-day="' + (i + 1) + '">周' + w + '</button>').join('') +
      '<button type="button" class="weekday-chip preset" data-action="habit-preset" data-days="1,2,3,4,5,6,7">每天</button>' +
      '<button type="button" class="weekday-chip preset" data-action="habit-preset" data-days="1,2,3,4,5">工作日</button>' +
      '<button type="button" class="weekday-chip preset" data-action="habit-preset" data-days="6,7">周末</button>' +
      '</div></div>' +
      '<div class="field' + (type === 'weekdays' ? ' hidden' : '') + '" id="habitCountWrap"><label for="habitCount" id="habitCountLabel">' + (type === 'monthly' ? '每月次数' : '每周次数') + '</label><input id="habitCount" type="number" inputmode="numeric" min="1" max="' + (type === 'monthly' ? 31 : 7) + '" value="' + count + '"></div>' +
      '<div class="field"><label for="habitRemindTime">提醒时间（可选）</label><input id="habitRemindTime" type="time" value="' + U.esc(h.remindTime || '') + '"><div class="section-note" style="padding:5px 2px 0">设了提醒时间后，到点会发通知，通知栏可直接点完成打卡。</div></div>' +
      '<div class="field"><label for="habitGoal">关联目标（可选）</label><select id="habitGoal">' + goalOptions + '</select></div>' +
      '<div class="field"><label for="habitNote">备注（可选）</label><textarea id="habitNote" maxlength="200" placeholder="为什么要坚持它？">' + U.esc(h.note || '') + '</textarea></div>' +
      '<div class="form-err" id="habitError"></div>' +
      '<div class="form-actions">' + (s.mode === 'edit' ? '<button type="button" class="btn-danger" data-action="delete-habit" data-id="' + U.esc(h.id) + '">删除</button>' : '') + '<button type="submit" class="btn-primary">保存打卡项</button></div>' +
      '</form>';
  }
  function updateHabitScheduleDom() {
    if (!ui.sheet || ui.sheet.type !== 'habit') return;
    const typeEl = document.getElementById('habitScheduleType');
    const weekWrap = document.getElementById('habitWeekWrap');
    const countWrap = document.getElementById('habitCountWrap');
    const countLabel = document.getElementById('habitCountLabel');
    const countInput = document.getElementById('habitCount');
    if (!typeEl) return;
    const type = typeEl.value;
    if (weekWrap) weekWrap.classList.toggle('hidden', type !== 'weekdays');
    if (countWrap) countWrap.classList.toggle('hidden', type === 'weekdays');
    if (countLabel) countLabel.textContent = type === 'monthly' ? '每月次数' : '每周次数';
    if (countInput) {
      const max = type === 'monthly' ? 31 : 7;
      countInput.max = String(max);
      if (!countInput.value || Number(countInput.value) < 1) countInput.value = '3';
      if (Number(countInput.value) > max) countInput.value = String(max);
    }
  }

  function openTaskSheet(id, defaults) {
    defaults = defaults || {};
    let task;
    if (id) {
      const found = state.tasks.find(t => t.id === id && !t.deletedAt);
      if (!found) return;
      task = JSON.parse(JSON.stringify(found));
    } else {
      const date = defaults.date != null ? defaults.date : state.selectedDate;
      task = {
        id: '', title: '', note: '',
        date: date,
        start: defaults.noTime ? '' : (defaults.start || '09:00'),
        end: defaults.noTime ? '' : (defaults.end || '10:00'),
        goalId: defaults.goalId || '', subGoalId: defaults.subGoalId || '',
        priority: 0, tags: [], subtasks: [], reminders: [{ id: U.uid('r'), offsetMin: 10 }],
        repeat: null, done: false, completedAt: 0, createdAt: 0, updatedAt: 0, deletedAt: 0, rescheduledFrom: ''
      };
      if (defaults.start && !defaults.end) {
        const m = U.timeToMin(defaults.start) + 60;
        task.end = U.minToTime(m);
      }
    }
    ui.sheet = { type: 'task', mode: id ? 'edit' : 'add', data: task };
    renderSheet();
  }
  function openGoalSheet(id) {
    let goal;
    if (id) {
      const found = goalById(id);
      if (!found) return;
      goal = Object.assign({}, found, { subGoals: (found.subGoals || []).slice() });
    } else {
      goal = { id: '', title: '', note: '', color: TT.COLORS[state.goals.length % TT.COLORS.length], subGoals: [] };
    }
    ui.sheet = { type: 'goal', mode: id ? 'edit' : 'add', data: goal };
    renderSheet();
  }
  function openSubGoalSheet(goalId) {
    if (!goalById(goalId)) return;
    ui.sheet = { type: 'subgoal', goalId: goalId, data: { title: '', note: '' } };
    renderSheet();
  }
  function openHabitSheet(id, goalId) {
    let habit;
    if (id) {
      const found = habitById(id);
      if (!found) return;
      habit = JSON.parse(JSON.stringify(found));
    } else {
      habit = { id: '', title: '', note: '', goalId: goalId || '', weekdays: [1, 2, 3, 4, 5, 6, 7], schedule: { type: 'weekdays', weekdays: [1, 2, 3, 4, 5, 6, 7] }, remindTime: '', records: [], createdAt: Date.now() };
    }
    ui.sheet = { type: 'habit', mode: id ? 'edit' : 'add', data: habit };
    renderSheet();
  }
  function openMemoSheet(id) {
    let memo;
    if (id) {
      const found = state.memos.find(m => m.id === id);
      if (!found) return;
      memo = Object.assign({}, found);
    } else memo = { id: '', title: '', content: '', pinned: false };
    ui.sheet = { type: 'memo', mode: id ? 'edit' : 'add', data: memo };
    renderSheet();
  }

  function updateTaskNoTimeDom() {
    if (!ui.sheet || ui.sheet.type !== 'task') return;
    const cb = document.getElementById('taskNoTime');
    if (!cb) return;
    const disabled = !!cb.checked;
    ['taskStart', 'taskEnd'].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = disabled; });
  }

  function updateRepeatPanelDom() {
    if (!ui.sheet || ui.sheet.type !== 'task') return;
    const on = document.getElementById('taskRepeatOn');
    const panel = document.getElementById('taskRepeatPanel');
    const freqEl = document.getElementById('repeatFreq');
    if (!on || !panel || !freqEl) return;
    panel.classList.toggle('hidden', !on.checked);
    const freq = freqEl.value;
    const weekWrap = panel.querySelector('.repeat-week-wrap');
    const dayWrap = panel.querySelector('.repeat-day-wrap');
    const monthWrap = panel.querySelector('.repeat-month-wrap');
    const dayLabel = document.getElementById('repeatDayLabel');
    if (weekWrap) weekWrap.classList.toggle('hidden', freq !== 'weekly');
    if (dayWrap) dayWrap.classList.toggle('hidden', freq === 'weekly' || freq === 'daily');
    if (monthWrap) monthWrap.classList.toggle('hidden', freq !== 'yearly');
    if (dayLabel) dayLabel.textContent = freq === 'yearly' ? '几号' : '每月几号';
    const summary = document.getElementById('repeatSummary');
    if (summary) {
      if (!on.checked) { summary.textContent = ''; return; }
      if (freq === 'daily') summary.textContent = '将每天重复';
      else if (freq === 'weekly') {
        const days = Array.from(panel.querySelectorAll('.weekday-chip.active')).map(b => Number(b.getAttribute('data-day'))).filter(n => n);
        summary.textContent = days.length ? '每' + U.weekdayList(days) + '重复' : '请选择至少一个星期';
      } else if (freq === 'monthly') {
        const d = document.getElementById('repeatDay');
        summary.textContent = '每月' + (d ? d.value : '') + '号重复（小月自动落到月末）';
      } else if (freq === 'yearly') {
        const m = document.getElementById('repeatMonth'), d = document.getElementById('repeatDay');
        summary.textContent = '每年' + (m ? m.value : '') + '月' + (d ? d.value : '') + '日重复';
      }
    }
  }

  // ================= events =================
  document.addEventListener('click', function (event) {
    const actionEl = event.target.closest ? event.target.closest('[data-action]') : null;
    if (actionEl) {
      const action = actionEl.getAttribute('data-action');
      if (action === 'close-sheet') { closeSheet(); return; }
      if (action === 'pick-goal-color') {
        if (!ui.sheet || !ui.sheet.data) return;
        ui.sheet.data.color = actionEl.getAttribute('data-color');
        document.querySelectorAll('.color-chip').forEach(c => c.classList.toggle('active', c === actionEl));
        return;
      }
      handleAction(action, actionEl, event);
      return;
    }
    if (event.target.classList && event.target.classList.contains('sheet-overlay')) { closeSheet(); return; }
    if (Date.now() < (ui.suppressClickUntil || 0)) return;
    const track = event.target.closest ? event.target.closest('.timeline-track') : null;
    if (track && !event.target.closest('.task-block')) {
      const rect = track.getBoundingClientRect();
      const y = event.clientY - rect.top;
      if (y >= 0 && y <= 24 * HOUR) {
        const mins = U.clamp(Math.round((y / HOUR * 60) / 15) * 15, 0, 23 * 60 + 45);
        openTaskSheet(null, { date: track.getAttribute('data-date'), start: U.minToTime(mins), end: U.minToTime(mins + 60) });
      }
      return;
    }
    const weekCol = event.target.closest ? event.target.closest('.week-col') : null;
    if (weekCol && !event.target.closest('.week-task')) {
      const rect = weekCol.getBoundingClientRect();
      const y = event.clientY - rect.top;
      if (y >= 0 && y <= 24 * WEEK_HOUR) {
        const mins = U.clamp(Math.round((y / WEEK_HOUR * 60) / 15) * 15, 0, 23 * 60 + 45);
        openTaskSheet(null, { date: weekCol.getAttribute('data-date'), start: U.minToTime(mins), end: U.minToTime(mins + 60) });
      }
    }
  });

  function loadReminderHealth(forceRender) {
    const raw = callNative('getReminderHealth');
    if (raw) {
      try {
        ui.reminderHealth = JSON.parse(raw);
        if (nativeSettings) {
          nativeSettings.notifications = !!ui.reminderHealth.notifications;
          nativeSettings.exactAlarm = !!ui.reminderHealth.exactAlarm;
        }
      } catch (e) { /* ignore */ }
    } else {
      ui.reminderHealth = {
        notifications: nativeSettings.notifications !== false,
        channelImportance: 3, exactAlarm: nativeSettings.exactAlarm !== false,
        batteryIgnored: false, lastReminderAt: 0, manufacturer: 'Android',
        webViewVersion: nativeSettings.webViewVersion || '未知', sdk: nativeSettings.sdk || 0
      };
    }
    if (forceRender && state.activeTab === 'settings' && ui.settingsPage === 'health') render();
  }

  function handleAction(action, el, event) {
    switch (action) {
      case 'toast-action': {
        const fn = ui.toastAction;
        ui.toastAction = null;
        if (typeof fn === 'function') fn();
        return;
      }
      case 'tab': {
        state.activeTab = el.getAttribute('data-tab') || 'today';
        ui.goalDetail = null;
        ui.timelineScroll = null;
        ui.settingsPage = 'home';
        renderWithTop();
        return;
      }
      case 'quick-focus': state.activeTab = 'focus'; renderWithTop(); return;
      case 'open-focus': state.activeTab = 'focus'; renderWithTop(); return;
      case 'back-checkin': state.activeTab = 'checkin'; renderWithTop(); return;
      case 'heatmap-day': state.selectedDate = el.getAttribute('data-date') || U.todayStr(); state.activeTab = 'today'; state.view = 'day'; ui.timelineScroll = null; renderWithTop(); return;
      case 'shift-day': state.selectedDate = U.addDays(state.selectedDate, Number(el.getAttribute('data-delta')) || 0); ui.timelineScroll = null; renderWithTop(); return;
      case 'today': state.selectedDate = U.todayStr(); ui.timelineScroll = null; renderWithTop(); return;
      case 'quick-date': state.selectedDate = el.getAttribute('data-date') || U.todayStr(); ui.timelineScroll = null; renderWithTop(); return;
      case 'switch-view': state.view = el.getAttribute('data-view') === 'week' ? 'week' : 'day'; render(); return;
      case 'shift-week': state.selectedDate = U.addDays(state.selectedDate, Number(el.getAttribute('data-delta')) * 7); ui.timelineScroll = null; renderWithTop(); return;
      case 'calendar-prev': ui.calMonth = new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth() - 1, 1); render(); return;
      case 'calendar-next': ui.calMonth = new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth() + 1, 1); render(); return;
      case 'calendar-today': state.selectedDate = U.todayStr(); ui.calMonth = firstOfMonth(state.selectedDate); render(); return;
      case 'cal-select': state.selectedDate = el.getAttribute('data-date'); render(); return;
      case 'open-day': state.activeTab = 'today'; state.view = 'day'; ui.timelineScroll = null; renderWithTop(); return;
      case 'open-goal': ui.goalDetail = el.getAttribute('data-id'); renderWithTop(); return;
      case 'back-goals': ui.goalDetail = null; renderWithTop(); return;
      case 'open-task': if (Date.now() < (ui.suppressClickUntil || 0)) return; openTaskSheet(el.getAttribute('data-id')); return;
      case 'toggle-task': {
        const t = state.tasks.find(x => x.id === el.getAttribute('data-id') && !x.deletedAt);
        if (!t) return;
        t.done = !t.done;
        t.completedAt = t.done ? Date.now() : 0;
        t.updatedAt = Date.now();
        saveState();
        render();
        return;
      }
      case 'fab-task': {
        const goalId = ui.goalDetail || '';
        if (state.activeTab === 'calendar') openTaskSheet(null, { date: state.selectedDate, goalId: goalId });
        else openTaskSheet(null, { date: state.selectedDate, goalId: goalId });
        return;
      }
      case 'fab-goal': openGoalSheet(); return;
      case 'add-task-inline': openTaskSheet(null, { date: state.selectedDate, goalId: el.getAttribute('data-goal') || '', subGoalId: el.getAttribute('data-sub') || '' }); return;
      case 'new-subgoal': openSubGoalSheet(el.getAttribute('data-goal')); return;
      case 'edit-goal': openGoalSheet(el.getAttribute('data-id')); return;
      case 'new-memo': openMemoSheet(); return;
      case 'open-memo': openMemoSheet(el.getAttribute('data-id')); return;
      case 'pin-memo': {
        const m = state.memos.find(x => x.id === el.getAttribute('data-id'));
        if (!m) return;
        m.pinned = !m.pinned; m.updatedAt = Date.now(); saveState(); render(); return;
      }
      case 'checkin-goal': {
        ui.checkinGoal = el.getAttribute('data-id') || '';
        render();
        return;
      }
      case 'checkin-open-goal': {
        const gid = el.getAttribute('data-id') || '';
        if (!goalById(gid)) return;
        state.activeTab = 'goals';
        ui.goalDetail = gid;
        ui.timelineScroll = null;
        renderWithTop();
        return;
      }
      case 'new-habit': openHabitSheet(null, el.getAttribute('data-goal') || ''); return;
      case 'open-habit': openHabitSheet(el.getAttribute('data-id')); return;
      case 'toggle-habit': {
        const h = habitById(el.getAttribute('data-id'));
        if (!h) return;
        const date = el.getAttribute('data-date') || U.todayStr();
        if (!U.isValidDate(date) || date > U.todayStr()) return;
        h.records = h.records || [];
        const i = h.records.indexOf(date);
        if (i >= 0) h.records.splice(i, 1);
        else { h.records.push(date); h.records.sort(); }
        h.updatedAt = Date.now();
        saveState(); render();
        return;
      }
      case 'toggle-habit-day': {
        if (!ui.sheet || ui.sheet.type !== 'habit') return;
        el.classList.toggle('active');
        return;
      }
      case 'habit-preset': {
        if (!ui.sheet || ui.sheet.type !== 'habit') return;
        const days = (el.getAttribute('data-days') || '').split(',').map(Number);
        document.querySelectorAll('#habitDays .weekday-chip[data-day]').forEach(b => b.classList.toggle('active', days.indexOf(Number(b.getAttribute('data-day'))) >= 0));
        return;
      }
      case 'delete-habit': {
        if (!ui.sheet) return;
        if (!askConfirm('删除这个打卡项及它的打卡记录？')) return;
        const id = el.getAttribute('data-id') || ui.sheet.data.id;
        state.habits = (state.habits || []).filter(h => h.id !== id);
        saveState(); closeSheet(); render(); toast('打卡项已删除'); return;
      }
      case 'focus-preset': {
        if (ui.focus.running) { toast('先暂停当前专注'); return; }
        const sec = Number(el.getAttribute('data-seconds')) || 1500;
        ui.focus.duration = sec; ui.focus.remaining = sec; render(); return;
      }
      case 'focus-start': {
        if (ui.focus.running) {
          ui.focus.remaining = Math.max(0, Math.round((ui.focus.endAt - Date.now()) / 1000));
          ui.focus.running = false; callNative('cancelFocusEnd'); render();
        } else {
          if (ui.focus.remaining <= 0) ui.focus.remaining = ui.focus.duration;
          ui.focus.running = true; ui.focus.endAt = Date.now() + ui.focus.remaining * 1000;
          const task = selectedFocusTask();
          callNative('scheduleFocusEnd', ui.focus.remaining, task ? task.title : '专注时间');
          render();
        }
        return;
      }
      case 'focus-reset': ui.focus.running = false; ui.focus.remaining = ui.focus.duration; callNative('cancelFocusEnd'); render(); return;
      case 'open-manual': openManual(false); return;
      case 'close-manual': closeManual(); return;
      case 'pick-wallpaper':
        if (nativeAvailable && window.Android.pickWallpaperSource) window.Android.pickWallpaperSource();
        else toast('打包后的 App 才能选择壁纸');
        return;
      case 'save-crop': saveCrop(); return;
      case 'calendar-mode': state.settings.calendarMode = el.getAttribute('data-mode') === 'tile' ? 'tile' : 'cover'; saveState(); render(); return;
      case 'pick-calendar': callNative('pickImage', 'calendar'); return;
      case 'clear-calendar': callNative('clearImage', 'calendar'); images.calendar = ''; applyImages(); render(); toast('已移除日历背景图'); return;
      case 'pick-icon': callNative('pickImage', 'icon'); return;
      case 'set-theme': {
        const theme = TT.THEMES.find(t => t.id === el.getAttribute('data-theme'));
        if (!theme) return;
        state.settings.theme = theme.id;
        state.settings.accent = theme.accent;
        state.settings.accent2 = theme.accent2;
        state.settings.mode = theme.mode;
        state.settings.customAccent = false;
        saveState(); applyAppearance(); render();
        return;
      }
      case 'reset-theme': {
        const theme = TT.THEMES.find(t => t.id === state.settings.theme) || TT.THEMES[0];
        state.settings.accent = theme.accent;
        state.settings.accent2 = theme.accent2;
        state.settings.customAccent = false;
        if (state.settings.theme === 'custom') state.settings.theme = theme.id;
        saveState(); applyAppearance(); render(); toast('已恢复主题默认配色'); return;
      }
      case 'set-mode': {
        const mode = el.getAttribute('data-mode');
        if (['system', 'light', 'dark'].indexOf(mode) < 0) return;
        state.settings.mode = mode; saveState(); applyAppearance(); render(); return;
      }
      case 'set-font-preset': {
        state.settings.fontZoom = U.clamp(Number(el.getAttribute('data-value')) || 100, 80, 150);
        applyFontZoom(); saveState(); render(); return;
      }
      case 'pick-ring': callNative('pickRingtone', el.getAttribute('data-kind') || 'reminder'); return;
      case 'pin-shortcut': callNative('pinShortcut', '时序'); return;
      case 'pin-widget': callNative('requestPinWidget'); return;
      case 'pin-icon-widget': callNative('requestPinIconWidget'); return;
      case 'export-backup': if (!nativeAvailable) { toast('打包后的 App 才能使用系统备份'); return; } callNative('exportBackup', JSON.stringify(state, null, 2), '时序备份.json'); return;
      case 'import-backup': if (!nativeAvailable) { toast('打包后的 App 才能使用系统备份'); return; } callNative('importBackup'); return;
      case 'request-notifications': callNative('requestNotifications'); return;
      case 'request-exact': callNative('requestExactAlarm'); return;
      case 'about': toast('贤哥设计的时序app · v1.6 修复版'); return;
      case 'about-webview': {
        const h = ui.reminderHealth;
        toast('系统 WebView：' + ((h && h.webViewVersion) || nativeSettings.webViewVersion || '未知'));
        return;
      }
      case 'settings-open': {
        const page = el.getAttribute('data-page') || el.getAttribute('data-kind') || 'home';
        ui.settingsPage = page;
        if (page === 'health') loadReminderHealth(false);
        renderWithTop();
        return;
      }
      case 'settings-back': ui.settingsPage = 'home'; renderWithTop(); return;
      case 'open-all': state.activeTab = 'all'; ui.allQuery = ''; ui.allStatus = 'all'; ui.allPriority = 'all'; ui.allTag = 'all'; renderWithTop(); return;
      case 'open-overdue': state.activeTab = 'all'; ui.allStatus = 'overdue'; ui.allPriority = 'all'; ui.allTag = 'all'; renderWithTop(); return;
      case 'exit-all': state.activeTab = 'today'; renderWithTop(); return;
      case 'all-status': ui.allStatus = el.getAttribute('data-value') || 'all'; render(); return;
      case 'all-priority': ui.allPriority = el.getAttribute('data-value') || 'all'; render(); return;
      case 'all-tag': ui.allTag = el.getAttribute('data-value') || 'all'; render(); return;
      case 'all-reset': ui.allQuery = ''; ui.allStatus = 'all'; ui.allPriority = 'all'; ui.allTag = 'all'; ui.allSort = 'time'; render(); return;
      case 'request-calendar':
        if (!nativeAvailable) { toast('打包后的 App 才能接入系统日历'); return; }
        ui.calendarPermission = null; ui.sysLoadedKey = ''; ui.sysPendingKey = '';
        callNative('requestCalendarPermission');
        return;
      case 'refresh-calendar': ui.sysLoadedKey = ''; render(); return;
      case 'open-sys-event': callNative('openCalendarEvent', el.getAttribute('data-event-id')); return;
      case 'open-channel-settings': callNative('openChannelSettings'); return;
      case 'request-ignore-battery': callNative('requestIgnoreBattery'); return;
      case 'open-app-settings': callNative('openAppSettings'); return;
      case 'refresh-health': loadReminderHealth(true); toast('已刷新'); return;
      case 'test-reminder': {
        const sec = Number(el.getAttribute('data-seconds')) || 10;
        callNative('scheduleTestReminder', sec);
        toast(sec >= 60 ? '已安排 1 分钟后的测试提醒' : '已安排 10 秒后的测试提醒');
        return;
      }
      case 'generate-feedback': {
        const ta = document.getElementById('feedbackText');
        const userText = ta ? ta.value.trim() : '';
        let diag = callNative('getDiagnostics');
        if (!diag) diag = '时序 v1.6\n系统 WebView：' + (nativeSettings.webViewVersion || '未知') + '\nAndroid SDK：' + (nativeSettings.sdk || '未知');
        ui.feedbackText = (userText ? userText + '\n\n---- 诊断信息 ----\n' : '') + diag;
        render();
        toast('诊断信息已生成');
        return;
      }
      case 'copy-feedback': {
        const ta = document.getElementById('feedbackText');
        const text = ta ? ta.value : ui.feedbackText;
        if (!text) { toast('先写点内容或生成诊断信息'); return; }
        callNative('copyText', text);
        toast('已复制');
        return;
      }
      case 'share-feedback': {
        const ta = document.getElementById('feedbackText');
        const text = ta ? ta.value : ui.feedbackText;
        if (!text) { toast('先写点内容或生成诊断信息'); return; }
        callNative('shareText', text);
        return;
      }
      case 'set-task-priority': {
        if (!ui.sheet || ui.sheet.type !== 'task') return;
        const v = Number(el.getAttribute('data-priority')) || 0;
        ui.sheet.data.priority = v;
        document.querySelectorAll('.pri-chip').forEach(b => b.classList.toggle('active', b === el));
        return;
      }
      case 'toggle-task-tag': {
        if (!ui.sheet || ui.sheet.type !== 'task') return;
        el.classList.toggle('active');
        const selected = Array.from(document.querySelectorAll('.tag-picker .tag-chip.active')).map(b => b.getAttribute('data-tag'));
        ui.sheet.data.tags = selected;
        return;
      }
      case 'toggle-repeat-day': {
        el.classList.toggle('active');
        updateRepeatPanelDom();
        return;
      }
      case 'repeat-preset': {
        const days = (el.getAttribute('data-days') || '').split(',').map(Number);
        document.querySelectorAll('#taskRepeatPanel .weekday-chip[data-day]').forEach(b => b.classList.toggle('active', days.indexOf(Number(b.getAttribute('data-day'))) >= 0));
        updateRepeatPanelDom();
        return;
      }
      case 'add-subtask-row': {
        const box = document.getElementById('subtaskEditor');
        if (!box) return;
        box.insertAdjacentHTML('beforeend', '<div class="subtask-edit" data-id=""><input type="checkbox" class="subtask-done"><input type="text" class="subtask-title" maxlength="80" placeholder="子任务内容"><button type="button" class="subtask-remove" data-action="remove-subtask-row" aria-label="删除子任务">×</button></div>');
        const inputs = box.querySelectorAll('.subtask-title');
        if (inputs.length) inputs[inputs.length - 1].focus();
        return;
      }
      case 'remove-subtask-row': {
        const row = el.closest ? el.closest('.subtask-edit') : null;
        if (row && row.parentNode) row.parentNode.removeChild(row);
        return;
      }
      case 'reschedule-task': {
        const id = el.getAttribute('data-id') || (ui.sheet && ui.sheet.data ? ui.sheet.data.id : '');
        const t = state.tasks.find(x => x.id === id && !x.deletedAt);
        if (!t) return;
        const oldDate = t.date;
        t.rescheduledFrom = oldDate;
        t.date = U.addDays(U.todayStr(), Number(el.getAttribute('data-delta')) || 0);
        t.updatedAt = Date.now();
        saveState(); closeSheet(); render(); toast('已顺延到 ' + U.monthDay(t.date));
        return;
      }
      case 'duplicate-task': {
        if (!ui.sheet || ui.sheet.type !== 'task' || !ui.sheet.data.id) return;
        const src = state.tasks.find(x => x.id === ui.sheet.data.id && !x.deletedAt);
        if (!src) return;
        const copy = S.cloneRepeatInstance(src, src.date);
        copy.title = src.title + ' 副本';
        copy.done = false; copy.completedAt = 0;
        if (copy.repeat) copy.repeat.seriesId = U.uid('s');
        state.tasks.push(copy);
        saveState(); closeSheet(); render(); toast('已复制任务');
        return;
      }
      case 'save-template-from-task': {
        if (!ui.sheet || ui.sheet.type !== 'task') return;
        const titleEl = document.getElementById('taskTitle');
        const title = titleEl ? titleEl.value.trim() : '';
        if (!title) { showFormError('taskError', '先填写任务名称'); return; }
        const note = (document.getElementById('taskNote').value || '').trim().slice(0, 500);
        const priority = Number(ui.sheet.data.priority) || 0;
        const tags = (ui.sheet.data.tags || []).slice(0, 5);
        const rems = collectReminders();
        const stEl = document.getElementById('taskStart'), enEl = document.getElementById('taskEnd');
        let dur = 60;
        if (stEl && enEl && stEl.value && enEl.value) dur = Math.max(15, U.timeToMin(enEl.value) - U.timeToMin(stEl.value));
        const tpl = { id: U.uid('tpl'), title: title, note: note, priority: priority, tags: tags, reminders: rems, durationMin: dur };
        const existing = state.templates.find(x => x.title === title);
        if (existing) Object.assign(existing, tpl, { id: existing.id });
        else state.templates.push(tpl);
        saveState(); toast('已存为模板');
        return;
      }
      case 'delete-task': {
        if (!ui.sheet) return;
        const id = el.getAttribute('data-id') || ui.sheet.data.id;
        const t = state.tasks.find(x => x.id === id && !x.deletedAt);
        if (!t) return;
        let ids = [t.id];
        if (t.repeat && t.repeat.seriesId) {
          if (askConfirm('删除整个重复系列？点“取消”可只删除本次。')) {
            ids = state.tasks.filter(x => !x.deletedAt && x.repeat && x.repeat.seriesId === t.repeat.seriesId).map(x => x.id);
          } else if (!askConfirm('只删除这一次任务？')) return;
        } else if (!askConfirm('确定删除这个任务吗？')) return;
        const now = Date.now();
        ids.forEach(tid => { const x = state.tasks.find(y => y.id === tid); if (x) x.deletedAt = now; });
        saveState(); closeSheet(); render();
        toast(ids.length > 1 ? '已删除 ' + ids.length + ' 个任务' : '已移入回收站', '撤销', function () {
          ids.forEach(tid => { const x = state.tasks.find(y => y.id === tid); if (x) x.deletedAt = 0; });
          saveState(); render(); toast('已恢复');
        });
        return;
      }
      case 'restore-task': {
        const t = state.tasks.find(x => x.id === el.getAttribute('data-id'));
        if (!t) return;
        t.deletedAt = 0; t.updatedAt = Date.now();
        saveState(); render(); toast('已恢复任务');
        return;
      }
      case 'purge-task': {
        const id = el.getAttribute('data-id');
        if (!askConfirm('彻底删除后无法恢复，确定吗？')) return;
        state.tasks = state.tasks.filter(x => x.id !== id);
        saveState(); render(); toast('已彻底删除');
        return;
      }
      case 'delete-goal': {
        if (!ui.sheet) return;
        if (!askConfirm('删除目标后，目标下任务会保留但不再归到这个目标，确定删除？')) return;
        const id = el.getAttribute('data-id') || ui.sheet.data.id;
        state.goals = state.goals.filter(g => g.id !== id);
        state.tasks.forEach(t => { if (t.goalId === id) { t.goalId = ''; t.subGoalId = ''; } });
        (state.habits || []).forEach(h => { if (h.goalId === id) h.goalId = ''; });
        if (ui.checkinGoal === id) ui.checkinGoal = '';
        saveState(); closeSheet(); ui.goalDetail = null; render(); toast('目标已删除'); return;
      }
      case 'delete-memo': {
        if (!ui.sheet) return;
        if (!askConfirm('删除这条备忘？')) return;
        state.memos = state.memos.filter(m => m.id !== el.getAttribute('data-id'));
        saveState(); closeSheet(); render(); toast('备忘已删除'); return;
      }
    }
  }

  document.addEventListener('change', function (event) {
    const el = event.target;
    if (el.dataset && el.dataset.setting) {
      const key = el.dataset.setting;
      if (key === 'accent') {
        const value = /^#[0-9a-fA-F]{6}$/.test(el.value) ? el.value : '#4863eb';
        state.settings.accent = value; state.settings.accent2 = value; state.settings.customAccent = true;
        applyAppearance();
      } else if (key === 'fontZoom') {
        state.settings.fontZoom = U.clamp(Math.round(Number(el.value) || 100), 80, 150);
        applyFontZoom();
      } else {
        state.settings[key] = Number(el.value);
        applyAppearance();
      }
      saveState();
      if (state.activeTab === 'settings') render();
      return;
    }
    if (el.id === 'taskGoal') {
      const sub = document.getElementById('taskSubGoal');
      if (sub) { sub.innerHTML = subGoalOptions(el.value, ''); sub.disabled = !el.value; }
    } else if (el.id === 'taskNoTime') {
      updateTaskNoTimeDom();
    } else if (el.id === 'taskRepeatOn' || el.id === 'repeatFreq') {
      updateRepeatPanelDom();
    } else if (el.id === 'taskTemplate') {
      if (el.value) applyTaskTemplate(el.value);
    } else if (el.id === 'focusTask') {
      ui.focus.taskId = el.value; updateCountdownDom();
    } else if (el.id === 'allSort') {
      ui.allSort = el.value; const list = document.getElementById('allList'); if (list) list.innerHTML = renderAllList();
    } else if (el.id === 'habitScheduleType') {
      updateHabitScheduleDom();
    }
  });

  document.addEventListener('input', function (event) {
    const el = event.target;
    if (el.dataset && el.dataset.setting) {
      const key = el.dataset.setting;
      if (key === 'accent') {
        const value = /^#[0-9a-fA-F]{6}$/.test(el.value) ? el.value : '#4863eb';
        state.settings.accent = value; state.settings.accent2 = value; state.settings.customAccent = true;
        applyAppearance();
      } else if (key === 'fontZoom') {
        state.settings.fontZoom = U.clamp(Math.round(Number(el.value) || 100), 80, 150);
        const label = document.getElementById('range-fontZoom'); if (label) label.textContent = state.settings.fontZoom + '%';
        applyFontZoom();
      } else {
        state.settings[key] = Number(el.value);
        applyAppearance();
        const label = document.getElementById('range-' + key);
        if (label) label.textContent = el.value + (key === 'wallpaperBlur' ? 'px' : '%');
      }
      return;
    }
    if (el.id === 'memoSearch') {
      ui.memoSearch = el.value;
      const list = document.getElementById('memoList');
      if (list) {
        const q = ui.memoSearch.trim().toLowerCase();
        const memos = state.memos.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0)).filter(m => !q || (m.title + ' ' + m.content).toLowerCase().includes(q));
        list.innerHTML = renderMemoItems(memos);
      }
    } else if (el.id === 'allSearch') {
      ui.allQuery = el.value;
      const list = document.getElementById('allList'); if (list) list.innerHTML = renderAllList();
    } else if (el.id === 'feedbackText') {
      ui.feedbackText = el.value;
    } else if (el.id === 'repeatDay' || el.id === 'repeatMonth') {
      updateRepeatPanelDom();
    }
  });

  document.addEventListener('submit', function (event) {
    if (event.target.id === 'quickAddForm') { event.preventDefault(); quickAddTask(); }
    else if (event.target.id === 'taskForm') { event.preventDefault(); saveTaskForm(); }
    else if (event.target.id === 'goalForm') { event.preventDefault(); saveGoalForm(); }
    else if (event.target.id === 'subgoalForm') { event.preventDefault(); saveSubGoalForm(); }
    else if (event.target.id === 'memoForm') { event.preventDefault(); saveMemoForm(); }
    else if (event.target.id === 'habitForm') { event.preventDefault(); saveHabitForm(); }
  });

  function showFormError(id, message) {
    const box = document.getElementById(id);
    if (box) { box.textContent = message; box.classList.add('show'); }
  }

  function quickAddTask() {
    const input = document.getElementById('quickAddInput');
    if (!input) return;
    const title = (input.value || '').trim().slice(0, 80);
    if (!title) return;
    const t = {
      id: U.uid('t'), title: title, note: '', date: state.selectedDate, start: '', end: '',
      done: false, goalId: '', subGoalId: '', priority: 0, tags: [], subtasks: [], reminders: [], remind: -1,
      repeat: null, deletedAt: 0, rescheduledFrom: '', createdAt: Date.now(), completedAt: 0, updatedAt: Date.now()
    };
    state.tasks.push(t);
    saveState(); render(); toast('已添加到待安排');
    setTimeout(function () { const x = document.getElementById('quickAddInput'); if (x) x.focus(); }, 30);
  }

  function applyTaskTemplate(tplId) {
    const tpl = state.templates.find(x => x.id === tplId);
    if (!tpl) return;
    const setVal = function (id, v) { const e = document.getElementById(id); if (e) e.value = v; };
    setVal('taskTitle', tpl.title);
    setVal('taskNote', tpl.note || '');
    document.querySelectorAll('.pri-chip').forEach(b => b.classList.toggle('active', Number(b.getAttribute('data-priority')) === tpl.priority));
    if (ui.sheet && ui.sheet.data) ui.sheet.data.priority = tpl.priority;
    const tagBox = document.getElementById('taskNewTags');
    if (tagBox) tagBox.value = (tpl.tags || []).filter(t => state.tags.indexOf(t) < 0).join(',');
    document.querySelectorAll('.tag-picker .tag-chip').forEach(b => b.classList.toggle('active', (tpl.tags || []).indexOf(b.getAttribute('data-tag')) >= 0));
    if (ui.sheet && ui.sheet.data) ui.sheet.data.tags = (tpl.tags || []).filter(t => state.tags.indexOf(t) >= 0);
    document.querySelectorAll('.task-remind-cb').forEach(cb => { cb.checked = (tpl.reminders || []).some(r => Number(r.offsetMin) === Number(cb.value)); });
    const st = document.getElementById('taskStart'), en = document.getElementById('taskEnd'), nt = document.getElementById('taskNoTime');
    if (nt && st && en) {
      nt.checked = false; updateTaskNoTimeDom();
      if (!st.value) st.value = '09:00';
      en.value = U.minToTime(U.timeToMin(st.value) + (tpl.durationMin || 60));
    }
  }

  function collectReminders() {
    const vals = [];
    document.querySelectorAll('.task-remind-cb:checked').forEach(cb => { const v = Number(cb.value); if (vals.indexOf(v) < 0) vals.push(v); });
    const customEl = document.getElementById('taskRemindCustom');
    if (customEl && customEl.value !== '') {
      const v = Math.round(Number(customEl.value));
      if (isFinite(v) && v >= 1 && v <= 10080 && vals.indexOf(v) < 0) vals.push(v);
    }
    vals.sort((a, b) => a - b);
    const existing = (ui.sheet && ui.sheet.data && ui.sheet.data.reminders) || [];
    return vals.map(v => {
      const old = existing.find(r => Number(r.offsetMin) === v);
      return { id: old && old.id ? old.id : U.uid('r'), offsetMin: v };
    });
  }

  function saveTaskForm() {
    const s = ui.sheet;
    if (!s || s.type !== 'task') return;
    const title = (document.getElementById('taskTitle').value || '').trim();
    const noTime = document.getElementById('taskNoTime').checked;
    const date = document.getElementById('taskDate').value;
    const start = noTime ? '' : document.getElementById('taskStart').value;
    const end = noTime ? '' : document.getElementById('taskEnd').value;
    const goalId = document.getElementById('taskGoal').value || '';
    const subGoalId = document.getElementById('taskSubGoal').value || '';
    const note = (document.getElementById('taskNote').value || '').trim();
    const doneEl = document.getElementById('taskDone');
    const done = doneEl ? !!doneEl.checked : !!s.data.done;
    if (!title) { showFormError('taskError', '先写一下任务名称'); return; }
    if (!date) { showFormError('taskError', '请选择日期'); return; }
    if (!noTime) {
      if (!start || !end) { showFormError('taskError', '请填写开始和结束时间'); return; }
      if (U.timeToMin(end) <= U.timeToMin(start)) { showFormError('taskError', '结束时间要晚于开始时间'); return; }
    }
    const priority = Number(s.data.priority) || 0;
    const tags = [];
    document.querySelectorAll('.tag-picker .tag-chip.active').forEach(b => { const v = b.getAttribute('data-tag'); if (v && tags.indexOf(v) < 0 && tags.length < 5) tags.push(v); });
    const newTagsEl = document.getElementById('taskNewTags');
    if (newTagsEl && newTagsEl.value.trim()) {
      newTagsEl.value.split(/[,，\s]+/).forEach(function (raw) {
        const v = raw.replace(/^#/, '').trim().slice(0, 20);
        if (!v || tags.length >= 5) return;
        if (tags.indexOf(v) < 0) tags.push(v);
        if (state.tags.indexOf(v) < 0) state.tags.push(v);
      });
    }
    const reminders = collectReminders();
    let repeat = null;
    const repeatOn = document.getElementById('taskRepeatOn');
    if (repeatOn && repeatOn.checked) {
      const freq = document.getElementById('repeatFreq').value;
      const baseD = U.parseDate(date);
      const untilEl = document.getElementById('repeatUntil');
      const until = untilEl ? untilEl.value : '';
      if (until && until < date) { showFormError('taskError', '重复截止日期不能早于任务日期'); return; }
      if (freq === 'weekly') {
        const days = [];
        document.querySelectorAll('#taskRepeatPanel .weekday-chip.active[data-day]').forEach(b => { const n = Number(b.getAttribute('data-day')); if (n >= 1 && n <= 7 && days.indexOf(n) < 0) days.push(n); });
        days.sort((a, b) => a - b);
        if (!days.length) { showFormError('taskError', '请选择至少一个星期几'); return; }
        repeat = { freq: 'weekly', weekdays: days, day: baseD.getDate(), month: baseD.getMonth() + 1, until: until || '', seriesId: (s.data.repeat && s.data.repeat.seriesId) || U.uid('s') };
      } else if (freq === 'monthly') {
        const day = Math.round(Number(document.getElementById('repeatDay').value));
        if (!(day >= 1 && day <= 31)) { showFormError('taskError', '每月几号要在 1 到 31 之间'); return; }
        repeat = { freq: 'monthly', weekdays: [], day: day, month: baseD.getMonth() + 1, until: until || '', seriesId: (s.data.repeat && s.data.repeat.seriesId) || U.uid('s') };
      } else if (freq === 'yearly') {
        const month = Math.round(Number(document.getElementById('repeatMonth').value));
        const day = Math.round(Number(document.getElementById('repeatDay').value));
        if (!(month >= 1 && month <= 12) || !(day >= 1 && day <= 31)) { showFormError('taskError', '请填写正确的月份和日期'); return; }
        repeat = { freq: 'yearly', weekdays: [], day: day, month: month, until: until || '', seriesId: (s.data.repeat && s.data.repeat.seriesId) || U.uid('s') };
      } else {
        repeat = { freq: 'daily', weekdays: [], day: baseD.getDate(), month: baseD.getMonth() + 1, until: until || '', seriesId: (s.data.repeat && s.data.repeat.seriesId) || U.uid('s') };
      }
    }
    const subtasks = [];
    document.querySelectorAll('#subtaskEditor .subtask-edit').forEach(function (row) {
      const inp = row.querySelector('.subtask-title');
      const txt = inp ? inp.value.trim().slice(0, 80) : '';
      if (!txt) return;
      const cb = row.querySelector('.subtask-done');
      subtasks.push({ id: row.getAttribute('data-id') || U.uid('st'), title: txt, done: !!(cb && cb.checked) });
    });
    // 冲突检测
    if (!noTime) {
      const conflict = S.activeTasks(state).find(function (x) {
        if (x.id === s.data.id || x.date !== date || !x.start || !x.end) return false;
        return U.timeToMin(start) < U.timeToMin(x.end) && U.timeToMin(x.start) < U.timeToMin(end);
      });
      if (conflict && !askConfirm('与“' + conflict.title + '”（' + conflict.start + '–' + conflict.end + '）时间重叠，仍然保存吗？')) {
        showFormError('taskError', '与已有任务时间冲突，请调整时间');
        return;
      }
    }
    const data = s.data;
    const t = {
      id: data.id || U.uid('t'),
      title: title, note: note, date: date, start: start, end: end, done: done,
      goalId: goalId, subGoalId: subGoalId, priority: U.clamp(Math.round(priority), 0, 3),
      tags: tags, subtasks: subtasks, reminders: reminders,
      remind: reminders.length ? reminders[0].offsetMin : -1,
      repeat: repeat, deletedAt: 0, rescheduledFrom: data.rescheduledFrom || '',
      createdAt: data.createdAt || Date.now(),
      completedAt: done ? (data.done && data.completedAt ? data.completedAt : Date.now()) : 0,
      updatedAt: Date.now()
    };
    if (s.mode === 'edit') {
      const idx = state.tasks.findIndex(x => x.id === data.id);
      if (idx >= 0) state.tasks[idx] = t;
      const scopeEl = document.getElementById('taskEditScope');
      if (scopeEl && scopeEl.value === 'future' && t.repeat && t.repeat.seriesId) {
        state.tasks.forEach(function (x, i) {
          if (i === idx || x.deletedAt || !x.repeat || x.repeat.seriesId !== t.repeat.seriesId) return;
          if (x.date < data.date) return;
          x.title = t.title; x.note = t.note; x.priority = t.priority;
          x.tags = t.tags.slice(); x.reminders = t.reminders.map(r => ({ id: U.uid('r'), offsetMin: r.offsetMin }));
          x.goalId = t.goalId; x.subGoalId = t.subGoalId; x.start = t.start; x.end = t.end;
          x.repeat = Object.assign({}, t.repeat, { weekdays: (t.repeat.weekdays || []).slice() });
          x.updatedAt = Date.now();
        });
      }
    } else {
      state.tasks.push(t);
    }
    if (t.date) state.selectedDate = t.date;
    saveState(); closeSheet(); render(); toast(s.mode === 'edit' ? '任务已更新' : '任务已添加');
  }

  function saveGoalForm() {
    const s = ui.sheet;
    if (!s || s.type !== 'goal') return;
    const title = (document.getElementById('goalTitle').value || '').trim();
    const note = (document.getElementById('goalNote').value || '').trim();
    if (!title) { showFormError('goalError', '先写一下目标名称'); return; }
    const data = s.data;
    if (s.mode === 'edit') {
      const g = goalById(data.id);
      if (g) { g.title = title; g.note = note; g.color = data.color; }
    } else {
      state.goals.push({ id: U.uid('g'), title: title, note: note, color: data.color || TT.COLORS[0], createdAt: Date.now(), subGoals: [] });
    }
    saveState(); closeSheet(); render(); toast(s.mode === 'edit' ? '目标已更新' : '目标已创建');
  }

  function saveSubGoalForm() {
    const s = ui.sheet;
    if (!s || s.type !== 'subgoal') return;
    const title = (document.getElementById('subgoalTitle').value || '').trim();
    const note = (document.getElementById('subgoalNote').value || '').trim();
    if (!title) { showFormError('subgoalError', '先写一下小目标名称'); return; }
    const goal = goalById(s.goalId);
    if (!goal) return;
    goal.subGoals = goal.subGoals || [];
    goal.subGoals.push({ id: U.uid('sg'), title: title, note: note, createdAt: Date.now() });
    saveState(); closeSheet(); render(); toast('小目标已添加');
  }

  function saveHabitForm() {
    const s = ui.sheet;
    if (!s || s.type !== 'habit') return;
    const title = (document.getElementById('habitTitle').value || '').trim().slice(0, 80);
    if (!title) { showFormError('habitError', '先写一下打卡项名称'); return; }
    const typeEl = document.getElementById('habitScheduleType');
    const type = typeEl ? typeEl.value : 'weekdays';
    const days = [];
    let schedule;
    if (type === 'weekdays') {
      document.querySelectorAll('#habitDays .weekday-chip[data-day].active').forEach(b => {
        const n = Number(b.getAttribute('data-day'));
        if (n >= 1 && n <= 7 && days.indexOf(n) < 0) days.push(n);
      });
      days.sort((a, b) => a - b);
      if (!days.length) { showFormError('habitError', '至少选择一天'); return; }
      schedule = { type: 'weekdays', weekdays: days.slice() };
    } else {
      const count = Math.round(Number((document.getElementById('habitCount') || {}).value));
      if (type === 'weekly') {
        if (!(count >= 1 && count <= 7)) { showFormError('habitError', '每周次数要在 1 到 7 之间'); return; }
        schedule = { type: 'weekly', count: count };
      } else {
        if (!(count >= 1 && count <= 31)) { showFormError('habitError', '每月次数要在 1 到 31 之间'); return; }
        schedule = { type: 'monthly', count: count };
      }
    }
    const rtEl = document.getElementById('habitRemindTime');
    const remindTime = rtEl && /^\d{2}:\d{2}$/.test(rtEl.value || '') ? rtEl.value : '';
    const goalId = document.getElementById('habitGoal').value || '';
    const note = (document.getElementById('habitNote').value || '').trim().slice(0, 200);
    const data = s.data;
    const habit = {
      id: data.id || U.uid('h'),
      title: title,
      note: note,
      goalId: goalId,
      weekdays: type === 'weekdays' ? days.slice() : [],
      schedule: schedule,
      remindTime: remindTime,
      records: (data.records || []).slice(),
      createdAt: data.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    state.habits = state.habits || [];
    if (s.mode === 'edit') {
      const idx = state.habits.findIndex(h => h.id === data.id);
      if (idx >= 0) state.habits[idx] = habit;
    } else {
      state.habits.push(habit);
    }
    saveState(); closeSheet(); render(); toast(s.mode === 'edit' ? '打卡项已更新' : '打卡项已创建');
  }

  function saveMemoForm() {
    const s = ui.sheet;
    if (!s || s.type !== 'memo') return;
    const title = (document.getElementById('memoTitle').value || '').trim();
    const content = (document.getElementById('memoContent').value || '').trim();
    const pinned = document.getElementById('memoPinned').checked;
    if (!title && !content) { showFormError('memoError', '写点内容再保存'); return; }
    const data = s.data;
    if (s.mode === 'edit') {
      const m = state.memos.find(x => x.id === data.id);
      if (m) { m.title = title || '无标题备忘'; m.content = content; m.pinned = pinned; m.updatedAt = Date.now(); }
    } else {
      state.memos.push({ id: U.uid('m'), title: title || '无标题备忘', content: content, pinned: pinned, createdAt: Date.now(), updatedAt: Date.now() });
    }
    saveState(); closeSheet(); render(); toast('备忘已保存');
  }

  // ---------- manual ----------
  function openManual(first) { ui.sheet = { type: 'manual', first: !!first }; renderSheet(); }
  function closeManual() {
    const first = !!(ui.sheet && ui.sheet.type === 'manual' && ui.sheet.first);
    closeSheet();
    if (first) {
      callNative('setManualSeen');
      if (nativeAvailable) setTimeout(function () { callNative('requestPinIconWidget'); }, 500);
    }
  }
  window.addEventListener('message', function (event) {
    if (event.data === 'manual-close' && ui.sheet && ui.sheet.type === 'manual') closeManual();
  });

  // ================= timeline drag =================
  function clearDrag(d) {
    if (!d) return;
    if (d.timer) clearTimeout(d.timer);
    if (d.scrollTimer) clearInterval(d.scrollTimer);
    if (d.block) d.block.classList.remove('dragging');
    if (d.tip && d.tip.parentNode) d.tip.parentNode.removeChild(d.tip);
    document.body.classList.remove('dragging-task');
    ui.drag = null;
  }

  function activateDrag() {
    const d = ui.drag;
    if (!d) return;
    d.active = true;
    d.initialScrollTop = d.scroller.scrollTop;
    d.newStart = d.origStart;
    d.newEnd = d.origEnd;
    d.block.classList.add('dragging');
    document.body.classList.add('dragging-task');
    d.tip = document.createElement('div');
    d.tip.className = 'drag-tip';
    document.body.appendChild(d.tip);
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
    d.scrollTimer = setInterval(function () {
      if (!ui.drag || ui.drag !== d || !d.active) return;
      const sr = d.scroller.getBoundingClientRect();
      if (d.lastY < sr.top + 58) d.scroller.scrollTop = Math.max(0, d.scroller.scrollTop - 9);
      else if (d.lastY > sr.bottom - 58) d.scroller.scrollTop += 9;
    }, 30);
    updateDragVisual(d, 0);
  }

  function updateDragVisual(d, dy) {
    if (!d || !d.active) return;
    const duration = d.origEnd - d.origStart;
    const delta = Math.round((dy / HOUR * 60) / 15) * 15;
    let ns = d.origStart, ne = d.origEnd;
    if (d.mode === 'move') {
      ns = U.clamp(d.origStart + delta, 0, 1439 - duration);
      ne = ns + duration;
      d.block.style.top = (ns / 60 * HOUR) + 'px';
    } else if (d.mode === 'resize-top') {
      ns = U.clamp(d.origStart + delta, 0, d.origEnd - 15);
      ne = d.origEnd;
      d.block.style.top = (ns / 60 * HOUR) + 'px';
      d.block.style.height = Math.max((ne - ns) / 60 * HOUR, 14) + 'px';
    } else {
      ns = d.origStart;
      ne = U.clamp(d.origEnd + delta, d.origStart + 15, 1439);
      d.block.style.height = Math.max((ne - ns) / 60 * HOUR, 14) + 'px';
    }
    d.newStart = ns; d.newEnd = ne;
    const text = U.minToTime(ns) + ' – ' + U.minToTime(ne);
    if (d.tip) {
      d.tip.textContent = text;
      const r = d.block.getBoundingClientRect();
      let top = r.top - 34;
      if (top < 40) top = r.bottom + 8;
      d.tip.style.left = Math.max(12, Math.min(window.innerWidth - 132, r.left + r.width / 2 - 58)) + 'px';
      d.tip.style.top = top + 'px';
    }
    const tEl = d.block.querySelector('.tb-time');
    if (tEl) {
      const badges = tEl.querySelectorAll('.pri-dot, .rep-dot');
      let extra = '';
      badges.forEach(b => { extra += b.outerHTML; });
      tEl.innerHTML = text + (extra ? ' ' + extra : '');
    }
    const titleEl = d.block.querySelector('.tb-title');
    if (titleEl) titleEl.setAttribute('data-time', text);
  }

  function finishDrag(cancelled) {
    const d = ui.drag;
    if (!d) return;
    if (!d.active) { clearDrag(d); return; }
    const ns = d.newStart, ne = d.newEnd;
    const moved = !cancelled && (ns !== d.origStart || ne !== d.origEnd);
    const id = d.id;
    clearDrag(d);
    ui.suppressClickUntil = Date.now() + 400;
    if (!moved) return;
    const t = state.tasks.find(x => x.id === id && !x.deletedAt);
    if (!t) return;
    const oldStart = t.start, oldEnd = t.end;
    t.start = U.minToTime(ns); t.end = U.minToTime(ne); t.updatedAt = Date.now();
    saveState(); render();
    toast('已调整到 ' + t.start + '–' + t.end, '撤销', function () {
      const x = state.tasks.find(y => y.id === id && !y.deletedAt);
      if (!x) return;
      x.start = oldStart; x.end = oldEnd; x.updatedAt = Date.now();
      saveState(); render(); toast('已恢复原时间');
    });
  }

  function initTimelineDrag() {
    document.addEventListener('touchstart', function (e) {
      if (ui.sheet || !e.touches || e.touches.length !== 1) return;
      if (Date.now() < (ui.suppressClickUntil || 0)) return;
      const block = e.target.closest ? e.target.closest('.task-block[data-id]') : null;
      if (!block || (e.target.closest && e.target.closest('.block-check'))) return;
      const scroller = block.closest('.timeline-scroll');
      if (!scroller) return;
      const id = block.getAttribute('data-id');
      const t = state.tasks.find(x => x.id === id && !x.deletedAt);
      if (!t || !t.start) return;
      const rect = block.getBoundingClientRect();
      const touch = e.touches[0];
      const offsetY = touch.clientY - rect.top;
      let mode = 'move';
      if (offsetY <= 12) mode = 'resize-top';
      else if (rect.height - offsetY <= 12) mode = 'resize-bottom';
      const d = {
        id: id, mode: mode, startY: touch.clientY, startX: touch.clientX,
        origStart: U.timeToMin(t.start), origEnd: U.timeToMin(t.end),
        block: block, scroller: scroller, active: false, lastY: touch.clientY,
        timer: 0, scrollTimer: 0, tip: null
      };
      ui.drag = d;
      d.timer = setTimeout(activateDrag, 260);
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      const d = ui.drag;
      if (!d) return;
      if (!d.active) {
        const touch = e.touches[0];
        if (Math.abs(touch.clientY - d.startY) > 8 || Math.abs(touch.clientX - d.startX) > 8) clearDrag(d);
        return;
      }
      if (e.cancelable) e.preventDefault();
      const touch = e.touches[0];
      d.lastY = touch.clientY;
      const scrollDelta = d.scroller.scrollTop - (d.initialScrollTop || 0);
      updateDragVisual(d, (touch.clientY - d.startY) + scrollDelta);
    }, { passive: false });

    document.addEventListener('touchend', function () { finishDrag(false); }, { passive: true });
    document.addEventListener('touchcancel', function () { finishDrag(true); }, { passive: true });
  }

  // ================= wallpaper crop =================
  function cropSheetHtml(s) {
    return '<div class="crop-overlay"><div class="crop-top"><button type="button" data-action="close-sheet">取消</button><strong>调整壁纸</strong><button type="button" class="primary" data-action="save-crop">保存</button></div>' +
      '<div class="crop-viewport" id="cropViewport"><img id="cropImage" src="' + s.src + '" alt="壁纸预览"></div>' +
      '<div class="crop-bottom"><div class="crop-badge"><i></i>拖动图片调整位置</div><input id="cropZoom" type="range" min="1" max="3" step="0.01" value="1" aria-label="缩放壁纸"><div class="crop-hint">壁纸会铺满整个 App，不会拉伸变形；保存后可在「设置 → 外观与显示」调节遮罩和模糊。</div></div></div>';
  }

  function initCropEditor() {
    const s = ui.sheet;
    if (!s || s.type !== 'crop') return;
    const img = document.getElementById('cropImage');
    const vp = document.getElementById('cropViewport');
    const zoom = document.getElementById('cropZoom');
    if (!img || !vp || !zoom) return;
    let drag = null;
    function apply() {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const vw = vp.clientWidth, vh = vp.clientHeight;
      const base = Math.max(vw / img.naturalWidth, vh / img.naturalHeight);
      s.base = base;
      const scale = base * s.zoom;
      const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      const maxX = Math.max(0, (w - vw) / 2), maxY = Math.max(0, (h - vh) / 2);
      s.x = U.clamp(s.x, -maxX, maxX); s.y = U.clamp(s.y, -maxY, maxY);
      img.style.width = w + 'px'; img.style.height = h + 'px';
      img.style.left = ((vw - w) / 2 + s.x) + 'px';
      img.style.top = ((vh - h) / 2 + s.y) + 'px';
    }
    function fit() { s.zoom = 1; s.x = 0; s.y = 0; apply(); }
    img.onload = fit;
    if (img.complete) fit();
    zoom.oninput = function () { s.zoom = Number(zoom.value) || 1; apply(); };
    vp.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, ox: s.x, oy: s.y }; try { vp.setPointerCapture(e.pointerId); } catch (err) {} });
    vp.addEventListener('pointermove', function (e) { if (!drag) return; s.x = drag.ox + (e.clientX - drag.x); s.y = drag.oy + (e.clientY - drag.y); apply(); });
    const end = function () { drag = null; };
    vp.addEventListener('pointerup', end); vp.addEventListener('pointercancel', end);
    window.addEventListener('resize', apply);
    apply();
  }

  function saveCrop() {
    const s = ui.sheet;
    if (!s || s.type !== 'crop') return;
    const img = document.getElementById('cropImage');
    const vp = document.getElementById('cropViewport');
    if (!img || !vp || !img.naturalWidth) { toast('图片还没有准备好'); return; }
    const vw = vp.clientWidth, vh = vp.clientHeight;
    const base = Math.max(vw / img.naturalWidth, vh / img.naturalHeight);
    const scale = base * (s.zoom || 1);
    const left = (vw - img.naturalWidth * scale) / 2 + (s.x || 0);
    const top = (vh - img.naturalHeight * scale) / 2 + (s.y || 0);
    const sx = -left / scale, sy = -top / scale, sw = vw / scale, sh = vh / scale;
    const outW = 1080, outH = Math.round(outW * vh / vw);
    const canvas = document.createElement('canvas'); canvas.width = outW; canvas.height = outH;
    const ctx = canvas.getContext('2d');
    try { ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH); } catch (e) { toast('裁切失败'); return; }
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    if (nativeAvailable && window.Android.saveWallpaperData) { try { window.Android.saveWallpaperData(dataUrl); } catch (e) {} }
    images.wallpaper = dataUrl; applyImages(); closeSheet(); render(); toast('壁纸已更新');
  }

  // ================= native callbacks =================
  window.onNativeImageSource = function (kind, dataUrl) {
    if (kind === 'wallpaper' && dataUrl) { ui.sheet = { type: 'crop', src: dataUrl, zoom: 1, x: 0, y: 0, base: 1 }; renderSheet(); }
  };
  window.onNativeImage = function (kind, dataUrl) {
    if (kind === 'wallpaper' || kind === 'icon' || kind === 'calendar') {
      images[kind] = dataUrl; applyImages(); updateWidget();
      if (state.activeTab === 'settings' || state.activeTab === 'calendar') render();
      toast(kind === 'wallpaper' ? '壁纸已更新' : kind === 'calendar' ? '日历背景已更新' : '图标已更新');
    }
  };
  window.onNativeRingtone = function (kind, name) {
    nativeSettings[kind === 'focus' ? 'focusRing' : 'reminderRing'] = name;
    if (state.activeTab === 'settings') render();
    toast('铃声已更新');
  };
  window.onNativePermission = function (kind, granted) {
    if (kind === 'notifications') nativeSettings.notifications = !!granted;
    if (kind === 'calendar') {
      ui.calendarPermission = !!granted; ui.sysLoadedKey = ''; ui.sysPendingKey = ''; ui.sysEvents = [];
      if (state.activeTab === 'calendar' || state.activeTab === 'today') render();
      toast(granted ? '已接入系统日历' : '未授权读取系统日历');
    }
    if (state.activeTab === 'settings') { if (ui.settingsPage === 'health') loadReminderHealth(false); render(); }
  };
  window.onNativeImport = function (text) {
    try {
      const parsed = JSON.parse(text);
      state = S.normalizeState(parsed);
      applyImages(); applyAppearance(); applyFontZoom(); saveState();
      ui.goalDetail = null; ui.calMonth = firstOfMonth(state.selectedDate); ui.settingsPage = 'home'; ui.checkinGoal = '';
      renderWithTop(); toast('备份已导入');
    } catch (e) { toast('备份文件格式不正确'); }
  };
  window.onNativeCalendarEvents = function (jsonText) {
    let data = null;
    try { data = JSON.parse(jsonText); } catch (e) { data = null; }
    const key = ui.sysPendingKey || '';
    ui.sysPendingKey = '';
    if (!data || data.ok === false) {
      if (data && data.permission === false) {
        ui.calendarPermission = false;
        ui.sysLoadedKey = '';
      } else {
        ui.calendarPermission = true;
        ui.sysLoadedKey = key;
      }
      ui.sysEvents = [];
    } else {
      ui.calendarPermission = true;
      ui.sysLoadedKey = key;
      ui.sysEvents = Array.isArray(data.events) ? data.events : [];
    }
    if (state.activeTab === 'calendar' || state.activeTab === 'today') render();
  };
  window.onNativeResume = function () {
    if (nativeAvailable && window.Android.loadData && !ui.sheet) {
      try {
        const raw = window.Android.loadData();
        if (raw && raw !== lastSavedJson) {
          state = S.normalizeState(JSON.parse(raw));
          applyImages(); applyAppearance(); applyFontZoom();
          if (!isDesktop && S.syncHabitReminders(state)) saveState();
          if (state.activeTab === 'calendar' || state.activeTab === 'today') { ui.sysLoadedKey = ''; }
          render(); updateWidget();
        }
      } catch (e) { /* ignore */ }
    }
    if (state.activeTab === 'calendar' || state.activeTab === 'today') { ui.sysLoadedKey = ''; render(); }
    else if (state.activeTab === 'settings' && ui.settingsPage === 'health') loadReminderHealth(true);
  };
  window.onNativeShortcut = function (action) {
    if (action === 'new_task') { state.activeTab = 'today'; openTaskSheet(null, { date: state.selectedDate }); render(); }
    else if (action === 'focus') { state.activeTab = 'focus'; renderWithTop(); }
    else if (action === 'tomorrow') { state.activeTab = 'today'; state.selectedDate = U.tomorrowStr(); ui.timelineScroll = null; renderWithTop(); }
    else render();
  };
  window.onNativeBack = function () {
    if (ui.sheet) { if (ui.sheet.type === 'manual') closeManual(); else closeSheet(); return true; }
    if (state.activeTab === 'settings' && ui.settingsPage !== 'home') { ui.settingsPage = 'home'; renderWithTop(); return true; }
    if (state.activeTab === 'all') { state.activeTab = 'today'; renderWithTop(); return true; }
    if (state.activeTab === 'goals' && ui.goalDetail) { ui.goalDetail = null; render(); return true; }
    if (state.activeTab === 'focus') { state.activeTab = 'checkin'; renderWithTop(); return true; }
    if (state.activeTab !== 'today') { state.activeTab = 'today'; renderWithTop(); return true; }
    return false;
  };

  // ================= timer =================
  setInterval(function () {
    if (ui.focus.running) {
      ui.focus.remaining = Math.max(0, Math.round((ui.focus.endAt - Date.now()) / 1000));
      if (ui.focus.remaining <= 0) finishFocus(); else updateFocusDom();
    }
    updateCountdownDom();
  }, 1000);

  function finishFocus() {
    if (!ui.focus.running && ui.focus.remaining > 0) return;
    const minutes = Math.max(1, Math.round(ui.focus.duration / 60));
    ui.focus.running = false; ui.focus.remaining = ui.focus.duration;
    state.stats.focusMinutes = (Number(state.stats.focusMinutes) || 0) + minutes;
    state.stats.focusSessions = (Number(state.stats.focusSessions) || 0) + 1;
    state.stats.focusDays = state.stats.focusDays || [];
    if (state.stats.focusDays.indexOf(U.todayStr()) < 0) state.stats.focusDays.push(U.todayStr());
    saveState(); callNative('cancelFocusEnd');
    callNative('notifyNow', '专注结束', '这一轮专注完成了，休息一下。');
    callNative('playRingtone', 'focus');
    toast('专注完成，记录 ' + minutes + ' 分钟'); render();
  }

  // ================= boot =================
  function boot() {
    try {
      if (nativeAvailable) {
        const rawSettings = window.Android.getSettings();
        if (rawSettings) nativeSettings = JSON.parse(rawSettings) || {};
        images.wallpaper = window.Android.getImage('wallpaper') || '';
        images.icon = window.Android.getImage('icon') || '';
        images.calendar = window.Android.getImage('calendar') || '';
      }
    } catch (e) { /* ignore */ }
    if (!ui.calMonth) ui.calMonth = firstOfMonth(state.selectedDate);
    ensureRepeatInstancesOnBoot();
    ensureHabitRemindersOnBoot();
    applyImages();
    applyFontZoom();
    applyAppearance();
    if (window.matchMedia) {
      try {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = function () { applyAppearance(); };
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
      } catch (e) {}
    }
    loadReminderHealth(false);
    render();
    updateWidget();
    if (nativeAvailable && nativeSettings && nativeSettings.manualSeen === false) {
      setTimeout(function () { if (!ui.sheet) openManual(true); }, 450);
    }
    if (nativeSettings && nativeSettings.webViewMajor && Number(nativeSettings.webViewMajor) < 90) {
      setTimeout(function () { toast('系统 WebView 版本较旧，建议更新 Android System WebView'); }, 1500);
    }
    initTimelineDrag();
  }

  function ensureRepeatInstancesOnBoot() {
    const changed = S.ensureRepeatInstances(state);
    if (changed) {
      const json = JSON.stringify(state);
      lastSavedJson = json;
      if (nativeAvailable) { try { window.Android.saveData(json); } catch (e) {} }
      try { localStorage.setItem(TT.STORAGE_KEY, json); } catch (e) {}
    }
  }

  function ensureHabitRemindersOnBoot() {
    if (isDesktop) return;
    const changed = S.syncHabitReminders(state);
    if (changed) saveState();
  }

  window.addEventListener('error', function (event) {
    try { callNative('logJsError', String(event.message || 'error'), String((event.error && event.error.stack) || '') + ' @' + (event.filename || '') + ':' + (event.lineno || '')); } catch (e) {}
  });
  window.addEventListener('unhandledrejection', function (event) {
    try { callNative('logJsError', 'unhandledrejection', String(event.reason && (event.reason.stack || event.reason.message) || event.reason || '')); } catch (e) {}
  });

  TT.debug = { getState: function () { return state; }, getUi: function () { return ui; }, saveState: saveState, render: render };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
