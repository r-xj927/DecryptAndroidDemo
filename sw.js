// web/sw.js
// 离线缓存：把 Flutter 引擎、CanvasKit、解密 Worker 及其依赖预缓存，
// 使页面在断网时仍能启动并完成解密（私钥本来就在 main.dart.js 里，全程不联网）。
//
// 版本号来自注册 URL 的 ?v=...（由 web/flutter_bootstrap.js 注入），
// 每次 flutter build web 自动变化，activate 时清掉旧缓存。
//
// ---------------------------------------------------------------------------
// 缓存策略（关键：入口文件必须网络优先，否则会「永远更新不到新版本」）
//
// Flutter 产物的文件名是固定的（main.dart.js、flutter_bootstrap.js、
// index.html，都没有内容哈希）。如果把它们也按普通静态资源做缓存优先，
// 会形成死锁：
//   旧 SW 缓存优先 → 永远吐旧 index.html
//   → 旧 HTML 只注册旧版本号的 sw.js?v=...
//   → 浏览器认为脚本没变，不更新 SW
//   → 缓存里永远是旧的那一套，刷新多少次都是旧版本
// iOS Safari 不主动检查 SW 更新，这个死锁尤其顽固。
//
// 所以拆成三档：
//   1. 入口/同代文件（STALE_WHILE_REVALIDATE）：有缓存就立刻返回缓存，
//      同时在后台向网络校验并更新缓存，更新在「下一次刷新」生效；
//      这样弱网下刷新不再等网络超时，也不会永远停留在旧版本；
//   2. version.json：永不缓存，它就是「有没有新版本」的判据；
//   3. 其余静态资源：缓存优先 + 后台更新（省流量、离线可用）。
//
// 为什么不再用「网络优先 + 2.5s 超时」：
//   入口文件按 index → bootstrap → main.dart.js → CanvasKit 串行加载，
//   弱网下每个都等满 2.5s 才回落缓存，一次刷新白白多等 7~10 秒，
//   后台还会反复向 GitHub Pages 发校验请求抢带宽。
//
// 为什么安装阶段不再串行预缓存整个清单：
//   清单约 5MB(gzip)，iOS Safari 在页面关闭/切后台时会中断安装，
//   结果 Service Worker 永远装不上，每次刷新都退回全量网络下载。
//   现在 install 立即完成并接管（skipWaiting + clients.claim），
//   清单改由首帧后在后台并发预热（fetch 默认走 HTTP 缓存，不重复占带宽），
//   旧版本缓存会在 activate 时迁移进新缓存，升级后首次刷新也不用重下。
// ---------------------------------------------------------------------------
//
// 刻意不缓存：
//   - downloads/ 下的 34MB 桌面安装包（断网也用不上）
//   - assets/NOTICES（1.38MB，浏览器本来就不请求）
//   - 被部署脚本剪掉的 skwasm / wimp / webparagraph 变体
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE_NAME = 'decrypt-offline-' + VERSION;
const CACHE_PREFIX = 'decrypt-offline-';
const SCOPE = self.registration.scope; // 例：https://xxx.github.io/DecryptAndroidDemo/
const SCOPE_PATH = new URL(SCOPE).pathname;

// 本地 dev server（flutter run -d chrome）用 DDC 模块，预缓存清单里那些
// release 文件名根本不存在；拦截请求只会拖慢刷新、干扰热重载。
// 这里让旧 SW 自愈：清掉自己的缓存并注销，之后完全不接管请求。
const IS_DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(self.location.hostname);

const asset = (path) => new URL(path, SCOPE).toString();

// 入口/同代文件：文件名不带内容哈希，发布后需要更新缓存，
// 但加载时一律先用缓存、后台再校验（stale-while-revalidate），
// 下次刷新自然拿到新版本；跨版本更新由 sw.js 的版本号/缓存迁移兜底。
const STALE_WHILE_REVALIDATE = new Set([
  '',                 // scope 根，即 index.html
  'index.html',
  'flutter_bootstrap.js',
  'flutter.js',
  'main.dart.js',
  'manifest.json',
  'decrypt_worker.js',
  'decrypt_worker_legacy.js',
  'decrypt_wasm.js',
  // 资源清单决定字体/图片的真实路径，和 main.dart.js 必须同代，
  // 否则会出现「新引擎 + 旧清单」的错位。
  'assets/AssetManifest.bin',
  'assets/AssetManifest.bin.json',
  'assets/FontManifest.json',
  // CanvasKit 同样是无哈希文件名；版本必须和 main.dart.js 对齐，
  // 否则升级 Flutter 后首屏可能白屏。
  'canvaskit/canvaskit.js',
  'canvaskit/canvaskit.wasm',
  'canvaskit/chromium/canvaskit.js',
  'canvaskit/chromium/canvaskit.wasm'
]);

