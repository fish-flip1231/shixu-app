'use strict';
// 用法: node tests/backup-compat.js <app目录> [备份JSON路径]
// 用一份旧的 v1.5 格式备份验证 normalizeState 兼容性
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const appDir = process.argv[2];
if (!appDir) { console.error('missing app dir'); process.exit(2); }
const fixture = process.argv[3] || path.join(__dirname, 'fixtures', 'old-backup.json');

const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(appDir, 'js', 'core.js'), 'utf8'), ctx, { filename: 'core.js' });
vm.runInContext(fs.readFileSync(path.join(appDir, 'js', 'store.js'), 'utf8'), ctx, { filename: 'store.js' });
const TT = ctx.window.TT, S = TT.store, U = TT.utils;

const raw = JSON.parse(fs.readFileSync(fixture, 'utf8'));
const st = S.normalizeState(raw);
assert.strictEqual(st.tasks.length, raw.tasks.length, '任务数量保留');
assert.strictEqual(st.goals.length, raw.goals.length, '目标数量保留');
assert.strictEqual(st.memos.length, raw.memos.length, '备忘数量保留');
assert.strictEqual(st.habits.length, 0, '旧备份没有习惯字段时为空');
assert.strictEqual(st.selectedDate, U.todayStr(), '打开时回到今天');
assert.ok(st.tasks[0].reminders && st.tasks[0].reminders.length === 1, '旧提醒字段迁移到 reminders');
assert.strictEqual(st.settings.theme, raw.settings.theme);
console.log('backup compat passed:', fixture);
