'use strict';
(function () {
  window.TT_DESKTOP = true;
  var DATA_KEY = 'timetable.desktop.data.v1';
  var SETTINGS_KEY = 'timetable.desktop.settings.v1';
  var LOG_KEY = 'timetable.desktop.jslog.v1';

  function readSettings() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeSettings(obj) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(obj || {})); } catch (e) {}
  }
  function downloadText(filename, text) {
    try {
      var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = filename || '时序备份.json';
      document.body.appendChild(a); a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 800);
    } catch (e) { console.error('export failed', e); }
  }
  function saveBackup(data, filename) {
    if (window.showSaveFilePicker) {
      try {
        window.showSaveFilePicker({
          suggestedName: filename || '时序备份.json',
          types: [{ description: 'JSON 备份', accept: { 'application/json': ['.json'] } }]
        }).then(function (handle) {
          return handle.createWritable().then(function (w) {
            return w.write(data).then(function () { return w.close(); });
          });
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          downloadText(filename, data);
        });
        return;
      } catch (e) { /* fallback */ }
    }
    downloadText(filename, data);
  }
  function fallbackOpenFile() {
    try {
      var input = document.createElement('input');
      input.type = 'file'; input.accept = '.json,application/json';
      input.style.display = 'none';
      input.onchange = function () {
        var file = input.files && input.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          if (window.onNativeImport) window.onNativeImport(String(reader.result || ''));
        };
        reader.readAsText(file, 'utf-8');
        setTimeout(function () { if (input.parentNode) input.parentNode.removeChild(input); }, 1000);
      };
      document.body.appendChild(input);
      input.click();
    } catch (e) { console.error('import failed', e); }
  }
  function openBackup() {
    if (window.showOpenFilePicker) {
      try {
        window.showOpenFilePicker({
          multiple: false,
          types: [{ description: 'JSON 备份', accept: { 'application/json': ['.json'] } }]
        }).then(function (handles) {
          return handles[0].getFile().then(function (file) { return file.text(); });
        }).then(function (text) {
          if (window.onNativeImport) window.onNativeImport(text);
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          fallbackOpenFile();
        });
        return;
      } catch (e) { /* fallback */ }
    }
    fallbackOpenFile();
  }
  function copyFallback(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {}
  }
  function nowText() { try { return new Date().toLocaleString(); } catch (e) { return String(Date.now()); } }

  window.Android = {
    loadData: function () { try { return localStorage.getItem(DATA_KEY) || ''; } catch (e) { return ''; } },
    saveData: function (json) { try { localStorage.setItem(DATA_KEY, json); } catch (e) {} },
    getSettings: function () {
      var s = readSettings();
      var m = navigator.userAgent.match(/Edg\/[\d.]+|Chrome\/[\d.]+/);
      var ver = m ? m[0] : 'Chromium';
      var major = 0;
      try { major = parseInt(ver.split('/')[1], 10) || 0; } catch (e) {}
      return JSON.stringify({
        notifications: true, exactAlarm: true, reminderRing: '', focusRing: '',
        manualSeen: true, desktop: true, sdk: 0,
        fontZoom: Number(s.fontZoom) || 100,
        webViewVersion: ver + '（电脑版）', webViewMajor: major || 120
      });
    },
    getImage: function () { return ''; },
    pickImage: function () {}, pickRingtone: function () {}, pinShortcut: function () {},
    requestPinWidget: function () {}, requestPinIconWidget: function () {},
    exportBackup: function (data, name) { saveBackup(data, name); },
    importBackup: function () { openBackup(); },
    requestNotifications: function () {}, requestExactAlarm: function () {},
    setManualSeen: function () { var s = readSettings(); s.manualSeen = true; writeSettings(s); },
    updateWidget: function () {}, notifyNow: function (title, body) {
      try {
        if (window.Notification) {
          if (Notification.permission === 'granted') new Notification(title, { body: body });
          else if (Notification.permission === 'default') Notification.requestPermission().then(function (p) { if (p === 'granted') new Notification(title, { body: body }); });
        }
      } catch (e) {}
    },
    playRingtone: function () {}, scheduleFocusEnd: function () {}, cancelFocusEnd: function () {},
    setSystemBars: function () {}, toast: function () {}, openAppSettings: function () {},
    setTextZoom: function (percent) {
      var z = Math.max(80, Math.min(150, Number(percent) || 100));
      try { document.documentElement.style.zoom = String(z / 100); } catch (e) {}
      var s = readSettings(); s.fontZoom = z; writeSettings(s);
    },
    getReminderHealth: function () {
      return JSON.stringify({ notifications: true, channelImportance: 4, exactAlarm: true, batteryIgnored: true, lastReminderAt: 0, manufacturer: 'Windows PC', webViewVersion: navigator.userAgent, sdk: 0 });
    },
    openChannelSettings: function () {}, requestIgnoreBattery: function () {}, scheduleTestReminder: function () {},
    getDiagnostics: function () {
      var data = '';
      try { data = localStorage.getItem(DATA_KEY) || ''; } catch (e) {}
      return '时序 电脑版 v1.6\n时间: ' + nowText() + '\n浏览器内核: ' + navigator.userAgent + '\n数据大小: ' + data.length + ' 字符\n数据位置: 本机浏览器存储（请用「导出备份」保存 JSON 文件）\n';
    },
    logJsError: function (message, stack) {
      try {
        var arr = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
        arr.push({ t: Date.now(), msg: String(message || ''), stack: String(stack || '').slice(0, 800) });
        localStorage.setItem(LOG_KEY, JSON.stringify(arr.slice(-10)));
      } catch (e) {}
    },
    copyText: function (text) {
      text = text == null ? '' : String(text);
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text); return; } } catch (e) {}
      copyFallback(text);
    },
    shareText: function (text) { window.Android.copyText(text); },
    requestCalendarPermission: function () {
      setTimeout(function () { if (window.onNativePermission) window.onNativePermission('calendar', false); }, 0);
    },
    loadCalendarEvents: function () {
      setTimeout(function () {
        if (window.onNativeCalendarEvents) window.onNativeCalendarEvents(JSON.stringify({ ok: false, permission: false, events: [] }));
      }, 0);
    },
    openCalendarEvent: function () {}
  };
})();
