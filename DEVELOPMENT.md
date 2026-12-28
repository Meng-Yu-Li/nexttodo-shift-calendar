# 排班日历 · 开发维护说明

这个文件给维护者看，不打进插件包。用户安装与设置见 [README.md](README.md)。

## 基本情况

- 类型：功能插件
- 当前版本：1.4.0
- 接口版本：api 1.7
- 开发 SDK：`@nexttodo/plugin` 1.8.0
- GitHub 仓库：https://github.com/Meng-Yu-Li/nexttodo-shift-calendar
- 最新发布包：`..\_发布包\排班日历-1.4.0.zip`
- 插件简介：自定义班次、颜色与周期轮班的排班月历，支持一键排一年、统计和次日班次提醒。

## 目录说明

- `plugin.json`：插件清单与扩展点。
- `index.html`、`panel.html`、`background.html`：主页面、面板和后台页面。
- `cards.css`：样式文件。
- `README.md` / `README.en.md`：中英文用户说明。

## 1.4.0 更新

- 小组件卡片改为与「接下来」顶部一致的未来七天周条，支持天气、温度和班次胶囊。
- 后台响应 `card.refresh`，并合并并发的宿主同步请求。

## 构建与发布

```sh
npm install
npm run build
npm run check -- --strict
```

更新 `plugin.json` 的 `version` 后提交，打 `vX.Y.Z` 标签推送，由 GitHub Actions 构建 Release。

版本号遵循语义化版本。小修复或样式调整增加补丁版本号，新功能增加中版本号，兼容性破坏或接口迁移才增加大版本号。

## 注意事项

- 设置页修改班次和颜色时不要每次操作立即写存储，使用草稿 + 手动批量保存，避免触发宿主每设备每分钟 60 次写入限制。
- 「接下来」顶部有七天天气周条，天气数据与班次胶囊布局在窄屏、宽屏都要检查。
- 接口 1.7 的 `card.refresh` 会在宿主需要重画卡片时唤醒后台，后台应立即重算未来七天的内容。
- 更新前确认已有排班数据保留，自动更新路线按用户确认的方案执行。
