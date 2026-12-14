'use strict';
// 用法: node fix-tests.js <app目录>
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const appDir = process.argv[2];
if (!appDir) { console.error('missing app dir'); process.exit(2); }

const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(appDir, 'js', 'core.js'), 'utf8'), ctx, { filename: 'core.js' });
vm.runInContext(fs.readFileSync(path.join(appDir, 'js', 'store.js'), 'utf8'), ctx, { filename: 'store.js' });
const TT = ctx.window.TT;
const U = TT.utils;
const S = TT.store;
const today = U.todayStr();

// 1) repeat.until 生效
const daily = { repeat: { freq: 'daily', until: '2026-12-20' } };
assert.strictEqual(TT.nextOccurrence(daily, '2026-12-19'), '2026-12-20', 'until 当天仍应生成');
assert.strictEqual(TT.nextOccurrence(daily, '2026-12-20'), '', '越过后不能再生成');
const weekly = { repeat: { freq: 'weekly', weekdays: [1, 3, 5], until: '2026-12-18' } };
// 2026-12-18 周五 -> 下一次是 12-21 周一 > until
assert.strictEqual(TT.nextOccurrence(weekly, '2026-12-18'), '', 'weekly until');
const monthly = { repeat: { freq: 'monthly', day: 31, until: '2027-02-28' } };
assert.strictEqual(TT.nextOccurrence(monthly, '2027-01-31'), '2027-02-28', 'monthly clamp');
assert.strictEqual(TT.nextOccurrence(monthly, '2027-02-28'), '', 'monthly until');

// 2) 默认打开今天，且 normalize 强制回到今天
assert.strictEqual(S.defaultState().selectedDate, today, 'defaultState 应为今天');
const norm = S.normalizeState({ tasks: [], selectedDate: U.tomorrowStr() });
assert.strictEqual(norm.selectedDate, today, 'normalizeState 应回到今天');

// 3) ensureRepeatInstances：删除最靠后的实例后不能被重新生成
{
  const start = U.addDays(today, -1);
  const state = S.normalizeState({
    tasks: [{ title: 'A', date: start, start: '09:00', end: '10:00', repeat: { freq: 'daily', seriesId: 's1', weekdays: [], day: 1, month: 1, until: '' } }]
  });
  S.ensureRepeatInstances(state);
  const active = () => state.tasks.filter(t => !t.deletedAt);
  const latest = active().slice().sort((a, b) => a.date.localeCompare(b.date)).pop();
  const lastDate = latest.date;
  latest.deletedAt = Date.now();
  S.ensureRepeatInstances(state);
  const same = active().filter(t => t.date === lastDate);
  assert.strictEqual(same.length, 0, '已删除的末条实例不能被复活');
  // 系列仍应当继续向未来生成（只是跳过被删的那一天）
  const maxDate = active().slice().sort((a, b) => a.date.localeCompare(b.date)).pop().date;
  assert.ok(maxDate <= U.addDays(today, 22), '不应无限生成');
}

// 4) 生成时不越过 until
{
  const start = U.addDays(today, -1);
  const until = U.addDays(today, 3);
  const state = S.normalizeState({
    tasks: [{ title: 'B', date: start, start: '09:00', end: '10:00', repeat: { freq: 'daily', seriesId: 's2', weekdays: [], day: 1, month: 1, until: until } }]
  });
  S.ensureRepeatInstances(state);
  const dates = state.tasks.filter(t => !t.deletedAt).map(t => t.date).sort();
  assert.strictEqual(dates[dates.length - 1], until, '生成应停在 until');
}

// 5) 习惯模型 normalize
{
  const h = S.normalizeHabit({ title: ' 背英语 ', weekdays: [5, 1, 1, 9, 0], records: ['2026-12-14', 'bad', '2026-12-14'] });
  assert.ok(h && h.id && h.title === '背英语');
  assert.strictEqual(JSON.stringify(h.weekdays), JSON.stringify([1, 5]));
  assert.strictEqual(JSON.stringify(h.records), JSON.stringify(['2026-12-14']));
  assert.strictEqual(S.normalizeHabit({ title: '' }), null);
  const h2 = S.normalizeHabit({ title: '每天喝水' });
  assert.strictEqual(JSON.stringify(h2.weekdays), JSON.stringify([1, 2, 3, 4, 5, 6, 7]));
  const st = S.normalizeState({ habits: [{ title: 'H', goalId: 'nope', records: ['2026-12-14'] }] });
  assert.strictEqual(st.habits.length, 1);
  assert.strictEqual(st.habits[0].goalId, '', '不存在的目标应解绑');
}

