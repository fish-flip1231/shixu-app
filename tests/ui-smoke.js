'use strict';
// 用法: node ui-smoke.js <app目录>
// 用本机 Edge 无头模式 + CDP 做一次真实 DOM 冒烟测试
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { pathToFileURL } = require('url');

const appDir = process.argv[2];
if (!appDir) { console.error('missing app dir'); process.exit(2); }
const candidates = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);
const edge = candidates.find(p => fs.existsSync(p));
if (!edge) { console.error('No Edge/Chrome found. Set EDGE_PATH to the browser executable.'); process.exit(2); }
const url = pathToFileURL(path.join(appDir, 'index.html')).href;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-edge-'));
const port = 9400 + Math.floor(Math.random() * 300);
const proc = spawn(edge, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + profile, '--window-size=1200,900', url
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJson(p) {
  const r = await fetch('http://127.0.0.1:' + port + p);
  return r.json();
}

(async () => {
  let target = null;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await getJson('/json/list');
      target = list.find(t => t.type === 'page' && t.url && t.url.indexOf('index.html') >= 0);
      if (target) break;
    } catch (e) {}
    await sleep(250);
  }
  if (!target) throw new Error('no page target');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
    }
  };
  function send(method, params) {
    return new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  async function evalJs(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      throw new Error('page exception: ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    }
    return r.result.value;
  }
  async function waitFor(expr, timeout) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeout || 8000)) {
      try { if (await evalJs(expr)) return true; } catch (e) {}
      await sleep(100);
    }
    throw new Error('timeout waiting: ' + expr);
  }

  await waitFor("!!(window.TT && window.TT.debug && document.querySelector('#view'))");
  const today = await evalJs("TT.utils.todayStr()");
  assert.strictEqual(await evalJs("TT.debug.getState().selectedDate"), today, 'fresh state should open today');
  assert.strictEqual(await evalJs("document.querySelector('.quick-chip.active') ? document.querySelector('.quick-chip.active').getAttribute('data-date') : ''"), today, '今天 chip active');

  // 进入打卡页
  await evalJs("document.querySelector('.nav-item[data-tab=\"checkin\"]').click(); true");
  await sleep(200);
  assert.ok(await evalJs("document.body.innerText.indexOf('习惯打卡') >= 0"), '习惯打卡 section visible');
  assert.ok(await evalJs("document.querySelectorAll('[data-action=\"new-habit\"]').length >= 1"), 'new-habit button visible');

  // 新建打卡项
  await evalJs("document.querySelector('[data-action=\"new-habit\"]').click(); true");
  await sleep(150);
  assert.ok(await evalJs("!!document.getElementById('habitForm')"), 'habit sheet opens');
  await evalJs("(() => { document.getElementById('habitTitle').value = '早上背英语'; document.getElementById('habitForm').dispatchEvent(new Event('submit', {bubbles: true, cancelable: true})); return true; })()");
  await sleep(250);
  assert.strictEqual(await evalJs("TT.debug.getState().habits.length"), 1, 'habit saved');
  assert.strictEqual(await evalJs("TT.debug.getState().habits[0].title"), '早上背英语');
  assert.strictEqual(await evalJs("document.getElementById('habitForm') === null"), true, 'sheet closed');
  assert.ok(await evalJs("document.querySelectorAll('.habit-card').length === 1"), 'habit card rendered');

  // 今日打卡
  await evalJs("document.querySelector('.habit-check[data-action=\"toggle-habit\"]').click(); true");
  await sleep(200);
  assert.ok(await evalJs("TT.debug.getState().habits[0].records.indexOf(TT.utils.todayStr()) >= 0"), 'habit checked today');
  assert.ok(await evalJs("document.querySelector('.habit-check').classList.contains('done')"), 'check mark shown');
  assert.strictEqual(await evalJs("document.querySelector('.habit-streak b').textContent.trim()"), '1', 'streak = 1');
  // 取消再打
  await evalJs("document.querySelector('.habit-check[data-action=\"toggle-habit\"]').click(); true");
  await sleep(150);
  assert.strictEqual(await evalJs("TT.debug.getState().habits[0].records.length"), 0, 'uncheck works');
  await evalJs("document.querySelector('.habit-check[data-action=\"toggle-habit\"]').click(); true");
  await sleep(150);

  // 关联目标并验证目标详情
  await evalJs(`(() => {
    const s = TT.debug.getState();
    s.goals.push({ id: 'g_test', title: '期末考试', note: '', color: '#4863eb', createdAt: Date.now(), subGoals: [] });
    s.habits[0].goalId = 'g_test';
    TT.debug.saveState();
    TT.debug.render();
    document.querySelector('.nav-item[data-tab="goals"]').click();
    return true;
  })()`);
  await sleep(200);
  await evalJs("document.querySelector('[data-action=\"open-goal\"][data-id=\"g_test\"]').click(); true");
  await sleep(200);
  assert.ok(await evalJs("document.body.innerText.indexOf('行动打卡') >= 0"), 'goal detail shows 行动打卡');
  assert.ok(await evalJs("document.body.innerText.indexOf('早上背英语') >= 0"), 'goal detail shows habit');
  assert.ok(await evalJs("document.querySelector('[data-action=\"new-habit\"][data-goal=\"g_test\"]') !== null"), 'goal habit add button');
  await evalJs("document.querySelector('[data-action=\"new-habit\"][data-goal=\"g_test\"]').click(); true");
  await sleep(150);
  assert.strictEqual(await evalJs("document.getElementById('habitGoal') ? document.getElementById('habitGoal').value : ''"), 'g_test', 'habit form preselects goal');
  await evalJs("document.querySelector('.sheet-close').click(); true");

  // 编辑打卡项：改星期、保存
  await evalJs("(() => { document.querySelector('.nav-item[data-tab=\"checkin\"]').click(); return true; })()");
  await sleep(150);
  await evalJs("document.querySelector('.habit-info[data-action=\"open-habit\"]').click(); true");
  await sleep(150);
  await evalJs("document.querySelector('#habitDays .weekday-chip.preset[data-days=\"1,2,3,4,5\"]').click(); true");
  await evalJs("document.querySelector('#habitForm').dispatchEvent(new Event('submit', {bubbles:true, cancelable:true})); true");
  await sleep(200);
  assert.strictEqual(await evalJs("JSON.stringify(TT.debug.getState().habits[0].weekdays)"), JSON.stringify([1, 2, 3, 4, 5]), 'habit weekdays updated');
  assert.strictEqual(await evalJs("TT.debug.getState().habits[0].goalId"), 'g_test', 'goal link kept after edit');

  // ---------- 目标 <-> 任务/打卡项 <-> 打卡 联动 ----------
  await evalJs(`(() => {
    const s = TT.debug.getState();
    const today = TT.utils.todayStr();
    s.tasks.push({ id: 't_today', title: '学高数', note: '', date: today, start: '20:30', end: '22:30', done: false, goalId: 'g_test', subGoalId: '', priority: 0, tags: [], subtasks: [], reminders: [], remind: -1, repeat: null, deletedAt: 0, rescheduledFrom: '', createdAt: Date.now(), completedAt: 0, updatedAt: Date.now() });
    TT.debug.saveState();
    TT.debug.render();
    return true;
  })()`);
  await sleep(150);
  assert.ok(await evalJs("document.body.innerText.indexOf('今日目标推进') >= 0"), 'checkin shows 今日目标推进');
  assert.ok(await evalJs("document.body.innerText.indexOf('期末考试') >= 0"), 'today goal progress row');
  await evalJs("document.querySelector('[data-action=\"checkin-goal\"][data-id=\"g_test\"]').click(); true");
  await sleep(150);
  assert.ok(await evalJs("document.body.innerText.indexOf('目标完成率') >= 0"), 'goal filter applied');
  await evalJs("document.querySelector('[data-action=\"checkin-open-goal\"][data-id=\"g_test\"]').click(); true");
  await sleep(200);
  assert.ok(await evalJs("document.body.innerText.indexOf('今日行动') >= 0"), 'goal detail has 今日行动');
  assert.ok(await evalJs("document.querySelectorAll('.goal-today-list .task-row').length === 2"), 'today actions: 1 task + 1 habit');
  assert.ok(await evalJs("!!document.querySelector('.mini-heat')"), 'goal mini heatmap rendered');
  await evalJs("document.querySelector('.goal-today-list [data-action=\"toggle-task\"]').click(); true");
  await sleep(200);
  assert.strictEqual(await evalJs("TT.debug.getState().tasks.find(t => t.id === 't_today').done"), true, 'task completed from goal detail');
  const goalStats = await evalJs("document.querySelector('.goal-checkin-stats').innerText");
  assert.ok(goalStats.indexOf('连续行动 1 天') >= 0, 'goal streak 1: ' + goalStats);
  assert.ok(goalStats.indexOf('累计 2 次') >= 0, 'goal total 2: ' + goalStats);
  await evalJs("document.querySelector('.nav-item[data-tab=\"checkin\"]').click(); true");
  await sleep(200);
  assert.ok(await evalJs("document.body.innerText.indexOf('今日打卡') >= 0"), 'checkin shows 今日打卡');
  assert.ok(await evalJs("Array.from(document.querySelectorAll('.stat-card')).some(c => c.innerText.indexOf('今日打卡') >= 0 && /\\b2\\b/.test(c.innerText))"), '2 checkins today');
  assert.ok(await evalJs("document.querySelector('.recent-list').innerText.indexOf('学高数') >= 0"), 'recent includes task');
  assert.ok(await evalJs("document.querySelector('.recent-list').innerText.indexOf('早上背英语') >= 0"), 'recent includes habit');
  await evalJs("document.querySelector('.recent-list [data-action=\"toggle-task\"]').click(); true");
  await sleep(150);
  assert.strictEqual(await evalJs("TT.debug.getState().tasks.find(t => t.id === 't_today').done"), false, 'uncheck works from checkin');
  assert.ok(await evalJs("document.querySelector('.recent-list').innerText.indexOf('学高数') < 0"), 'recent removes unchecked task');
  await evalJs("document.querySelector('[data-action=\"checkin-goal\"][data-id=\"\"]').click(); true");
  await sleep(150);
  assert.ok(await evalJs("document.body.innerText.indexOf('总完成率') >= 0"), 'back to all goals');

  // 打卡频率（每周 N 次）与提醒时间
  await evalJs("document.querySelector('.habit-info[data-action=\"open-habit\"]').click(); true");
  await sleep(150);
  assert.ok(await evalJs("!!document.getElementById('habitScheduleType')"), 'habit schedule select exists');
  await evalJs("(() => { const t = document.getElementById('habitScheduleType'); t.value = 'weekly'; t.dispatchEvent(new Event('change', {bubbles: true})); const c = document.getElementById('habitCount'); c.value = '3'; const r = document.getElementById('habitRemindTime'); r.value = '08:30'; document.getElementById('habitForm').dispatchEvent(new Event('submit', {bubbles: true, cancelable: true})); return true; })()");
  await sleep(250);
  assert.strictEqual(await evalJs("TT.debug.getState().habits[0].schedule.type"), 'weekly', 'schedule type saved');
  assert.strictEqual(await evalJs("TT.debug.getState().habits[0].schedule.count"), 3, 'weekly count saved');
  assert.strictEqual(await evalJs("TT.debug.getState().habits[0].remindTime"), '08:30', 'remind time saved');
  assert.ok(await evalJs("document.querySelector('.habit-meta').innerText.indexOf('每周 3 次') >= 0"), 'habit card shows weekly target');
  const smokeIsDesktop = await evalJs("!!window.TT_DESKTOP");
  if (!smokeIsDesktop) {
    assert.ok(await evalJs("TT.debug.getState().tasks.some(t => t.habitReminder)"), 'phone mode generates hidden reminder tasks');
    assert.ok(await evalJs("TT.store.activeTasks(TT.debug.getState()).every(t => !t.habitReminder)"), 'hidden tasks excluded from active tasks');
  }

  // 粘性顶栏：滚动后 topbar 仍贴在顶部
  const sticky = await evalJs("(() => { window.scrollTo(0, 400); return { sh: document.documentElement.scrollHeight, ih: window.innerHeight }; })()");
  await sleep(300);
  const bar = await evalJs("(() => { const r = document.querySelector('.topbar').getBoundingClientRect(); return { top: r.top, scrollY: window.scrollY }; })()");
  console.log('page', sticky, 'topbar', bar);
  if (sticky.sh > sticky.ih + 50) {
    assert.ok(bar.scrollY > 0, 'page scrolled');
    assert.ok(Math.abs(bar.top) < 1, 'sticky topbar stays at top (top=' + bar.top + ')');
  } else {
    console.log('page not scrollable in this viewport; skip sticky assertion');
  }

  console.log('UI smoke passed for', appDir);
  ws.close();
  proc.kill();
  spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F']);
})().catch(err => {
  console.error('UI smoke FAILED:', err && err.stack || err);
  try { proc.kill(); spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F']); } catch (e) {}
  process.exit(1);
});
