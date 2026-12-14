# gamebox 游戏包契约

这是 gamebox 安装和启动外部游戏时执行的规则。适配时以本文为准。

## 清单 `game.json`

| 字段 | 规则 |
| --- | --- |
| 文件本身 | 根目录 `game.json`，最大 64 KiB，必须是 JSON |
| `id` | 字符串，必填。安装目录名就是这个 id，二者必须一致。只含小写字母、数字和连字符，长度 1–64，且不能以连字符结尾 |
| `name` | 字符串，必填；去掉控制字符和部分双向控制符后 trim，截断到 60 |
| `entry` | 省略则 `index.html`；必须是已存在的文件，扩展名 `.html` 或 `.htm`（大小写不敏感） |
| `version` | 可选字符串，截断到 32 |
| `description` | 可选字符串，截断到 300 |
| `genre` | 可选字符串，截断到 15；空则显示「独立游戏」 |
| `cover` | 字符串，必填。相对路径；扩展名 `.png` `.webp` `.jpg` `.jpeg`；最大 2 MiB。文件必须存在。安装时被读成 data URL，库里显示的是这份内嵌图 |
| `node` | 可选；相对路径；扩展名 `.js` `.cjs` `.mjs`。写了就必须存在。写了之后游戏窗口才注入 `window.pixelport`，并在启动前拉起该文件 |

未知字段会被忽略，不要依赖它们。

## 路径

`entry`、`cover`、`node` 以及包内所有文件路径：

- 相对包根，用 `/`
- 整条路径字符串不超过 512 个字符
- 每一段不能为空、不能是 `.`、不能是 `..`
- 段不能以 `.` 或空格结尾，不能含 `:` `\` NUL，不能以 `.asar` 结尾（大小写不敏感）
- 不允许符号链接、绝对路径、父目录跳转

本地导入遇到符号链接或特殊文件会直接失败。ZIP 里的符号链接也会失败。

ZIP 支持两种结构，安装时都会落到游戏文件根目录：

1. **扁平**：`game.json` 等文件直接在压缩包根目录。
2. **单层目录**：GitHub 默认打包，或 gamebox「导出 zip」的格式——只有一个顶层目录，游戏文件在它下面；安装时会剥掉那一层。

本地 zip 与 GitHub 下载包都不超过 100 MiB。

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

- 游戏页面的地址是 `pixel://game/` 加上入口路径（每一段单独编码后拼接）。
- 网页里没有 Node：不能 `require`，不能用 `process`，不能读磁盘。
- 权限请求一律拒绝，下载一律阻止，禁止新窗口、禁止导航离开、禁止 webview。
- 有 `node` 时：后端的当前工作目录是安装后的游戏文件根目录，因此可以用相对路径读包内文件。环境变量里与存档有关的是 `PIXELPORT_SAVE_DIR`（在 gamebox 用户数据目录的 `saves/<游戏 id>/`）。页面会等这个进程启动成功后再加载。
- 无 `node` 时：不注入 `pixelport`。页面里要调用时用可选链，不要把它当成必需 API。
- 每个已安装游戏的 `localStorage` 按这次安装互相隔离，并随该安装保留。从库里移除游戏时，磁盘上的 `PIXELPORT_SAVE_DIR` 会留下；网页存储不要当成「移除后再安装」仍一定还在的存档。要跨一次移除留下的进度，写到 `PIXELPORT_SAVE_DIR`。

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

只有清单写了 `node` 时，游戏页面才有这些方法：

- `window.pixelport.send(value)`：把值交给后端
- `window.pixelport.onMessage(callback)`：接收后端发来的值，返回取消订阅函数
- 只有主框架发出的消息会送到后端；页面里的 iframe 发不出去（CSP 本身也不允许 iframe）

后端：

```js
process.parentPort.on('message', ({ data }) => {
  process.parentPort.postMessage(payload)
})
```

进程非 0 退出时，盒子弹错误并关掉游戏窗口。

## 信任

Node 后端用当前系统用户权限运行，不是沙箱。每次启动带 `node` 的游戏都会要求确认。适配时默认不要加 `node`。

## 检查清单

- [ ] 根目录有合法 `game.json`，`name` 非空，`id` 与安装目录名一致
- [ ] `entry` 指向的 HTML 在包内，扩展名 `.html` / `.htm`
- [ ] 入口引用的资源都在包内，且是相对路径
- [ ] 不依赖安装时构建；Vite 的 `base` 为 `'./'`，产物已包含在包内
- [ ] 无 `node_modules`、符号链接、`.asar`
- [ ] `cover` 指向包内封面：PNG/JPEG/WebP，≤ 2 MiB
- [ ] `node` 若有：扩展名正确，存档只写 `PIXELPORT_SAVE_DIR`，前端先监听再发送
- [ ] 页面不使用 `require`，不调用盒子的安装或删除接口
- [ ] 解压后预计小于 256 MiB、10000 项
