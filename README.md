# gamebox

gamebox 是一个桌面游戏盒子。可以把别人发布的网页游戏装进自己的库里，也支持在「开发者」里用助理从零写游戏。支持搜索、排序，以及从本地目录、zip 包或 GitHub 公开仓库安装。

打包后的玩家不需要安装 Node.js、npm 或 Git。

## 游戏库

顶部导航固定在页面上方。游戏库列出全部游戏，可以按最近游玩或名称排序，也可以在网格和列表之间切换。

![游戏库](docs/screenshots/library.png)

点开一张封面直接进入游戏。游戏库默认是空的，用「添加游戏」导入。

「添加游戏」默认从本地选择含有 `game.json` 的目录或 zip 包，也可以粘贴 GitHub 地址（`https://github.com/用户名/仓库名` 或 `用户名/仓库名`）。安装目录名就是清单里的 `id`。同一个 `id` 只能装一份；要更新时先移除再安装，移除会保留存档。当前不支持私有仓库、Git 子模块、Git LFS 或从 Releases 安装。

在游戏详情里可以「导出 zip」。导出的包带一层以 `id` 命名的目录，可再被本地导入或分享给别人。

## 开发者：做一款游戏

游戏是一个**独立目录**（根上有 `game.json`），不是改 gamebox 本身。盒子不会替你执行 `npm install` 或构建，放进去的必须是已经能打开的网页文件。

![开发者页面](docs/screenshots/developer.png)

### 用开发助理从零写

1. 打开桌面版「开发者」。左边是预览，右边是开发助理。先点右上角齿轮配置供应商、模型和 API Key（密钥只保存在本机）。
2. 用自然语言描述想做的游戏。助理会在应用默认目录里从 `starter/` 的「星光节拍」复制出一款新游戏，改 `game.json`、页面和封面；保存后左边预览会自动刷新。
3. 继续用对话改玩法、画面或文案。左上角下拉框可切换已有工程；文件夹按钮可在访达中打开当前目录。
4. 觉得可以玩了，点「装进游戏库」。之后在「游戏库」里点封面启动。需要分享时，打开详情页「导出 zip」，或把游戏目录推到 GitHub 公开仓库根目录。

网页版只能看布局，不能对话、不能预览正在写的游戏。

### 自己写或适配已有项目

1. 准备一个干净的游戏根目录，写入下面的最小清单，并放好入口 HTML、资源和封面。
2. HTML / Canvas / Vue / WebGL 都可以。若用 Vite，把 `base` 设为 `'./'`，构建后让 `entry` 指向产物里的 HTML（常见 `dist/index.html`），发布目录要带上构建结果。
3. 只在页面里记分或存设置时，用 `localStorage`，不要写 `node`。只有存档必须落到网页沙箱外的磁盘时，才加 `"node": "backend.cjs"` 之类的后端入口。
4. 用「添加游戏 → 本地导入」选这个根目录或 zip；也可以先在「开发者」里用下拉框打开该目录，改完再「装进游戏库」。目录导入会跳过 `.git`、`node_modules` 和 `.DS_Store`。Node 依赖要预先打进后端入口，不要把 `node_modules` 放进包。

让其他 AI 适配现有网页游戏时，把整个 `skills/adapt-pixelport-game/` 交给它。`SKILL.md` 和 `references/contract.md` 就是完整契约。

### 清单与消息桥

最小清单：

```json
{
  "id": "starbeat",
  "name": "星光节拍",
  "version": "1.0.0",
  "genre": "节奏",
  "description": "十秒内抓住尽可能多的星星，最高分由 Node.js 保存。",
  "entry": "index.html",
  "cover": "cover.png"
}
```

需要磁盘存档时再加上 `"node": "backend.cjs"`。`id`、`name`、`cover` 必填；`cover` 指向不超过 2 MiB 的 PNG、JPEG 或 WebP；安装目录名与 `id` 相同；`entry` 省略时默认为 `index.html`。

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

存档写到 `process.env.PIXELPORT_SAVE_DIR`。关闭游戏窗口会结束这个 Node 进程。网页在沙箱里；Node 进程使用当前系统用户的权限，每次启动都会请玩家确认。

![游戏详情](docs/screenshots/detail.png)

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