// 6) 目标 <-> 任务/打卡项 联动的实时推导
{
  const y = U.addDays(today, -1);
  const st = S.normalizeState({
    goals: [{ id: 'g1', title: 'G1' }, { id: 'g2', title: 'G2' }],
    tasks: [
      { id: 't1', title: 'T1', date: today, start: '09:00', end: '10:00', goalId: 'g1', done: true, completedAt: U.parseDate(today).getTime() + 10 * 3600 * 1000 },
      { id: 't2', title: 'T2', date: today, start: '10:00', end: '11:00', goalId: 'g1', done: false },
      { id: 't3', title: 'T3', date: today, start: '11:00', end: '12:00', goalId: 'g2', done: false },
      { id: 't4', title: 'T4', date: y, start: '09:00', end: '10:00', goalId: '', done: true, completedAt: U.parseDate(y).getTime() + 10 * 3600 * 1000 }
    ],
    habits: [
      { id: 'h1', title: 'H1', goalId: 'g1', weekdays: [1, 2, 3, 4, 5, 6, 7], records: [y, today] },
      { id: 'h2', title: 'H2', goalId: '', weekdays: [1, 2, 3, 4, 5, 6, 7], records: [] }
    ]
  });
  const all = S.checkinEvents(st);
  assert.strictEqual(all.length, 4, '任务完成 2 + 打卡项记录 2');
  const g1 = S.eventsForGoal(st, 'g1');
  assert.strictEqual(g1.length, 3, 'G1 的任务 1 + 打卡项 2');
  assert.strictEqual(S.eventsStreak(all), 2, '今天+昨天连续');
  assert.strictEqual(S.eventsStreak(g1), 2, 'G1 连续 2 天');
  assert.strictEqual(S.eventsForDate(all, today).length, 2, '今天 1 个任务 + 1 个打卡项');
  const weekStart = U.startOfWeek(today);
  assert.strictEqual(S.eventsWeekCount(all), all.filter(e => e.date >= weekStart && e.date <= today).length);
  const actsG1 = S.todayActionsForGoal(st, 'g1');
  assert.strictEqual(actsG1.length, 3, 'G1 今日 2 个任务 + 1 个打卡项');
  assert.strictEqual(actsG1.filter(a => a.done).length, 2);
  const actsG2 = S.todayActionsForGoal(st, 'g2');
  assert.strictEqual(actsG2.length, 1);
  assert.strictEqual(actsG2[0].done, false);
  // 取消完成 / 删除任务，打卡事件实时回退
  st.tasks[0].done = false; st.tasks[0].completedAt = 0;
  assert.strictEqual(S.checkinEvents(st).length, 3, '取消完成后事件减少');
  st.tasks[0].done = true; st.tasks[0].completedAt = U.parseDate(today).getTime() + 10 * 3600 * 1000;
  st.tasks[0].deletedAt = Date.now();
  assert.strictEqual(S.checkinEvents(st).length, 3, '删除任务后事件减少');
  // 无目标的任务不进入目标统计
  const t4ev = S.checkinEvents(st).filter(e => e.id === 't4');
  assert.strictEqual(t4ev.length, 1, '总打卡仍包含无目标任务');
  assert.strictEqual(S.eventsForGoal(st, 'g1').some(e => e.id === 't4'), false);
}

