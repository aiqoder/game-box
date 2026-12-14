---
name: adapt-pixelport-game
description: >-
  把现有网页、Canvas、Vue 或静态小游戏适配成 gamebox 可安装的游戏包。
  当用户要适配游戏、接入游戏盒子、编写 game.json、pixelport 消息桥、Node 存档后端、
  本地导入或发布到 GitHub 公开仓库时使用。也适用于「让这个游戏能在 gamebox 里运行」。
---

# 为 gamebox 适配游戏

你在把**一个独立游戏**做成 gamebox 能安装、能启动的游戏包。交付物是游戏目录（根目录含 `game.json`），不是修改游戏盒子本身。

先读本文件并按步骤做。字段长度、路径禁令和 CSP 以 [references/contract.md](references/contract.md) 为准，不要凭记忆放宽。盒子实现在本仓库 `electron/library.cjs`、`electron/runner.cjs`、`electron/game-preload.cjs`；可运行范例是 `starter/`。

## 角色

- 只改游戏项目（或用户指定的输出目录）。
- 不要改盒子的安装器、协议、预加载脚本，除非用户明确要求改平台。
- 不要把整个 game-box 仓库当成游戏包发布。

## 先判断游戏属于哪一类

| 类型 | 做法 |
| --- | --- |
| 已是可打开的 HTML（资源用相对路径） | 补 `game.json`，入口指向该 HTML |
| Vite / Vue / 需要构建 | 先构建，`base` 必须是 `'./'`，把**构建产物**放进包，`entry` 指向产物里的 HTML（常见 `dist/index.html`） |
| 只要网页里记分、设置 | 用页面自己的 `localStorage`。每个已安装游戏有独立持久会话，不必上 Node |
| 存档必须落在网页沙箱外的磁盘 | 增加 `node` 字段和后端，用 `window.pixelport` 传消息，文件只写 `PIXELPORT_SAVE_DIR` |

盒子**不会**执行 `npm install`、构建或任何安装脚本。玩家打开的必须是已经能跑的文件。`node_modules` 不要打进包；Node 依赖要预先打进后端入口文件。

## 执行步骤

1. 看清游戏怎么启动：入口 HTML、资源路径、是否依赖 dev server、是否要写磁盘。
2. 建一个干净的游戏根目录。根上就是 `game.json`，不要多套一层「仓库名/游戏名/…」让清单找不到。
3. 写入 `game.json`（字段见契约）。`name` 必填。没有 `entry` 时盒子默认找 `index.html`。
4. 把入口和它引用的脚本、样式、图片、音频、wasm 都放进这个目录。路径用相对地址，分隔符用 `/`。
5. 去掉或改掉这些依赖，否则在 `pixel://game/` 里会直接失败：
   - `require`、`process`、Node 内置模块（网页里没有 Node）
   - 指向 `http://localhost` 的开发服务器
   - 以 `/assets/...` 开头的站点根路径（应改成相对路径）
   - `<base href>`、iframe、表单提交、打开新窗口
6. 只有需要沙箱外能力时才加 `node`。前端先 `onMessage`，再 `send`。后端用 `process.parentPort`。范例照抄 `starter/`，不要自造桥。
7. 用契约里的检查清单自检。能在本机导入时，用盒子「添加游戏 → 本地目录」选这个根目录做一次安装启动。

## game.json 最小形状

无后端：

```json
{
  "name": "游戏名",
  "version": "1.0.0",
  "genre": "动作",
  "description": "一句话介绍。",
  "entry": "index.html",
  "cover": "cover.png"
}
```

要磁盘存档时才加 `"node": "backend.cjs"`。`cover` 可省略。`genre` 省略时盒子显示「独立游戏」。

## 消息桥（仅声明了 node 时存在）

网页没有 `window.pixelport` 就不要调用它。`pixelport` 只在清单写了 `node` 时注入。

```js
const unsubscribe = window.pixelport.onMessage(data => {
  // data 来自后端 postMessage
})
window.pixelport.send({ type: 'read' })
```

```js
process.parentPort.on('message', ({ data }) => {
  process.parentPort.postMessage({ ok: true })
})
```

存档目录：

```js
const path = require('node:path')
const file = path.join(process.env.PIXELPORT_SAVE_DIR, 'save.json')
```

消息必须能结构化克隆。关闭游戏窗口会杀掉这个 Node 进程。带 `node` 的游戏每次启动都会弹出系统权限确认，能用 `localStorage` 解决的不要加后端。

## 窗口与页面

游戏在单独窗口打开，默认约 1000×680，最小 480×360。布局按这个范围做，不要假设全屏浏览器。页面来源是 `pixel://game/`，不是 `file://`，也不是盒子自己的页面。

内置六款小游戏走另一套入口（`public/arcade/`），**不要**把外部游戏改成内置 id，也不要往 `builtins` 里登记。

## 发布

本地导入会跳过 `.git`、`node_modules`、`.DS_Store`。GitHub 安装拉取的是公开仓库**默认分支 ZIP**，仓库根目录必须直接是游戏包。不要提交 `node_modules`，不要把 game-box 上层目录当成包。

更新已安装的游戏：玩家需先从库里移除再装同一来源。GitHub 来源按 `owner/repo` 识别，本地来源按原始目录路径识别。

## 做完要交什么

- 游戏根目录路径
- `game.json` 最终内容
- 入口 HTML 路径，以及是否包含 `node`
- 你改过的资源路径或构建配置（例如 Vite `base`）
- 未验证的部分（例如本机没有 Electron，没做导入启动）

## 不要做

- 不要在网页里请求盒子的安装、删除接口
- 不要使用绝对路径、`..`、符号链接、嵌套 `.asar`
- 不要把封面做成超过 2 MiB，或使用 PNG / JPEG / WebP 以外的格式
- 不要为了适配去改 `electron/`，除非用户要改平台契约本身
