# 架构说明

## 形态

- **Android**：原生 Android 外壳 + 全屏 WebView 加载 `assets/index.html`。界面和交互在 `assets/` 的 HTML/CSS/JS 中；Java 原生层负责存储、闹钟提醒、通知、铃声、选图与裁切、桌面小组件、快捷方式、系统日历读取。
- **Windows 桌面版**：同一套前端资源 + `desktop-bridge.js`（把 Android 桥接口适配到 localStorage/文件选择器），用 Edge 的应用窗口运行；没有独立 exe。
- **数据格式**：整份状态是一个 JSON（`timetable.state.v1`；桌面版存储在 localStorage 的 `timetable.desktop.data.v1`；Android 原生层另外保存一份 JSON 用于提醒与小组件）。

## 前端模块

| 文件 | 内容 |
|---|---|
| `index.html` | 顶栏、6 个底部入口、弹层容器 |
| `js/core.js` | 工具函数、主题 token、重复规则计算 `TT.nextOccurrence`、日期/时间工具 |
| `js/store.js` | 数据归一化、存储、任务/习惯筛选、打卡事件推导、习惯频率统计、隐藏提醒任务同步 |
| `app.js` | 渲染、事件、弹层、专注计时、时间轴拖拽、原生回调、图片裁切 |
| `style.css` | 全部样式（含主题变量、响应式、桌面侧边栏） |
| `manual.html` | 内置使用说明 |
| `desktop-bridge.js` | 仅桌面版使用，模拟 `window.Android` 桥 |

## 数据模型（简化）

```text
goals:      { id, title, note, color, subGoals[] }
tasks:      { id, title, note, date, start, end, done, completedAt,
              goalId, subGoalId, priority, tags[], subtasks[], reminders[],
              repeat, deletedAt, ... }
habits:     { id, title, note, goalId, schedule, remindTime, records[], weekdays[] }
stats:      { focusMinutes, focusSessions, focusDays[] }
settings:   { theme, mode, accent, fontScale, ... }
```

`schedule` 有三种：

```js
{ type: 'weekdays', weekdays: [1,3,5] }  // 1=周一 … 7=周日
{ type: 'weekly',  count: 3 }            // 每周 3 次
{ type: 'monthly', count: 12 }           // 每月 12 次
```

### 统一打卡事件

`store.checkinEvents(state)` 实时推导：

- 未删除且 `done` 的任务 → 按 `completedAt` 换算成日期；
- 每个打卡项的 `records` 日期；
- 合并后用于连续天数、本周次数、热力图、最近打卡和目标“行动打卡”。

同一个任务只算一次；连续天数按日期去重；取消完成/删除任务/撤销打卡会立即回退。目标完成率仍然只看任务（已完成任务 ÷ 总任务），打卡项不影响进度。

### 今日行动

`store.todayActionsForGoal(state, goalId)` 返回某目标今天的行动：

- 今天日期的任务；
- 固定星期型习惯：今天在计划内或今天已打卡；
- 每周/每月次数型习惯：本周期未达标，或今天已打卡。

## 习惯提醒：隐藏任务桥接

Android 原生层的 `ReminderScheduler.scheduleAll(context, json)` 只读取任务数组，按 `date + start - offsetMin` 调度 AlarmManager，通知栏支持“完成 / 稍后 10 分钟”。

为了不改原生代码就支持习惯提醒，JS 在每次保存时调用 `store.syncHabitReminders(state)`：

1. 把上传到原生的“隐藏提醒任务”`done=true` 视为通知栏完成，将其日期写回对应打卡项的 `records`。
2. 为该习惯（有 `remindTime`）在**今天起 21 天**内生成隐藏任务：
   - id `hr_<habitId>_<date>`，标题 `打卡提醒 · 习惯名`，`reminders: [{offsetMin: 0}]`；
   - 标记 `habitReminder: true`、`habitId`；
   - 已打卡日期、当前周/月已达标的剩余日期不生成。
3. 删除不再需要的隐藏任务、清理过去的隐藏任务。

- `store.activeTasks()` 会排除 `habitReminder` 任务，所以时间轴、目标统计、待办计数、桌面小组件、搜索都看不到它们。
- 原生调度器仍然从完整 JSON 读取任务，所以会照常给隐藏任务排闹钟。
- 原生 `ReminderReceiver` 的 COMPLETE 动作会把隐藏任务标记 `done`；App 下一次启动或回到前台时，`syncHabitReminders` 会把它转换为习惯打卡并重新调度。
- 限制：21 天滚动；通过通知完成后的统计回写/达标后清理要等到下次打开 App；手机重启/强行停止后行为与原任务提醒一致（开机重排，强行停止会清掉闹钟）。详见 `docs/known-issues.md`。

## 目标—任务—打卡联动

- 目标进度：`已完成任务 / 总任务`。
- 目标行动打卡：由统一打卡事件按 `goalId` 过滤；连续天数、本周次数、累计次数、最近 8 周热力图。
- 打卡页“今日目标推进”：按目标汇总今日任务 + 今日适用打卡项。
- 打卡页“统计范围”：全部目标或指定目标，影响完成率、今日打卡、连续天数、热力图、最近打卡。

## 桌面版

- 通过 `desktop-bridge.js` 暴露 `window.Android` 的内存/本地存储实现，复用 `app.js`。
- 没有任务/习惯通知、桌面卡片、系统日历；没有云同步。
- 时间轴拖拽目前只绑定触摸事件，鼠标拖拽待实现。

## 原生层（未包含在本仓库）

Java 侧类（来自 v1.6 工程，供接入时参考）：

`MainActivity`、`MainActivity$Bridge`、`TimetableApp`、`WidgetProvider`、`IconWidgetProvider`、`ReminderScheduler`、`ReminderReceiver`、`BootReceiver`、`FocusAlarm`、`NotificationHelper`、`LocalFileProvider`、`CalendarBridge`、`Diagnostics`、`R`。

`android/README.md` 说明了如何把原生工程和本仓库的 `assets/` 合并。