// 两套 CanvasKit 都缓存（约 12.8MB）：Chromium 走 chromium/ 变体，
// Safari / Firefox 走通用版。
// 但只预缓存「本浏览器真会用到」的那一套：两套加起来约 13MB，首访时在后台
// 跟 main.dart.js、字体抢带宽，国内访问 GitHub Pages 会明显拖慢首屏。
// 另一套在换浏览器访问时会按需下载并顺手缓存（fetch 处理器会写缓存），
// 所以离线能力不受影响。
const IS_BLINK = navigator.vendor === 'Google Inc.' ||
  /(?:Edg|OPR|Chrome)\//.test(navigator.userAgent);
const CANVASKIT_VARIANT = IS_BLINK
  ? ['canvaskit/chromium/canvaskit.js', 'canvaskit/chromium/canvaskit.wasm']
  : ['canvaskit/canvaskit.js', 'canvaskit/canvaskit.wasm'];

const PRECACHE = [
  'index.html',
  'flutter_bootstrap.js',
  'flutter.js',
  'main.dart.js',
  // dart2js 延迟分包（设置 / 工具箱 / 剪贴板）不在此预热：
  // 默认只启用解密主链路，工具箱等模块未开启时绝不下载 1.8MB 分包。
  // 模块按需开启后由 loadLibrary() 触发首次请求，再经 staleWhileRevalidate 写缓存，
  // 之后离线可用；发布新版时也会后台校验更新，保证与 main.dart.js 同代。
  'manifest.json',
  'favicon.png',
  'decrypt_worker.js',
  'decrypt_worker_legacy.js',
  'decrypt_wasm.js',
  'wasm/decrypt_core.wasm',
  'fflate.min.js',
  'crypto-js.min.js',
  ...CANVASKIT_VARIANT,
  'icons/Icon-192.png',
  'icons/Icon-512.png',
  'icons/Icon-maskable-192.png',
  'icons/Icon-maskable-512.png',
  'assets/AssetManifest.bin',
  'assets/AssetManifest.bin.json',
  'assets/FontManifest.json',
  'assets/fonts/MaterialIcons-Regular.otf',
  // MiSans 子集（ASCII + 界面文案，两个字重合计约 560KB）
  'assets/assets/fonts/MiSans-Regular.ttf',
  'assets/assets/fonts/MiSans-Bold.ttf',
  // Twemoji 不再随启动字体清单加载，首帧后 FontLoader 才拉取；
  // 后台预热时补进离线缓存（通常直接命中 HTTP 缓存），断网也能显示 Emoji。
  'assets/assets/fonts/Twemoji-Regular.ttf',
  // 首屏 MiSans 子集分片（400/700 两字重，合计约 43KB）+ 引擎兜底 Roboto 的本地镜像
  'fonts/misans-firstscreen.woff2',
  'fonts/misans-firstscreen-bold.woff2',
  'fonts/fallback/roboto/v32/KFOmCnqEu92Fr1Me4GZLCzYlKw.woff2',
  'assets/fonts/fallback/Roboto-Regular.ttf',
  'assets/packages/cupertino_icons/assets/CupertinoIcons.ttf',
  'assets/shaders/ink_sparkle.frag',
  'assets/shaders/stretch_effect.frag',
  'assets/assets/tray_icon.ico',
  'assets/assets/tray_icon_mac.png'
];

// 去掉 scope 前缀，得到 PRECACHE 里那种相对路径；不在 scope 内返回 null。
function relPath(url) {
  if (!url.pathname.startsWith(SCOPE_PATH)) return null;
  return url.pathname.slice(SCOPE_PATH.length);
}

