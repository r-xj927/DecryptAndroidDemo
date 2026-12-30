# DecryptLog · 网页版

DecryptLog（本地文件解密工具）的 Flutter Web 在线版，同时提供 Windows / macOS 桌面客户端下载。

- 在线使用：<https://r-xj927.github.io/DecryptAndroidDemo/>
- Windows 客户端：[GitHub Releases 最新版](https://github.com/r-xj927/DecryptAndroidDemo/releases/latest/download/DecryptLog.exe)（自 v3.6.7 起统一由 Releases 托管）
- macOS 客户端：[GitHub Releases 最新版](https://github.com/r-xj927/DecryptAndroidDemo/releases/latest/download/DecryptLog.dmg)（v3.6.7 起，免费 ad-hoc 签名；首次打开若被 Gatekeeper 拦，在终端执行 `sudo xattr -dr com.apple.quarantine /Applications/DecryptLog.app`）

**更新源分界（自 v3.6.7 起）**：桌面安装包与增量补丁改由 GitHub Releases 托管；
Web 下载按钮固定指向 `releases/latest/download/`，3.6.7+ 客户端检查更新走
`api.github.com/repos/r-xj927/DecryptAndroidDemo/releases/latest`。
3.6.6 及之前的已发布客户端仍读本站 `version.json`，该文件由
`scripts/sync-legacy-manifest.ps1` 自动桥接为 Releases 的旧格式投影，
因此老版本无需更新代码即可无缝升级到 3.6.7+（下载的是 Releases 上的安装包）。
本站 `downloads/` 已清空历史安装包与补丁，仅保留 `downloads/fonts/` 按需字库；
≤3.6.5 的老客户端若没有匹配补丁，会自动回退下载 Releases 上的完整安装包。

## 这个仓库是什么

本仓库不是源码仓库，而是 GitHub Pages 站点的**部署产物**仓库：

| 路径           | 内容                                                                     |
| ------------ | ---------------------------------------------------------------------- |
| 根目录          | `flutter build web` 发布产物（index.html、main.dart.js、canvaskit/、assets/ 等） |
| `downloads/` | 仅保留 `downloads/fonts/`（Word→PDF 按需加载的完整 MiSans 字库）；安装包与历史补丁已移除，全部由 GitHub Releases 托管 |
| `version.json` | 旧版客户端（≤3.6.6）的更新清单，发布 3.6.7+ 时自动桥接为 GitHub Releases 的投影（安装包 URL 指向 Releases，文件本体不在本站） |

源码另存于项目仓库，不随本仓库公开。

## 本地构建（维护者）

需要 Flutter 3.47+，在 **PowerShell** 中执行：

```powershell
flutter build web --release --base-href=/DecryptAndroidDemo/ --no-web-resources-cdn
```

三个要点都不能少：

- `--base-href=/DecryptAndroidDemo/`：Pages 项目站点挂在 `/DecryptAndroidDemo/` 子路径下
- `--no-web-resources-cdn`：canvaskit 自托管。默认构建会从 gstatic CDN 加载 canvaskit，  
  该 CDN 国内基本不可达，不自托管的话国内用户大概率白屏
- 必须用 PowerShell：Git Bash 的 MSYS 路径转换会把 `/DecryptAndroidDemo/` 参数改坏  
  （非要用 Git Bash 的话得加 `MSYS_NO_PATHCONV=1`）

构建后产物约 95 MB（其中 `downloads/` 约 15 MB、`fonts/fallback/` 约 13.6 MB 均为按需加载，不参与首屏）。
部署脚本会自动剪掉约 39 MB 本构建永不加载的内容：
canvaskit 的 skwasm / skwasm_heavy / wimp / webparagraph / *.symbols
（约 24 MB），以及 Web 端已改为按需拉取的 `assets/assets/fonts/full` 全字库（约 15 MB），
剪枝后线上站点约 56 MB（首屏实际下载量约 8 MB）。
注意 `canvaskit/chromium/` 是 Chrome/Edge 默认加载的 CanvasKit 变体，不能剪（只保留 js/wasm）。

### 分包与按需资源

- `main.dart.js`（约 3.3 MB，gzip 约 0.99 MB）只含解密主流程与公共 UI；
  工具箱、设置、剪贴板通过 `deferred import` 拆成 `main.dart.js_*.part.js`
  （工具箱约 1.8 MB / gzip 0.57 MB），首次打开对应页面时才加载。
- `fonts/fallback/` 托管了引擎缺字时回退的 Noto 分片（简体 / 繁体 / Emoji / 符号），
  只有真正出现 MiSans 子集外的字符（如输入中文、日志里的生僻字/Emoji）才按需下载，
  不再 404 刷控制台，也不进首屏。
- `canvaskit/chromium/canvaskit.wasm` 是单个 Skia 引擎二进制（5.3 MB，gzip 2.1 MB），
  由浏览器压缩传输；`assets/packages/pdfrx/assets/pdfium.wasm`（5.2 MB）只在 PDF 工具使用时加载。

## 部署

本地 `build/web/` 就绪后，运行项目脚本 `scripts/deploy-github-web.cmd`（双击即用）：  
自动 clone 本仓库 → 剪枝死重 → 替换产物并保留 `version.json`、`.github/workflows/deploy-pages.yml`
（补回 Pages 部署工作流）与 `downloads/fonts/` → 恢复本 README → 提交推送 master。  
GitHub Pages 约 1 分钟内生效。

发布 3.6.7+ 桌面客户端有两种方式：

- **全自动（推荐）**：同步四处版本号后打 `v3.6.7` tag 推送到 GitHub 私有源码仓库，
  `.github/workflows/release.yml` 会并行在 `windows-latest` / `macos-latest` 构建
  exe（含增量补丁）与 DMG，创建 Release、写 SHA-256 到 release notes，并自动把
  最新 Release 投影到本站 `version.json`。macOS 配置 Apple 签名/公证 Secrets 后
  可直接对外分发，否则仅 ad-hoc 签名（Gatekeeper 会拦）。
- **本地手动**：`scripts/publish-release.ps1`（需要 `GH_TOKEN`），自动跑
  `build_update_patch.py --no-publish` 生成增量包，创建 Release 并上传
  exe / dmg / 增量包，最后调用 `scripts/sync-legacy-manifest.ps1` 桥接 `version.json`。

## 技术栈

- Flutter 3.50.0 / Dart 3.14.0，当前版本 v3.6.10
- 渲染器 CanvasKit（Skia 编译为 WebAssembly，自托管，全浏览器兼容）
- 桌面客户端：Windows 用 Inno Setup 打包，macOS 发 DMG

## 离线可用（Service Worker）

站点用自定义 `web/flutter_bootstrap.js` 把 Flutter loader 指向 `web/sw.js`。
首次在线访问时（iOS Safari 等非 Chromium 浏览器）首屏关键传输约 4.8MB（gzip）：
`canvaskit/canvaskit.wasm` 2.95MB + `main.dart.js` 0.99MB + 字体约 0.76MB
（`FontManifest` 只剩 MaterialIcons、MiSans、CupertinoIcons、Roboto）。

瘦身记录：
- 已移除 `tdesign_flutter` 依赖（仅用过 `TThemeData`，未用任何组件），
  连带去掉 `FontManifest` 里未使用的 TIcons（约 280KB gz）和 TCloudNumber；
- Twemoji 移出 `fonts:` 改为普通资源，由 `main.dart` 在首帧后用 `FontLoader`
  异步注册（首帧后约 0.34MB gz，不阻塞首屏）；
- Chromium 走 `canvaskit/chromium/` 变体可再少约 0.9MB。

### 大文件分流（jsDelivr 镜像加速）

GitHub Pages 走海外 Fastly 节点，国内直连常被限速到几十 KB/s（1MB 的
`main.dart.js` 要一两分钟）。因此入口页（`index.html`、`flutter_bootstrap.js`，
合计约 20KB）仍留在本站，`main.dart.js`、`canvaskit/`、`assets/` 与
`fonts/fallback/` 改写到自己公开 Pages 仓库的 jsDelivr 镜像
（`gh/r-xj927/DecryptAndroidDemo@master`，jsDelivr 自动回源 GitHub，无需额外上传）：

- `web/flutter_bootstrap.js` 每次加载并发探测 4 个 jsDelivr 节点
  （testingcf / gcore / fastly / originfastly），取最先响应的，通过
  `entrypointBaseUrl`、`canvasKitBaseUrl`、`assetBase`、`fontFallbackBaseUrl`
  注入；全部不可达（被墙/断网）时自动退回本站地址，不会白屏。
  选中的节点存 `localStorage`（`decrypt_cdn_base_v1`），离线/探测超时时沿用，
  配合 SW 缓存断网仍可启动。
- `web/sw.js` 把任意 jsDelivr 节点上的仓库文件归一化为虚拟缓存键
  （`https://decrypt-cdn.local/<相对路径>`），与本站资源共用
  stale-while-revalidate / cache-first 策略；换节点不会重复缓存，离线都能命中。
  预热消息会带上选中的节点，SW 首帧后按 3 路并发把清单（含延迟分包）拉进缓存。
- jsDelivr 偶发 4xx/5xx（冷缓存回源失败、限流）或跨域失败时，SW 自动退回本站
  同路径资源（GitHub Pages 上也有完整产物，只是慢），页面不会因此白屏。
- jsDelivr 按 URL 缓存最长 12 小时：每次部署后由 `deploy-web.yml` 调
  `purge.jsdelivr.net` 清掉关键文件（`main.dart.js*`、CanvasKit、字库等），
  否则新版本 `main.dart.js` 会和本站新版入口错位。
- 后续若迁到国内托管（OSS/COS/EdgeOne + 备案域名），把 `CDN_BASES` 与
  `sw.js` 的 `CDN_REPO_PATH`/`isCdnHost` 去掉或改指新源即可整体切回。


- SW 安装阶段不做网络预缓存（立即 `skipWaiting` + `clients.claim`），
  首帧后在后台并发预热缓存（`DECRYPT_WARM_CACHE`，默认走 HTTP 缓存，不抢首屏带宽）
- 入口/同代文件（`index.html`、`flutter_bootstrap.js`、`main.dart.js`、CanvasKit 等）
  走 **stale-while-revalidate**：刷新秒开缓存，后台校验更新，下次刷新生效；
  避免弱网下「网络优先 + 超时回落」每次都白等数秒
- dart2js 延迟分包（`main.dart.js_*.part.js`）**不进预热清单**：默认关闭工具箱与
  剪贴板模块，未开启时不下载 1.8MB 工具箱分包；按需 `loadLibrary()` 触发首次请求后
  同样走 stale-while-revalidate 写缓存并随版本校验，离线仍可用
- 其余静态资源缓存优先 + 后台更新；新版 SW 接管时把旧缓存迁移进新缓存，
  升级后首次刷新也不用整套重下
- 缓存版本取自构建注入的 `serviceWorkerVersion`，每次 build 自动失效旧缓存
- 刻意不缓存 `downloads/`（按需字库）与 `assets/NOTICES`
- 占位符 `{{flutter_service_worker_version}}` 替换结果是「带引号的字符串 + 注释」，
  只能当表达式用，不能嵌进字符串字面量
- `localhost` / `127.0.0.1` 的 debug dev server 不注册 SW（DDC 模块不在清单里，
  拦截会干扰热重载）；生产域名才启用
- **解密结果不做持久化**：会话元数据在 localStorage，正文只在内存中，
  刷新后需重新解密。日志动辄几百 MB，base64/JSON 副本与刷新时全量读回会拖垮页面
- 部署脚本全量替换产物时会自动带上 `sw.js` 与自定义 bootstrap，无需额外配置
