# gamebox 游戏包契约

依据 `electron/library.cjs` 的 `manifest` / `resolveFile` / `copyLocal` / `extract`，以及 `electron/runner.cjs` 的启动与 CSP。数值以代码为准。

## 清单 `game.json`

| 字段 | 规则 |
| --- | --- |
| 文件本身 | 根目录 `game.json`，最大 64 KiB，必须是 JSON |
| `name` | 字符串，必填；去掉控制字符和部分双向控制符后 trim，截断到 60 |
| `entry` | 省略则 `index.html`；必须是已存在的文件，扩展名 `.html` 或 `.htm`（大小写不敏感） |
| `version` | 可选字符串，截断到 32 |
| `description` | 可选字符串，截断到 300 |
| `genre` | 可选字符串，截断到 15；空则显示「独立游戏」 |
| `cover` | 可选；相对路径；扩展名 `.png` `.webp` `.jpg` `.jpeg`；最大 2 MiB。安装时被读成 data URL，库里显示的是这份内嵌图 |
| `node` | 可选；相对路径；扩展名 `.js` `.cjs` `.mjs`。写了就必须存在。写了之后游戏窗口才注入 `window.pixelport`，并在启动前 fork 该文件 |

未知字段会被忽略，不要依赖它们。

## 路径

`entry`、`cover`、`node` 以及包内所有文件路径：

- 相对包根，用 `/`
- 单段路径最长按 `resolveFile`：整段字符串 ≤ 512
- 每一段不能为空、不能是 `.`、不能是 `..`
- 段不能以 `.` 或空格结尾，不能含 `:` `\` NUL，不能以 `.asar` 结尾（大小写不敏感）
- 不允许符号链接、绝对路径、父目录跳转

本地导入遇到符号链接或特殊文件会直接失败。GitHub ZIP 里的符号链接也会失败。ZIP 必须是「单一顶层目录 + 其下文件」这种 GitHub 默认打包结构，由安装器剥掉那一层。

## 体积

| 限制 | 值 |
| --- | --- |
| 清单 | 64 KiB |
| GitHub 下载包 | 100 MiB |
| 解压或复制后 | 256 MiB，且不超过 10000 项 |
| 封面 | 2 MiB |
| 下载超时 | 90 秒，不跟随重定向 |

私有仓库、Git 子模块、Git LFS、从 Releases 安装，当前都不支持。

## 启动

- 外部游戏：`pixel://game/` + `entry` 的各段 `encodeURIComponent` 后拼接。
- 网页：`nodeIntegration: false`，`contextIsolation: true`，`sandbox: true`。
- 权限请求一律拒绝，下载一律阻止，禁止新窗口、禁止导航离开、禁止 webview。
- 有 `node` 时：工作目录是安装副本里的 `files/`；环境变量只有需要关心的 `PIXELPORT_SAVE_DIR`（在用户数据目录 `saves/<游戏 id>/`）。先等子进程 spawn 再加载页面。
- 无 `node` 时：不注入 `pixelport`，页面里用可选链即可，不要把它当成必需 API。
- 每个外部游戏会话分区是 `persist:game-<id>`，`localStorage` 按安装 id 隔离并保留。移除游戏时盒子保留存档目录；网页存储是否随分区一起删，不要当成唯一存档。要跨「移除再安装」留下的，用 `PIXELPORT_SAVE_DIR`。

## 内容安全策略（游戏文档响应）

```
default-src 'self' data: blob:
script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:
style-src 'self' 'unsafe-inline'
connect-src 'self' https: wss:
frame-src 'none'
object-src 'none'
base-uri 'none'
form-action 'none'
```

因此：

- 脚本和样式可以内联。
- 可以加载同源（`pixel://game/`）文件、`data:`、`blob:`。
- `connect` 只允许自身、HTTPS、WSS。跨域服务要自己开 CORS。
- 不能嵌 iframe，不能提交表单，不能改 `<base>`。
- 不要用 `http://` 拉资源或接口（CSP 不允许）。

## 前端桥

`electron/game-preload.cjs`：

- `window.pixelport.send(value)` → 主进程 → `utilityProcess.postMessage`
- `window.pixelport.onMessage(callback)` → 返回取消订阅函数
- 只有主框架的发送会被转给后端

后端：

```js
process.parentPort.on('message', ({ data }) => {
  process.parentPort.postMessage(payload)
})
```

进程非 0 退出时，盒子弹错误并关掉游戏窗口。

## 信任

Node 工具进程用当前系统用户权限运行，不是沙箱。每次启动带 `node` 的游戏都会要求确认。适配时默认不要加 `node`。

## 检查清单

- [ ] 根目录有合法 `game.json`，`name` 非空
- [ ] `entry` 指向的 HTML 在包内，扩展名 `.html` / `.htm`
- [ ] 入口引用的资源都在包内，且是相对路径
- [ ] 不依赖安装时构建；Vite 的 `base` 为 `'./'`，产物已包含在包内
- [ ] 无 `node_modules`、符号链接、`.asar`
- [ ] 封面若有：PNG/JPEG/WebP，≤ 2 MiB
- [ ] `node` 若有：扩展名正确，存档只写 `PIXELPORT_SAVE_DIR`，前端先监听再发送
- [ ] 页面不使用 `require`，不调用盒子 IPC
- [ ] 解压后预计小于 256 MiB、10000 项
