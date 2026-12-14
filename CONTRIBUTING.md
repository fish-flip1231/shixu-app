# Contributing

欢迎通过 Issue 反馈问题或讨论设计。

## 项目定位

这是一个个人自用为主的离线时间管理工具，优先保持：

- 轻量（APK 体积小、无第三方运行时依赖）
- 离线、无账号、无广告
- 目标—任务—打卡一体化的数据模型
- 可维护：不引入重型框架

## 提交前

1. 不要提交个人数据、聊天记录、真实课表/备份、设备截图或本机路径。
2. 不要提交签名密钥、密码、`local.properties`、`edge-profile/`、`tools/`、`build/`。
3. 前端改动请同时检查 `android/assets/` 与 `desktop/app/` 两个目录（两者共用 JS）。
4. 运行测试：

```bash
node tests/fix-tests.js android/assets
node tests/fix-tests.js desktop/app
node tests/backup-compat.js android/assets
node tests/ui-smoke.js android/assets
```

5. 说明改动目的、影响范围，以及是否涉及数据格式/迁移。
