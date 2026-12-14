# gamebox

gamebox 是一个桌面游戏盒子。可以把别人发布的网页游戏装进自己的库里，也支持在「开发者」里用助理从零写游戏。支持搜索、排序，以及从本地目录或 GitHub 公开仓库安装。

打包后的玩家不需要安装 Node.js、npm 或 Git。

## 游戏库

顶部导航固定在页面上方。游戏库列出全部游戏，可以按最近游玩或名称排序，也可以在网格和列表之间切换。

![游戏库](docs/screenshots/library.png)

点开一张封面直接进入游戏。游戏库默认是空的，用「添加游戏」导入。

「添加游戏」默认从本地选择含有 `game.json` 的目录或 zip 包，也可以粘贴 GitHub 地址（`https://github.com/用户名/仓库名` 或 `用户名/仓库名`）。安装目录名就是清单里的 `id`。同一个 `id` 只能装一份；要更新时先移除再安装，移除会保留存档。当前不支持私有仓库、Git 子模块、Git LFS 或从 Releases 安装。

在游戏详情里可以「导出 zip」。导出的包带一层以 `id` 命名的目录，可再被本地导入或分享给别人。

## 开发者：把一款游戏放进来

游戏是一个独立目录，不是改 gamebox 本身。盒子不会替你执行 `npm install` 或构建，放进去的必须是已经能打开的网页文件。

![开发者页面](docs/screenshots/developer.png)

1. 用桌面版打开「开发者」。左边是游戏预览，右边是基于 Pi 的开发助理。配置模型后，直接描述想要的游戏，助理会在应用的默认目录里新建一款，预览会跟着刷新。要接着改以前的，用左上角的下拉框选一款。新游戏从 `starter/` 的「星光节拍」复制出来（页面把得分发给 Node，后端把最高分写到磁盘）。网页预览不能调用助理，源码仍在 `starter/`。
2. 改清单和代码。HTML、Canvas、Vue、WebGL 都可以。Vite 项目把 `base` 设为 `'./'`，构建后把 `entry` 指到 `dist/index.html`，并让发布目录带上 `dist/`。只在页面里记分或存设置时，用 `localStorage`，删掉 `node`。存档必须落到网页沙箱外面时，才保留 `node`。
3. 在 gamebox 里选「添加游戏 → 本地导入」，选这个游戏根目录或导出的 zip，点封面确认能跑。目录导入会跳过 `.git`、`node_modules` 和 `.DS_Store`。Node 依赖要预先打进后端入口，不要把 `node_modules` 放进包。
4. 把**游戏目录里的文件**推到 GitHub 公开仓库的根目录，或把导出的 zip 发给玩家。不要把 gamebox 仓库或游戏的上层目录当成游戏包。

最小清单：

```json
{
  "id": "starbeat",
  "name": "星光节拍",
  "version": "1.0.0",
  "genre": "节奏",
  "description": "点击星星，挑战最高分。",
  "entry": "index.html",
  "cover": "cover.png"
}
```

需要磁盘存档时再加上 `"node": "backend.cjs"`。`cover` 必填，指向不超过 2 MiB 的 PNG、JPEG 或 WebP。`id` 和 `name` 也必填，安装目录名与 `id` 相同。`entry` 省略时默认为 `index.html`。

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

让其他 AI 适配现有网页游戏时，把整个 `skills/adapt-pixelport-game/` 目录交给它。`SKILL.md` 和 `references/contract.md` 就是完整契约，对方不需要 gamebox 的源码。

## 在本机运行

需要 Node.js 22.18+（22.x）或 24.12+，以及 npm。

```sh
npm ci
npm run dev
```

第一次会下载 Electron。开发模式同时启动页面和桌面窗口，改界面会热更新；改主进程或预加载脚本后需要重启。

- `npm start`：构建后从本地文件启动桌面版。
- `npm run web`：只预览界面，不能安装或启动游戏，也不能调用 Node。
- `npm run build`：生成页面到 `dist/`。
- `npm run pack`：打出当前平台的应用目录到 `release/`。
- `npm run dist`：打出安装包。正式分发前需要自行签名和公证。

推送 `v` 开头的版本标签（例如 `v1.0.0`）后，GitHub Actions 会在 macOS、Windows 和 Linux 上构建，并把安装包上传到该标签的 Release。自动构建的包未签名。