// ── 大文件分流（jsDelivr 镜像）──────────────────────────────────────────────
// 入口页留本站，main.dart.js / canvaskit / assets 改写到自己 Pages 仓库的
// jsDelivr 镜像（见 web/flutter_bootstrap.js 的 CDN_BASES）。这里把任意
// jsDelivr 节点上的仓库文件都归一化成同一套相对路径，与本站文件共用缓存策略；
// 具体用哪个节点由页面探测后通过消息告知，离线时无论页面走哪个节点都能命中缓存。
const CDN_REPO_PATH = '/gh/r-xj927/DecryptAndroidDemo@master/';
const META_CACHE = 'decrypt-meta';
// 跨域资源统一用这个「虚拟源」作缓存键：页面每次探测到的 jsDelivr 节点可能不同，
// 若按真实 URL 缓存会各存一份（重复下载、离线时换了节点就命中不了）。
const CDN_CACHE_ORIGIN = 'https://decrypt-cdn.local/';
const CDN_PATH_PREFIXES = ['assets/', 'canvaskit/', 'fonts/fallback/'];

function cdnCacheKey(rel) {
  return CDN_CACHE_ORIGIN + rel;
}

function isCdnHost(hostname) {
  return hostname === 'jsdelivr.b-cdn.net' || hostname.endsWith('.jsdelivr.net');
}

