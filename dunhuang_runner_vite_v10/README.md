# 敦煌逃亡 · 月夜长桥

在本目录用 Node 22.12+ 执行 `npm ci` 和 `npm run dev`，打开 [本机游戏](http://127.0.0.1:4173/)。需要 WebGL 2。触屏请竖持，桌面保留竖屏赛道。

- 左右滑动或按方向键左右、A / D 换道。上滑、↑ 或空格跳过石箱、火盆和碎石。下滑、↓ 或 S 滑过石门。提示变红时行动。
- 每次撞击损失一颗心并减速。石兽在三心耗尽时追上你。护盾挡一次，磁铁持续 5.5 秒，莲花加 1600 分。按 F 或点右下角神行可短时加速。
- 按 P、Esc 或点暂停按钮，可继续、重开或调节音效。首次教学不计分。记录和设置保存在当前浏览器的本地存储中。

## 验证

`npm test` 检查规则和状态，`npm run check` 检查模块及资源，`npm run build` 生成 dist。预览构建时先停止开发服务，再执行 `npm run preview`。

Playwright 测试可用本机 Chrome 或已安装的 Playwright Chromium。Mac 示例在另一个终端的本目录执行，保持 4173 端口的服务运行。

```sh
export BROWSER_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
npm run test:e2e
npm run test:play
```

第一组使用独立 4190 端口，第二组直接访问 4173，可通过 GAME_URL 改写。截图存放在 screenshots。手机测试模拟触控和视口，无法代替真机性能测试。

美术来自 art1 七类 PNG，背景为一张不透明全景。跑道、栏杆、角色、追兵和拾取物实时渲染。参考图只用于 ?compare=1 手动对比。?shot=1&scene=hero 为静态构图检查。本地历史报告不代表当前构建的测试结果。
