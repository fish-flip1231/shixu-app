# Android 原生工程接入说明

这个目录目前只包含**修复后的前端资源**（`assets/`）。要让 `node` 测试通过或重新构建 APK，还需要把原生 Java 工程补进来。

## 从哪里补

原始工程的建议位置（来自 dsh-go 工作区）：

```text
/root/workspace/timetable-app/
  AndroidManifest.xml
  res/
  src/ 或 java/（Java 源码：MainActivity、ReminderScheduler 等）
/root/workspace/android-build/build.sh
```

把上述原生源码、`res/`、`AndroidManifest.xml` 和构建脚本复制到本目录，然后用本仓库的 `android/assets/` 覆盖原工程的 `assets/`。

> 不要提交签名密钥（`*.keystore` / `*.jks`）、`signing.properties`、`local.properties` 或个人备份。

## 本仓库已经包含的前端资源

```text
android/assets/
  index.html
  app.js
  style.css
  manual.html
  js/core.js
  js/store.js
```

手机端和桌面端共用 `app.js`、`js/core.js`、`js/store.js`、`style.css`、`manual.html`；`index.html` 不同（桌面版多一个 `desktop-bridge.js`）。

## 原生层职责（参考）

- `MainActivity` / `MainActivity$Bridge`：WebView、JS 桥 `window.Android`、本地存储、选图、备份导入导出、快捷方式、文件选择。
- `ReminderScheduler` / `ReminderReceiver`：读取状态 JSON 中的 `tasks`（`date`、`start`、`reminders`）并用 AlarmManager 调度；通知栏提供“完成 / 稍后 10 分钟”。习惯提醒复用这条链路，因此**不需要为习惯改原生调度**。
- `BootReceiver`：开机、时间/时区/日期变化、覆盖安装后重排。
- `NotificationHelper`：通知渠道与通知按钮。
- `WidgetProvider` / `IconWidgetProvider`：4×2 任务卡片、1×1 图标卡片。
- `LocalFileProvider`：自定义铃声的只读共享。
- `CalendarBridge`：系统日历只读。
- `Diagnostics`、`TimetableApp`、`FocusAlarm`。

## 改名与权限注意

本仓库是无 AI 版本，应用显示名是“时序”：

- `res/values/strings.xml` 的 `app_name` 应为 `时序`；
- `res/layout/widget.xml` 和 `widget_icon.xml` 中的默认署名文案应同步改为“时序”；
- `AndroidManifest.xml` 保持原版权限列表，**不含 `INTERNET` 权限**；`assets/` 已替换为无 AI 的时序前端资源。

## 构建提示

- 需要的工具：JDK 17+、Android SDK build-tools（`aapt2`、`d8`、`zipalign`、`apksigner`）以及对应平台的 `android.jar`。
- 原工程使用的是轻量手动构建脚本（`aapt2` + `javac` + `d8` + `apksigner`），不依赖 Gradle，APK 体积保持很小。
- 如果后续想接受社区贡献，建议补一份标准的 Gradle wrapper 构建（Gradle/AGP 只在构建期使用，不改变运行时依赖和体积），或者至少让构建脚本通过环境变量定位 SDK/build-tools。
- 本仓库 `dist/` 里的 APK 使用开发签名；覆盖安装已有版本前，需要和手机里现有 App 使用同一签名，否则先导出备份再卸载重装。

## 当前仓库缺少的部分

- Java 源码、`res/`、`AndroidManifest.xml`、正式构建脚本；
- 原生主题/壁纸/图标/铃声等资源（APK 内包含，但源码目录尚未补入）。