// 7) 打卡频率、提醒时间、隐藏提醒任务
{
  const old = S.normalizeHabit({ title: '旧习惯', weekdays: [1, 3], records: [] });
  assert.strictEqual(old.schedule.type, 'weekdays');
  assert.strictEqual(JSON.stringify(old.schedule.weekdays), JSON.stringify([1, 3]));
  assert.strictEqual(old.remindTime, '');
  const wk = S.normalizeHabit({ title: '每周背单词', schedule: { type: 'weekly', count: 3 }, remindTime: '08:30', records: [] });
  assert.strictEqual(wk.schedule.type, 'weekly');
  assert.strictEqual(wk.schedule.count, 3);
  assert.strictEqual(wk.remindTime, '08:30');
  assert.strictEqual(JSON.stringify(wk.weekdays), '[]');
  const mo = S.normalizeHabit({ title: '每月跑步', schedule: { type: 'monthly', count: 99 } });
  assert.strictEqual(mo.schedule.count, 31);

  const ws = U.startOfWeek(today);
  const hw = { schedule: { type: 'weekly', count: 2 }, records: [today, U.addDays(ws, -7), U.addDays(ws, -6), U.addDays(ws, -14), U.addDays(ws, -13)].filter(Boolean) };
  // 当前周只有 1 次，不达标；前两周各 2 次，连续达标 2 周
  const hws = S.habitStats(hw);
  assert.strictEqual(hws.done, 1);
  assert.strictEqual(hws.target, 2);
  // 若今天就是周一，today 与 ws 相同，上方记录仍为 1 次；一般情况 also <=2, 但保证测试稳定按实际数计算
  assert.strictEqual(hws.done, hw.records.filter(d => d >= ws && d <= U.addDays(ws, 6)).length);
  assert.ok(hws.streak >= 2, '前两周达标应计入连续周: ' + hws.streak);

  const pd = U.parseDate(today);
  const prevMonthStart = U.dateStr(new Date(pd.getFullYear(), pd.getMonth() - 1, 1));
  const hm = { schedule: { type: 'monthly', count: 2 }, records: [today, prevMonthStart, U.addDays(prevMonthStart, 1)] };
  const hms = S.habitStats(hm);
  assert.strictEqual(hms.target, 2);
  assert.ok(hms.streak >= 1, '上月达标应计入连续月: ' + hms.streak);
  const hd = S.habitStats({ schedule: { type: 'weekdays', weekdays: [1, 2, 3, 4, 5, 6, 7] }, records: [today] });
  assert.strictEqual(hd.done, 1);
  assert.strictEqual(hd.streak, 1);
  assert.strictEqual(hd.streakUnit, '天连续');

  // 隐藏提醒任务：每周固定几天 + 21 天范围
  const st = S.normalizeState({
    tasks: [],
    habits: [{ id: 'h1', title: '早上背英语', schedule: { type: 'weekdays', weekdays: [1, 2, 3, 4, 5, 6, 7] }, remindTime: '08:30', records: [] }]
  });
  assert.strictEqual(S.syncHabitReminders(st), true);
  const hidden1 = st.tasks.filter(t => t.habitReminder);
  assert.strictEqual(hidden1.length, 21);
  assert.ok(hidden1.every(t => t.start === '08:30' && t.reminders[0].offsetMin === 0 && t.habitId === 'h1'));
  assert.strictEqual(S.activeTasks(st).length, 0, '隐藏提醒任务不出现在普通任务里');
  assert.strictEqual(S.todayActionsForGoal(st, 'none').length, 0);
  assert.strictEqual(S.syncHabitReminders(st), false, '第二次同步应幂等');
  // 归一化往返保留隐藏任务及标记
  const st2 = S.normalizeState(JSON.parse(JSON.stringify(st)));
  assert.strictEqual(st2.tasks.filter(t => t.habitReminder).length, 21);
  assert.strictEqual(S.activeTasks(st2).length, 0);
  // 模拟原生通知“完成”：隐藏任务 done → 记入习惯记录并移除该提醒
  const target = st2.tasks.filter(t => t.habitReminder)[1];
  target.done = true; target.completedAt = Date.now();
  assert.strictEqual(S.syncHabitReminders(st2), true);
  assert.ok(st2.habits[0].records.indexOf(target.date) >= 0, '通知完成应回写习惯记录');
  assert.strictEqual(st2.tasks.filter(t => t.habitReminder).length, 20);

  // 每周 N 次达到目标：本周剩余日子不再生成提醒
  const weekEnd = U.addDays(ws, 6);
  const st3 = S.normalizeState({
    tasks: [],
    habits: [{ id: 'h2', title: '每周跑步', schedule: { type: 'weekly', count: 3 }, remindTime: '09:00', records: [U.addDays(ws, 0), U.addDays(ws, 1), U.addDays(ws, 2), today] }]
  });
  S.syncHabitReminders(st3);
  const hidden3 = st3.tasks.filter(t => t.habitReminder);
  const expectedFuture = [];
  for (let i = 0; i <= 20; i++) { const d = U.addDays(today, i); if (d > weekEnd) expectedFuture.push(d); }
  assert.strictEqual(hidden3.length, expectedFuture.length, '本周已达标，只保留后续周期的提醒');
  assert.ok(hidden3.every(t => t.date > weekEnd));

  // 达标后今日行动隐藏，撤销后恢复
  const otherDate = U.addDays(ws, 0) === today ? U.addDays(ws, 6) : U.addDays(ws, 0);
  const st4 = S.normalizeState({ goals: [{ id: 'g4', title: 'G4' }], tasks: [], habits: [{ id: 'h4', title: '每周三次', goalId: 'g4', schedule: { type: 'weekly', count: 1 }, records: [otherDate] }] });
  assert.strictEqual(S.todayActionsForGoal(st4, 'g4').length, 0, '本周期已达标且今天未打，不占今日行动');
  st4.habits[0].records = [];
  assert.strictEqual(S.todayActionsForGoal(st4, 'g4').length, 1, '未达标时出现在今日行动');
}

console.log('all fix tests passed for', appDir);