function isCdnPath(path) {
  return path === 'main.dart.js' ||
    (path.startsWith('main.dart.js_') && path.endsWith('.part.js')) ||
    CDN_PATH_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function validCdnBase(base) {
  if (typeof base !== 'string') return false;
  try {
    const u = new URL(base);
    return u.protocol === 'https:' && isCdnHost(u.hostname) && u.pathname === CDN_REPO_PATH;
  } catch (e) {
    return false;
  }
}

function cdnRelPath(url) {
  if (!isCdnHost(url.hostname)) return null;
  if (!url.pathname.startsWith(CDN_REPO_PATH)) return null;
  return url.pathname.slice(CDN_REPO_PATH.length);
}

function isOffline() {
  try {
    return self.navigator && self.navigator.onLine === false;
  } catch (e) {
    return false;
  }
}

// 导航请求统一落到 index.html 这个 key 上：地址栏可能带 ?query 或尾部斜杠差异，
// 用原始 request 当 key 会缓存出一堆重复条目。
function isNavigation(request) {
  return request.mode === 'navigate';
}

function cacheKeyFor(request, rel, isCdn) {
  if (isNavigation(request)) return new Request(asset('index.html'));
  // 跨域（CDN）资源用归一化虚拟键，与节点域名无关；本站资源用归一化路径
  if (isCdn && rel) return new Request(cdnCacheKey(rel));
  if (rel) return new Request(asset(rel));
  return new Request(request.url);
}

function lookup(cache, request, rel, isCdn) {
  let key = request;
  if (isNavigation(request)) key = asset('index.html');
  else if (isCdn && rel) key = cdnCacheKey(rel);
  return cache.match(key, { ignoreSearch: true });
}

// 本站 main.dart.js 的真实字节数，由 deploy-web.yml 在构建后注入。
// 未注入时为 null，跳过 CDN 同代校验。
const EXPECTED_MAIN_JS_SIZE = 3310064; // __EXPECTED_MAIN_JS_SIZE__

// jsDelivr ETag 形如 W/"326630-118e7b23c7e59220"，前一段为文件字节数的十六进制。
const etagSize = (etag) => {
  if (!etag) return null;
  const m = /"([0-9a-f]+)-[0-9a-f]+"/i.exec(etag);
  return m ? parseInt(m[1], 16) : null;
};

function store(event, cache, request, response, rel, isCdn) {
  if (!response || response.type === 'error') return;
  if (isCdn) {
    // CDN 响应：CORS 可读（type=cors, ok）或跨域脚本的 opaque（status=0）
    if (response.type !== 'opaque' && !response.ok) return;
    // 绝不把旧代 main.dart.js 写进离线缓存：否则它会和新版延迟分包错位，
    // 每次刷新都报「页面加载失败，请检查网络后重试」。
    // 只校验可读的 CORS CDN 响应；opaque（no-cors）与本站回落不在此列。
    if (rel === 'main.dart.js' && EXPECTED_MAIN_JS_SIZE != null &&
        response.type === 'cors' && response.url &&
        isCdnHost(new URL(response.url).hostname) &&
        etagSize(response.headers.get('etag')) !== EXPECTED_MAIN_JS_SIZE) {
      return;
    }
  } else if (!response.ok || response.type !== 'basic') {
    return;
  }
  let key;
  try {
    key = cacheKeyFor(request, rel, isCdn);
  } catch (e) {
    return;
  }
  const put = cache.put(key, response.clone()).catch(() => {});
  try {
    event.waitUntil(put);
  } catch (e) {
    // respondWith 已经 settle，waitUntil 会抛；放后台跑就行
  }
}

async function offlineFallback(cache, request) {
  if (isNavigation(request)) {
    const shell = await cache.match(asset('index.html'));
    if (shell) return shell;
  }
  return Response.error();
}

// 入口/同代文件：缓存立即返回（刷新秒开），后台向网络校验并更新缓存；
// 没有缓存时才等网络，断网回落到离线外壳。
// CDN 请求：jsDelivr 偶发 4xx/5xx（冷缓存回源失败、限流等）或断网时，
// 退回本站同路径资源（GitHub Pages 上也有完整产物，只是慢），保证页面不白屏。
async function fetchCdnWithFallback(request, rel) {
  try {
    const response = await fetch(request);
    if (response && (response.type === 'opaque' || response.ok)) return response;
  } catch (e) {
    // 网络/TLS 失败，走下方本站回落
  }
  if (!rel) return Response.error();
  try {
    return await fetch(asset(rel));
  } catch (e) {
    return Response.error();
  }
}

async function staleWhileRevalidate(event, request, cache, rel, isCdn) {
  const cached = await lookup(cache, request, rel, isCdn);
  const network = (isCdn
    ? fetchCdnWithFallback(request, rel)
    : fetch(request, { cache: 'no-cache' })).then((response) => {
    store(event, cache, request, response, rel, isCdn);
    return response;
  });
  network.catch(() => {});

  if (cached) return cached;
  try {
    return await network;
  } catch (e) {
    return offlineFallback(cache, request);
  }
}

// 其余静态资源：缓存优先 + 后台更新（下一次访问即最新）。
async function cacheFirst(event, request, cache, rel, isCdn) {
  const cached = await lookup(cache, request, rel, isCdn);
  const network = (isCdn
    ? fetchCdnWithFallback(request, rel)
    : fetch(request)).then((response) => {
    store(event, cache, request, response, rel, isCdn);
    return response;
  });
  network.catch(() => {});

  if (cached) return cached;
  try {
    return await network;
  } catch (e) {
    return offlineFallback(cache, request);
  }
}

// 延迟分包（main.dart.js_*.part.js）与 CDN 上的 main.dart.js 必须与
// 本站入口完全同代，否则 dart2js loadLibrary() 抛错，页面只剩
// 「页面加载失败，请检查网络后重试」。文件名不带内容哈希，jsDelivr 各子域
// 的 purge 并不同步（实测 testingcf/gcore 仍缓存旧版 main.dart.js），所以：
//   1) 用构建版本号 ?v=VERSION 做 cache-busting，绕过 CDN 旧缓存；
//   2) 网络优先，成功才写归一化缓存；CDN 失败立即回落本站同路径；
//   3) 断网/全失败再回落缓存，保证离线可用。
const NETWORK_FIRST_CDN = new Set(['main.dart.js']);

async function fetchNetworkFirst(event, request, cache, rel, isCdn) {
  const tryFetch = async (url, mode, credentials) => {
    try {
      const res = await fetch(new Request(url, {
        mode: mode,
        credentials: credentials,
        cache: 'no-cache',
      }));
      if (res && (res.type === 'opaque' || res.ok)) return res;
    } catch (e) {
      // 继续回落
    }
    return null;
  };

  // CDN 统一用 cors + omit：jsDelivr 只返回 Access-Control-Allow-Origin: *，
  // 若沿用页面 <script>/import() 请求的 credentials: 'include'，浏览器会因
  // CORS 规则直接拒绝响应；用 omit 既消除该报错，又能读到状态码与 ETag，
  // CDN 403/旧包时可靠回落本站。
  const mode = isCdn ? 'cors' : request.mode;
  const credentials = mode === 'cors' ? 'omit' : request.credentials;
  const busted = new URL(request.url);
  busted.searchParams.set('v', VERSION);
  let res = await tryFetch(busted.toString(), mode, credentials);
  // CDN 若在这一刻吐出旧代主包，直接丢弃并回落本站，绝不交给页面执行。
  if (rel === 'main.dart.js' && EXPECTED_MAIN_JS_SIZE != null && res &&
      res.type === 'cors' && res.url &&
      etagSize(res.headers.get('etag')) !== EXPECTED_MAIN_JS_SIZE) {
    res = null;
  }
  if (!res && isCdn && rel) {
    const fallback = new URL(asset(rel));
    fallback.searchParams.set('v', VERSION);
    res = await tryFetch(fallback.toString(), mode, credentials);
  }
  if (res) {
    // 写缓存时用原始 request（不含 ?v=），续期同一份归一化缓存
    store(event, cache, request, res, rel, isCdn);
    return res;
  }
  const cached = await lookup(cache, request, rel, isCdn);
  return cached || offlineFallback(cache, request);
}

self.addEventListener('install', (event) => {
  // 不在 install 里串行下载 5MB 清单：页面关闭/切后台会中断安装，
  // 导致 SW 一直装不上、每次刷新都全量联网。立即装好接管，预热放后台。
  event.waitUntil(self.skipWaiting());
});

// 把上一代缓存里已有的资源搬到新缓存，避免发布新版本后首次刷新
// 因为新缓存是空的而重新下载整套资源（入口文件之后会在后台校验更新）。
async function migrateLegacyCaches(cache) {
  let keys = [];
  try {
    keys = await caches.keys();
  } catch (e) {
    return;
  }
  const oldKeys = keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME);
  for (const name of oldKeys) {
    try {
      const old = await caches.open(name);
      const entries = await old.keys();
      for (const req of entries) {
        try {
          // 延迟分包不带内容哈希，旧版分包与新 main.dart.js 不兼容
          //（dart2js loadLibrary 会直接抛错），绝不能从上一代缓存迁移。
          if (/\.part\.js$/.test(req.url)) continue;
          if (await cache.match(req, { ignoreSearch: true })) continue;
          const res = await old.match(req, { ignoreSearch: true });
          if (res) await cache.put(req, res);
        } catch (e) {
          // 单条资源迁移失败不影响其余条目
        }
      }
    } catch (e) {
      // 旧缓存打不开就跳过
    }
  }
  await Promise.all(oldKeys.map((name) => caches.delete(name).catch(() => false)));
}

