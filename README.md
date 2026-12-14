# gamebox

gamebox 是一个桌面游戏盒子。打开就能玩内置的六款离线小游戏，也可以把别人发布的网页游戏装进自己的库里。支持搜索、收藏、排序，以及从 GitHub 公开仓库或本地目录安装。

打包后的玩家不需要安装 Node.js、npm 或 Git。

## 游戏库

顶部导航固定在页面上方。游戏库列出全部游戏，可以按最近游玩或名称排序，也可以在网格和列表之间切换。

![游戏库](docs/screenshots/library.png)

点开一张封面，会看到游戏介绍。**开始游戏**在画面中间。内置游戏在游戏中按 `P` 或 `Esc` 暂停。

![游戏详情](docs/screenshots/detail.png)

「添加游戏」可以粘贴 GitHub 地址（`https://github.com/用户名/仓库名` 或 `用户名/仓库名`），也可以选择含有 `game.json` 的本地目录。安装的是独立副本。同一来源要更新时，先从库里移除再安装；移除会保留存档。GitHub 按仓库名识别，本地目录按原始路径识别。当前不支持私有仓库、Git 子模块、Git LFS 或从 Releases 安装。

## 开发者：把一款游戏放进来

游戏是一个独立目录，不是改 gamebox 本身。盒子不会替你执行 `npm install` 或构建，放进去的必须是已经能打开的网页文件。

![开发者页面](docs/screenshots/developer.png)

1. 用桌面版打开「开发者」，点「导出游戏模板」；也可以直接复制仓库里的 `starter/`。模板是「星光节拍」：页面把得分发给 Node，后端把最高分写到磁盘。网页预览不能导出模板，源码就在 `starter/`。
2. 改清单和代码。HTML、Canvas、Vue、WebGL 都可以。Vite 项目把 `base` 设为 `'./'`，构建后把 `entry` 指到 `dist/index.html`，并让发布目录带上 `dist/`。只在页面里记分或存设置时，用 `localStorage`，删掉 `node`。存档必须落到网页沙箱外面时，才保留 `node`。
3. 在 gamebox 里选「添加游戏 → 本地目录」，选这个游戏根目录，点封面里的「开始游戏」确认能跑。本地导入会跳过 `.git`、`node_modules` 和 `.DS_Store`。Node 依赖要预先打进后端入口，不要把 `node_modules` 放进包。
4. 把**游戏目录里的文件**推到 GitHub 公开仓库的根目录，把仓库地址发给玩家。不要把 gamebox 仓库或游戏的上层目录当成游戏包。

最小清单：

```json
{
  "name": "星光节拍",
  "version": "1.0.0",
  "genre": "节奏",
  "description": "点击星星，挑战最高分。",
  "entry": "index.html"
}
```

需要磁盘存档时再加上 `"node": "backend.cjs"`。可选 `cover`，指向不超过 2 MiB 的 PNG、JPEG 或 WebP。`name` 必填，`entry` 省略时默认为 `index.html`。

声明了 `node` 之后，页面才能用消息桥。先监听，再发送：

```js
const unsubscribe = window.pixelport.onMessage(data => console.log(data.best))
window.pixelport.send({ type: 'score', value: 12 })
```

```js
process.parentPort.on('message', ({ data }) => {
  process.parentPort.postMessage({ best: data.value })
})
```

存档写到 `process.env.PIXELPORT_SAVE_DIR`。关闭游戏窗口会结束这个 Node 进程。网页在沙箱里，Node 进程使用当前系统用户的权限，每次启动都会请玩家确认。

让其他 AI 适配现有网页游戏时，把 `skills/adapt-pixelport-game/SKILL.md` 交给它。字段长度、路径限制和内容安全策略在 `skills/adapt-pixelport-game/references/contract.md`。

## 在本机运行

需要 Node.js 22.18+（22.x）或 24.12+，以及 npm。

```sh
npm ci
npm run dev
```

第一次会下载 Electron。开发模式同时启动页面和桌面窗口，改界面会热更新；改主进程或预加载脚本后需要重启。

- `npm start`：构建后从本地文件启动桌面版。
- `npm run web`：只预览界面和内置游戏，不能安装外部游戏，也不能调用 Node。
- `npm run build`：生成页面到 `dist/`。
- `npm run pack`：打出当前平台的应用目录到 `release/`。
- `npm run dist`：打出安装包。正式分发前需要自行签名和公证。

推送 `v` 开头的版本标签（例如 `v1.0.0`）后，GitHub Actions 会在 macOS、Windows 和 Linux 上构建，并把安装包上传到该标签的 Release。自动构建的包未签名。
