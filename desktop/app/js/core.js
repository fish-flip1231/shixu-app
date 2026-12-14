'use strict';
(function () {
  const TT = window.TT = window.TT || {};

  TT.HOUR = 56;
  TT.WEEK_HOUR = 44;
  TT.STORAGE_KEY = 'timetable.state.v1';
  TT.COLORS = ['#4863eb', '#7a58ee', '#16865c', '#d45a1a', '#b94f83', '#3f7f9e'];
  TT.TAG_COLORS = ['#4863eb', '#16865c', '#d45a1a', '#b94f83', '#3f7f9e', '#7a58ee', '#8a6d3b', '#4f6d7a'];
  TT.WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  TT.WEEK_SHORT = ['一', '二', '三', '四', '五', '六', '日'];
  TT.REMIND_OPTIONS = [
    { value: -1, label: '不提醒' },
    { value: 0, label: '准时提醒' },
    { value: 5, label: '提前 5 分钟' },
    { value: 10, label: '提前 10 分钟' },
    { value: 30, label: '提前 30 分钟' },
    { value: 60, label: '提前 1 小时' },
    { value: 1440, label: '提前 1 天' }
  ];
  TT.REMIND_PRESETS = [0, 5, 10, 30, 60, 1440];
  TT.PRIORITIES = [
    { value: 0, label: '无' },
    { value: 1, label: '低' },
    { value: 2, label: '中' },
    { value: 3, label: '高' }
  ];
  TT.THEMES = [
    { id: 'mist', name: '雾蓝', mode: 'light', accent: '#4863eb', accent2: '#7a58ee', desc: '清爽蓝紫' },
    { id: 'sakura', name: '樱花', mode: 'light', accent: '#d65b8f', accent2: '#b76aec', desc: '暖粉轻盈' },
    { id: 'night', name: '暗夜', mode: 'dark', accent: '#7d8cff', accent2: '#a78bfa', desc: '深色护眼' },
    { id: 'minimal', name: '极简', mode: 'light', accent: '#3b4656', accent2: '#657286', desc: '中性克制' }
  ];
  TT.THEME_TOKENS = {
    light: {
      mist: { bg: '#f4f6fc', surface: '#ffffff', surface2: '#eef1f8', ink: '#18202c', muted: '#6d798b', line: 'rgba(24,32,44,.10)', lineSoft: 'rgba(24,32,44,.055)', lineStrong: 'rgba(24,32,44,.22)', header: 'rgba(244,246,252,.86)', good: '#16865c', goodSoft: 'rgba(22,134,92,.10)', danger: '#e0454b', dangerSoft: 'rgba(224,69,75,.10)' },
      sakura: { bg: '#fdf4f7', surface: '#ffffff', surface2: '#f7e9ef', ink: '#2c1e25', muted: '#8a6b79', line: 'rgba(44,30,37,.10)', lineSoft: 'rgba(44,30,37,.055)', lineStrong: 'rgba(44,30,37,.22)', header: 'rgba(253,244,247,.88)', good: '#16865c', goodSoft: 'rgba(22,134,92,.10)', danger: '#d63d5f', dangerSoft: 'rgba(214,61,95,.10)' },
      minimal: { bg: '#f4f4f1', surface: '#ffffff', surface2: '#ecece8', ink: '#22262a', muted: '#74797e', line: 'rgba(34,38,42,.10)', lineSoft: 'rgba(34,38,42,.055)', lineStrong: 'rgba(34,38,42,.22)', header: 'rgba(244,244,241,.88)', good: '#1c7a58', goodSoft: 'rgba(28,122,88,.10)', danger: '#c74444', dangerSoft: 'rgba(199,68,68,.10)' },
      night: { bg: '#f3f4fb', surface: '#ffffff', surface2: '#eceef8', ink: '#1d2030', muted: '#727792', line: 'rgba(29,32,48,.10)', lineSoft: 'rgba(29,32,48,.055)', lineStrong: 'rgba(29,32,48,.22)', header: 'rgba(243,244,251,.88)', good: '#16865c', goodSoft: 'rgba(22,134,92,.10)', danger: '#d63d5f', dangerSoft: 'rgba(214,61,95,.10)' }
    },
    dark: {
      mist: { bg: '#0f1218', surface: '#181c25', surface2: '#202533', ink: '#eef1f8', muted: '#96a1b5', line: 'rgba(255,255,255,.10)', lineSoft: 'rgba(255,255,255,.055)', lineStrong: 'rgba(255,255,255,.24)', header: 'rgba(15,18,24,.86)', good: '#65d2a5', goodSoft: 'rgba(101,210,165,.12)', danger: '#ff7075', dangerSoft: 'rgba(255,112,117,.13)' },
      sakura: { bg: '#171116', surface: '#211820', surface2: '#2b2029', ink: '#f7edf2', muted: '#b69aa7', line: 'rgba(255,255,255,.10)', lineSoft: 'rgba(255,255,255,.055)', lineStrong: 'rgba(255,255,255,.24)', header: 'rgba(23,17,22,.88)', good: '#65d2a5', goodSoft: 'rgba(101,210,165,.12)', danger: '#ff7b92', dangerSoft: 'rgba(255,123,146,.13)' },
      minimal: { bg: '#131416', surface: '#1c1e21', surface2: '#25282c', ink: '#eef0f2', muted: '#9aa0a6', line: 'rgba(255,255,255,.10)', lineSoft: 'rgba(255,255,255,.055)', lineStrong: 'rgba(255,255,255,.24)', header: 'rgba(19,20,22,.88)', good: '#65d2a5', goodSoft: 'rgba(101,210,165,.12)', danger: '#ff7075', dangerSoft: 'rgba(255,112,117,.13)' },
      night: { bg: '#0f1218', surface: '#181c25', surface2: '#202533', ink: '#eef1f8', muted: '#96a1b5', line: 'rgba(255,255,255,.10)', lineSoft: 'rgba(255,255,255,.055)', lineStrong: 'rgba(255,255,255,.24)', header: 'rgba(15,18,24,.86)', good: '#65d2a5', goodSoft: 'rgba(101,210,165,.12)', danger: '#ff7075', dangerSoft: 'rgba(255,112,117,.13)' }
    }
  };

  TT.ICONS = {
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="4"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h2M14 14h2M8 18h2"/></svg>',
    target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
    focus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.12 2.12-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1 1.56V21h-3v-.08a1.7 1.7 0 0 0-1-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06-2.12-2.12.06-.06A1.7 1.7 0 0 0 6.6 15a1.7 1.7 0 0 0-1.56-1H5v-3h.04a1.7 1.7 0 0 0 1.56-1 1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.12-2.12.06.06A1.7 1.7 0 0 0 10.26 6a1.7 1.7 0 0 0 1-1.56V4h3v.44a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.12 2.12-.06.06A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 1.56 1H21v3h-.04a1.7 1.7 0 0 0-1.56 1z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 15l-5-4-9 7"/></svg>',
    bellRing: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0M2 4l2 2M22 4l-2 2"/></svg>',
    widget: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M4 21h16"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    flame: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c1 5 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 1 2 2 2 3 3 0-3-1-5-0-10z"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h6M8 11h6"/></svg>',
    palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.6 1.5-1.4 0-.4-.2-.7-.4-1-.2-.3-.4-.6-.4-1 0-.8.7-1.4 1.5-1.4H16a5 5 0 0 0 5-5c0-4.5-4-8.2-9-8.2z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14" cy="7.5" r="1"/><circle cx="16.5" cy="11" r="1"/></svg>',
    type: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 6V4h14v2M12 4v16M8 20h8"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4M21 13v3a2 2 0 0 1-2 2H3"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h13l-2 4 2 4H5"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13l-7 7-9-9V4h7z"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/></svg>',
    health: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2-5 4 10 2-5h6"/></svg>',
    message: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v12H8l-4 3z"/><path d="M8 9h8M8 13h5"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 15a8 8 0 1 1-11-11 7 7 0 0 0 11 11z"/></svg>',
    monitor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>'
  };

  const U = TT.utils = {};
  U.pad = function (n) { return String(n).padStart(2, '0'); };
  U.dateStr = function (d) { return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate()); };
  U.parseDate = function (s) { const p = String(s || '').split('-').map(Number); return new Date(p[0] || 1970, (p[1] || 1) - 1, p[2] || 1); };
  U.todayStr = function () { return U.dateStr(new Date()); };
  U.tomorrowStr = function () { const d = new Date(); d.setDate(d.getDate() + 1); return U.dateStr(d); };
  U.addDays = function (s, n) { const d = U.parseDate(s); d.setDate(d.getDate() + n); return U.dateStr(d); };
  U.weekdayName = function (s) { return TT.WEEKDAYS[U.parseDate(s).getDay()]; };
  U.startOfWeek = function (s) { const d = U.parseDate(s); const offset = (d.getDay() + 6) % 7; d.setDate(d.getDate() - offset); return U.dateStr(d); };
  U.monthDay = function (s) { const d = U.parseDate(s); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; };
  U.fullDate = function (s) { return U.monthDay(s) + ' ' + U.weekdayName(s); };
  U.timeToMin = function (t) { const p = String(t || '00:00').split(':').map(Number); return (p[0] || 0) * 60 + (p[1] || 0); };
  U.minToTime = function (m) { const v = Math.max(0, Math.min(23 * 60 + 59, Math.round(m))); return U.pad(Math.floor(v / 60)) + ':' + U.pad(v % 60); };
  U.nowMin = function () { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  U.uid = function (prefix) { return (prefix || 't') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); };
  U.esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };
  U.clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };
  U.hexToRgba = function (hex, alpha) {
    let h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) h = '4863eb';
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  };
  U.hexToRgb = function (hex) {
    let h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) h = '4863eb';
    return parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16);
  };
  U.formatDuration = function (seconds) {
    const s = Math.max(0, Math.round(seconds));
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (d > 0) return d + '天' + (h ? h + '小时' : '');
    if (h > 0) return h + '小时' + (m ? m + '分' : '');
    if (m > 0) return m + '分' + (sec && m < 10 ? sec + '秒' : '');
    return sec + '秒';
  };
  U.dateTime = function (date, time) {
    if (!date || !time) return null;
    const d = U.parseDate(date);
    const p = String(time).split(':').map(Number);
    d.setHours(p[0] || 0, p[1] || 0, 0, 0);
    return d;
  };
  U.mondayIndex = function (dateStrValue) { const d = U.parseDate(dateStrValue); return ((d.getDay() + 6) % 7) + 1; };
  U.daysInMonth = function (year, month) { return new Date(year, month, 0).getDate(); };
  U.isValidDate = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); };
  U.tagColor = function (name) {
    let h = 0; String(name || '').split('').forEach(c => { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    return TT.TAG_COLORS[h % TT.TAG_COLORS.length];
  };
  U.priorityMeta = function (v) { return TT.PRIORITIES.find(p => p.value === Number(v)) || TT.PRIORITIES[0]; };
  U.weekdayList = function (days) {
    const names = TT.WEEK_SHORT;
    const sorted = (days || []).slice().sort((a, b) => a - b);
    if (sorted.length === 7) return '每天';
    if (sorted.join(',') === '1,2,3,4,5') return '工作日';
    if (sorted.join(',') === '6,7') return '周末';
    return sorted.map(d => '周' + names[d - 1]).join('、');
  };
  TT.formatRepeat = function (r) {
    if (!r) return '';
    if (r.freq === 'daily') return '每天';
    if (r.freq === 'weekly') return '每' + U.weekdayList(r.weekdays);
    if (r.freq === 'monthly') return '每月' + r.day + '号';
    if (r.freq === 'yearly') return '每年' + r.month + '月' + r.day + '日';
    return '';
  };
  TT.nextOccurrence = function (task, baseDateStr) {
    const r = task && task.repeat;
    if (!r || !baseDateStr) return '';
    const base = U.parseDate(baseDateStr);
    let next = '';
    if (r.freq === 'daily') next = U.addDays(baseDateStr, 1);
    else if (r.freq === 'weekly') {
      const set = {};
      (r.weekdays || []).forEach(d => { set[d] = true; });
      if (!Object.keys(set).length) return '';
      for (let i = 1; i <= 14; i++) {
        const ds = U.addDays(baseDateStr, i);
        if (set[U.mondayIndex(ds)]) { next = ds; break; }
      }
      if (!next) return '';
    } else if (r.freq === 'monthly') {
      const targetY = base.getMonth() === 11 ? base.getFullYear() + 1 : base.getFullYear();
      const targetM = (base.getMonth() + 1) % 12; // 0-based next month
      const dim = U.daysInMonth(targetY, targetM + 1);
      const day = Math.min(Math.max(1, Number(r.day) || 1), dim);
      next = targetY + '-' + U.pad(targetM + 1) + '-' + U.pad(day);
    } else if (r.freq === 'yearly') {
      const nextY = base.getFullYear() + 1;
      const m = Math.max(1, Math.min(12, Number(r.month) || 1));
      const dim = U.daysInMonth(nextY, m);
      const day = Math.min(Math.max(1, Number(r.day) || 1), dim);
      next = nextY + '-' + U.pad(m) + '-' + U.pad(day);
    }
    // 重复截止日期：越过 until 就不再生成后续实例
    if (next && r.until && next > r.until) return '';
    return next;
  };
})();