self.addEventListener('activate', (event) => {
  if (IS_DEV) {
    event.waitUntil((async () => {
      const keys = await caches.keys();
      await Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX))
        .map((key) => caches.delete(key)));
      await self.registration.unregister();
      await self.clients.claim();
    })());
    return;
  }
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // 先接管页面，再迁移旧缓存，尽量缩短空白期
    await self.clients.claim();
    await migrateLegacyCaches(cache);
  })());
});

let cdnBase = null;
let warmPromise = null;
let warmFor = null;

// 页面探测到的 jsDelivr 节点记在独立小缓存里，SW 重启后预热仍知道去哪个节点拉资源
async function loadCdnBase() {
  if (cdnBase) return cdnBase;
  try {
    const meta = await caches.open(META_CACHE);
    const res = await meta.match(asset('cdn_base'));
    if (res) {
      const text = (await res.text()).trim();
      if (validCdnBase(text)) cdnBase = text;
    }
  } catch (e) {
    // 读不到就按本站地址预热
  }
  return cdnBase;
}

async function applyCdnBase(base) {
  if (!validCdnBase(base)) return;
  cdnBase = base;
  try {
    const meta = await caches.open(META_CACHE);
    await meta.put(asset('cdn_base'), new Response(base));
  } catch (e) {
    // 写失败不影响本次运行
  }
}

function warmUrl(path) {
  return cdnBase && isCdnPath(path) ? cdnBase + path : asset(path);
}

// 首帧后在后台把清单资源放进缓存；fetch 用默认 cache 模式，
// 能直接复用浏览器 HTTP 缓存（刚下载过的资源不会重复走网络）。
async function runWarm() {
  const cache = await caches.open(CACHE_NAME);
  // 分流后旧缓存里还存在同源的 main.dart.js / canvaskit / assets，已不再被请求，
  // 删掉省出浏览器缓存配额（保留 index/bootstrap/decrypt_worker 等同源文件）
  if (cdnBase) {
    try {
      const keys = await cache.keys();
      for (const req of keys) {
        try {
          const u = new URL(req.url);
          if (u.origin !== self.location.origin) continue;
          const rel = relPath(u);
          if (rel && isCdnPath(rel)) await cache.delete(req);
        } catch (e) {
          // 单条清理失败忽略
        }
      }
    } catch (e) {
      // 枚举失败忽略
    }
  }
  const queue = PRECACHE.slice();
  const takeNext = () => queue.shift();
  const worker = async () => {
    while (true) {
      const path = takeNext();
      if (path === undefined) return;
      const url = warmUrl(path);
      const cacheKey = cdnBase && isCdnPath(path) ? cdnCacheKey(path) : url;
      try {
        if (await cache.match(cacheKey, { ignoreSearch: true })) continue;
        const res = await fetch(url);
        if (res && res.ok && (res.type === 'basic' || res.type === 'cors')) {
          await cache.put(new Request(cacheKey), res);
        }
      } catch (e) {
        // 单个资源缺失或断网都忽略，按需回源失败即可
      }
    }
  };
  // 3 路并发：比串行快，又不会像 30 路并发那样打满移动端连接
  await Promise.all([worker(), worker(), worker()]);
}

function warmCache() {
  return (async () => {
    await loadCdnBase();
    const key = cdnBase || 'local';
    if (warmPromise && warmFor === key) return warmPromise;
    warmFor = key;
    warmPromise = runWarm().catch(() => {});
    return warmPromise;
  })();
}

self.addEventListener('fetch', (event) => {
  if (IS_DEV) return; // dev server：完全不接管请求
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const cdnRel = sameOrigin ? null : cdnRelPath(url);
  if (!sameOrigin && cdnRel === null) return;
  // 安装包按需下载，绝不进离线缓存（否则白白吃掉 34MB 配额）
  if (sameOrigin && url.pathname.indexOf('/downloads/') !== -1) return;

  const rel = sameOrigin ? relPath(url) : cdnRel;
  const isCdn = !sameOrigin;

  event.respondWith((async () => {
    // version.json 永不进缓存：它是判断「线上有没有新版本」的唯一依据，
    // 一旦被缓存就再也看不出新旧了。CDN 上的 version.json 只被启动探测用，
    // 失败必须如实抛错（不能伪造 {}），否则探测会误判节点可用。
    if (rel === 'version.json') {
      if (isCdn) return fetch(request, { cache: 'no-store' });
      try {
        return await fetch(request, { cache: 'no-store' });
      } catch (e) {
        return new Response('{}', {
          headers: { 'content-type': 'application/json' }
        });
      }
    }

    const cache = await caches.open(CACHE_NAME);
    // 延迟分包（main.dart.js_1.part.js 等）与 CDN 主包必须同代，走带版本号的
    // 「网络优先 + 本站回落 + 缓存兜底」；CDN 主包也走同一条链路，避免旧包
    // 被缓存优先返回、与新版分包错位。
    const isDeferredPart = rel !== null &&
        rel.startsWith('main.dart.js_') &&
        rel.endsWith('.part.js');
    if (isDeferredPart || (isCdn && rel !== null && NETWORK_FIRST_CDN.has(rel))) {
      return fetchNetworkFirst(event, request, cache, rel, isCdn);
    }
    if (isNavigation(request) ||
        (rel !== null && STALE_WHILE_REVALIDATE.has(rel))) {
      return staleWhileRevalidate(event, request, cache, rel, isCdn);
    }
    return cacheFirst(event, request, cache, rel, isCdn);
  })());
});

// 页面可查询「离线资源是否就绪」（预留给低调的状态标记，不弹窗打扰）
self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && typeof data === 'object' && data.type === 'DECRYPT_WARM_CACHE') {
    event.waitUntil((async () => {
      if (data.cdnBase) await applyCdnBase(data.cdnBase);
      await warmCache();
    })());
    return;
  }
  if (data === 'DECRYPT_WARM_CACHE') {
    event.waitUntil(warmCache());
    return;
  }
  if (data !== 'DECRYPT_OFFLINE_READY') return;
  event.waitUntil(caches.open(CACHE_NAME)
    .then((cache) => cache.keys())
    .then((keys) => {
      if (event.source) {
        event.source.postMessage({
          type: 'DECRYPT_OFFLINE_READY',
          count: keys.length
        });
      }
    }));
});
