// web/flutter_bootstrap.js
// 自定义 Flutter Web 启动模板：flutter build web 会替换下面的 {{...}} 占位符。
//
// 为什么自己注册 Service Worker：
//   Flutter 3.29 起 `_flutter.loader.load({ serviceWorkerSettings })` 已弃用
//   （flutter/flutter#156910），未来版本会直接移除，控制台会报
//   "Loading the service worker using Flutter bootstrap is deprecated"。
//   所以 loader 现在只负责拉起引擎，PWA 缓存交给下面这段自己注册。
//   默认生成的 flutter_service_worker.js 从 3.47 起只做「自我注销」、不缓存
//   任何资源，装了 PWA 断网也打不开，本来也不该用。
//
// 注意 1：同 scope 只能有一个 Service Worker，index.html 里不要再 register。
// 注意 2："1128224864" /* Flutter's service worker is deprecated and will be removed in a future Flutter release. */ 替换结果是「带引号的字符串 + 行尾注释」，
//          只能当表达式使用，不能嵌进字符串字面量里（会生成非法 JS）。
// 注意 3：flutter run -d chrome 跑的是 DDC 模块，走的不是 main.dart.js，
//          预缓存清单会全部 404 且拦截会干扰热重载，因此 dev server 不注册 SW。
(()=>{var T=()=>WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,95,1,120,0]))&&WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))&&!WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,2,23,1,14,119,97,115,109,58,106,115,45,115,116,114,105,110,103,4,99,97,115,116,0,0]),{builtins:["js-string"]})&&WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,13,1,11,0,2,64,31,64,1,2,0,11,11,11]));var _={blink:!0,gecko:!1,webkit:!1,unknown:!1},F=()=>navigator.vendor==="Google Inc."||navigator.userAgent.includes("Edg/")?"blink":navigator.vendor==="Apple Computer, Inc."?"webkit":navigator.vendor===""&&navigator.userAgent.includes("Firefox")?"gecko":"unknown",C=F(),K=()=>typeof ImageDecoder>"u"?!1:C==="blink",B=()=>typeof Intl.v8BreakIterator<"u"&&typeof Intl.Segmenter<"u",D=()=>typeof window.TextCluster<"u",$=()=>{let n=navigator.userAgent.match(/firefox\/(\d+)/i);return n?parseInt(n[1],10):-1},O=()=>C==="gecko"&&$()<147?!1:window._flutter?.supportsDart2Wasm??T(),M=()=>{let n=document.createElement("canvas");return n.width=1,n.height=1,n.getContext("webgl2")!=null?2:n.getContext("webgl")!=null?1:-1},H=()=>window.chrome&&chrome.runtime&&chrome.runtime.id,g={browserEngine:C,hasImageCodecs:K(),hasChromiumBreakIterators:B(),hasTextCluster:D(),get supportsDart2Wasm(){return O()},crossOriginIsolated:window.crossOriginIsolated,webGLVersion:M(),isChromeExtension:H()};function w(...n){return new URL(E(...n),document.baseURI).toString()}function E(...n){return n.filter(e=>!!e).map((e,s)=>s===0?I(e):z(I(e))).filter(e=>e.length).join("/")}function z(n){let e=0;for(;e<n.length&&n.charAt(e)==="/";)e++;return n.substring(e)}function I(n){let e=n.length;for(;e>0&&n.charAt(e-1)==="/";)e--;return n.substring(0,e)}function U(n,e){return n.canvasKitBaseUrl?n.canvasKitBaseUrl:e.engineRevision&&!e.useLocalCanvasKit?E("https://www.gstatic.com/flutter-canvaskit",e.engineRevision):"canvaskit"}var y=class{constructor(){this._scriptLoaded=!1}setTrustedTypesPolicy(e){this._ttPolicy=e}async loadEntrypoint(e){let{entrypointUrl:s=w("main.dart.js"),onEntrypointLoaded:r,nonce:t}=e||{};return this._loadJSEntrypoint(s,r,t)}async load(e,s,r,t,i){i??=d=>{d.initializeEngine(r).then(u=>u.runApp())};let{entrypointBaseUrl:a}=r,{entryPointBaseUrl:l}=r;if(!a&&l&&(console.warn("[deprecated] `entryPointBaseUrl` is deprecated and will be removed in a future release. Use `entrypointBaseUrl` instead."),a=l),e.compileTarget==="dart2wasm")return this._loadWasmEntrypoint(e,s,a,i,r?.wasmDeferredModulesLoader);{let d=e.mainJsPath??"main.dart.js",u=w(a,d);return this._loadJSEntrypoint(u,i,t)}}didCreateEngineInitializer(e){typeof this._didCreateEngineInitializerResolve=="function"&&(this._didCreateEngineInitializerResolve(e),this._didCreateEngineInitializerResolve=null,delete _flutter.loader.didCreateEngineInitializer),typeof this._onEntrypointLoaded=="function"&&this._onEntrypointLoaded(e)}_loadJSEntrypoint(e,s,r){let t=typeof s=="function";if(!this._scriptLoaded){this._scriptLoaded=!0;let i=this._createScriptTag(e,r);if(t)console.debug("Injecting <script> tag. Using callback."),this._onEntrypointLoaded=s,document.head.append(i);else return new Promise((a,l)=>{console.debug("Injecting <script> tag. Using Promises. Use the callback approach instead!"),this._didCreateEngineInitializerResolve=a,i.addEventListener("error",l),document.head.append(i)})}}async _loadWasmEntrypoint(e,s,r,t,i){if(!this._scriptLoaded){this._scriptLoaded=!0,this._onEntrypointLoaded=t;let{mainWasmPath:a,jsSupportRuntimePath:l}=e,d=w(r,a),u=w(r,l);this._ttPolicy!=null&&(u=this._ttPolicy.createScriptURL(u));let p=(await import(u)).compileStreaming(fetch(d)),o;e.renderer==="skwasm"?o=(async()=>{let h=await s.skwasm;return window._flutter_skwasmInstance=h,{skwasm:h.wasmExports,skwasmWrapper:h,ffi:{memory:h.wasmMemory}}})():o=Promise.resolve({});let f=await p,v=(h,R)=>Promise.all(h.map(L=>fetch(w(r,L)).then(j=>R(L,j))));await(await f.instantiate(await o,{loadDeferredModules:i||v})).invokeMain()}}_createScriptTag(e,s){let r=document.createElement("script");r.type="application/javascript",s&&(r.nonce=s);let t=e;return this._ttPolicy!=null&&(t=this._ttPolicy.createScriptURL(e)),r.src=t,r}};async function P(n,e,s){if(e<0)return n;let r,t=new Promise((i,a)=>{r=setTimeout(()=>{a(new Error(`${s} took more than ${e}ms to resolve. Moving on.`,{cause:P}))},e)});return Promise.race([n,t]).finally(()=>{clearTimeout(r)})}var b=class{setTrustedTypesPolicy(e){this._ttPolicy=e}loadServiceWorker(e){if(!e||!("serviceWorker"in navigator))return Promise.resolve();let s=()=>{console.warn(`Loading the service worker using Flutter bootstrap is deprecated and will stop working in a future release.
For more details, see: https://github.com/flutter/flutter/issues/156910`)},r=()=>{let{serviceWorkerVersion:t,serviceWorkerUrl:i=w(`flutter_service_worker.js?v=${t}`),timeoutMillis:a=4e3}=e,l=i;this._ttPolicy!=null&&(l=this._ttPolicy.createScriptURL(l));let d=navigator.serviceWorker.register(l).then(u=>this._getNewServiceWorker(u,t)).then(this._waitForServiceWorkerActivation);return P(d,a,"prepareServiceWorker")};return e.serviceWorkerUrl!=null?(s(),r()):navigator.serviceWorker.getRegistration().then(t=>t?r():Promise.resolve())}async _getNewServiceWorker(e,s){if(!e.active&&(e.installing||e.waiting))return console.debug("Installing/Activating first service worker."),e.installing||e.waiting;if(e.active.scriptURL.endsWith(s))return console.debug("Loading from existing service worker."),e.active;{let r=await e.update();return console.debug("Updating service worker."),r.installing||r.waiting||r.active}}async _waitForServiceWorkerActivation(e){if(!e||e.state==="activated")if(e){console.debug("Service worker already active.");return}else throw new Error("Cannot activate a null service worker!");return new Promise((s,r)=>{e.addEventListener("statechange",()=>{e.state==="activated"&&(console.debug("Activated new service worker."),s())})})}};var k=class{constructor(e,s="flutter-js"){let r=e||[/\.js$/,/\.mjs$/];window.trustedTypes&&(this.policy=trustedTypes.createPolicy(s,{createScriptURL:function(t){if(t.startsWith("blob:"))return t;let i=new URL(t,window.location),a=i.pathname.split("/").pop();if(r.some(d=>d.test(a)))return i.toString();console.error("URL rejected by TrustedTypes policy",s,":",t,"(download prevented)")}}))}};var S=(n,e)=>{let s=window._flutter?.buildConfig?.wasmHashes,r=s?.[e];if(!r&&e?.includes("/")){let c=e.split("/").pop();r=s?.[c]}let t=!!navigator.crossOriginStorage?.getFileHandle;t&&console.log("Cross-Origin Storage is supported. See https://wicg.github.io/cross-origin-storage/ for more details.");let i={headers:{"Content-Type":"application/wasm"}},a=async c=>{let p={algorithm:"SHA-256",value:c};try{let f=await(await navigator.crossOriginStorage.getFileHandle(p)).getFile();return new Response(f.stream(),i)}catch(o){o&&o.name!=="NotFoundError"&&o.name!=="NotAllowedError"&&console.warn("Unexpected error during retrieval of "+e+" (hash: "+c+").",o)}},l=(c,p)=>{let o={algorithm:"SHA-256",value:c};(async()=>{try{let v=await(await navigator.crossOriginStorage.getFileHandle(o,{create:!0,origins:"*"})).createWritable();await p.pipeTo(v)}catch(f){p.cancel().catch(()=>{}),console.warn(`Error storing ${e} (hash: ${c}):`,f)}})()},d=async()=>{if(t&&r){let p=await a(r);if(p)return p}let c=await fetch(n);if(t&&r&&c.ok&&c.body){let[p,o]=c.body.tee();return l(r,o),new Response(p,i)}return c},u=WebAssembly.compileStreaming(d());return(c,p)=>((async()=>{let o=await u,f=await WebAssembly.instantiate(o,c);p(f,o)})(),{})};var A=(n,e,s,r)=>(window.flutterCanvasKitLoaded=(async()=>{if(window.flutterCanvasKit)return window.flutterCanvasKit;let t=s.hasChromiumBreakIterators&&s.hasImageCodecs;if(!t&&e.canvasKitVariant=="chromium")throw"Chromium CanvasKit variant specifically requested, but unsupported in this browser";let i=t&&e.canvasKitVariant!=="full",a=i&&e.preferWebParagraph&&s.hasTextCluster,l=r;a?l=w(l,"webparagraph"):i&&(l=w(l,"chromium"));let d=w(l,"canvaskit.js");n.flutterTT.policy&&(d=n.flutterTT.policy.createScriptURL(d));let u="canvaskit.wasm";a?u="webparagraph/canvaskit.wasm":i&&(u="chromium/canvaskit.wasm");let c=S(w(l,"canvaskit.wasm"),u),p=await import(d);return window.flutterCanvasKit=await p.default({instantiateWasm:c}),window.flutterCanvasKit})(),window.flutterCanvasKitLoaded);var x=async(n,e,s,r)=>{let t=!s.hasImageCodecs||!s.hasChromiumBreakIterators;t&&e.enableWimp&&console.error("Flutter Web: wimp_heavy is required but it hasn't been implemented yet.");let i=t?"skwasm_heavy":e.enableWimp?"wimp":"skwasm",a=w(r,`${i}.js`),l=a;n.flutterTT.policy&&(l=n.flutterTT.policy.createScriptURL(l));let d=S(w(r,`${i}.wasm`),`${i}.wasm`),u=await import(l);return!s.crossOriginIsolated&&!e.forceSingleThreadedSkwasm&&!e.suppressMultithreadingWarning&&console.warn(`Flutter Web: Skwasm uses multi-threading and web workers for better performance, but your page needs to be cross-origin isolated to support multi-threading. Skwasm will run in single-threaded mode.
To enable multithreading, serve your app with these HTTP response headers:
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
See https://web.dev/articles/coop-coep for guidance.
To silence this warning, set \`suppressMultithreadingWarning: true\` in your Flutter configuration.`),await u.default({skwasmSingleThreaded:!s.crossOriginIsolated||s.isChromeExtension||e.forceSingleThreadedSkwasm,instantiateWasm:d,locateFile:(c,p)=>c.endsWith(".ww.js")?URL.createObjectURL(new Blob([`
"use strict";

let eventListener;
eventListener = (message) => {
    const pendingMessages = [];
    const data = message.data;
    data["instantiateWasm"] = (info,receiveInstance) => {
        const instance = new WebAssembly.Instance(data["wasm"], info);
        return receiveInstance(instance, data["wasm"])
    };
    import(data.js).then(async (skwasm) => {
        await skwasm.default(data);

        removeEventListener("message", eventListener);
        for (const message of pendingMessages) {
            dispatchEvent(message);
        }
    });
    removeEventListener("message", eventListener);
    eventListener = (message) => {

        pendingMessages.push(message);
    };

    addEventListener("message", eventListener);
};
addEventListener("message", eventListener);
`],{type:"application/javascript"})):w(r,c),mainScriptUrlOrBlob:a})};var W=class{async loadEntrypoint(e){let{serviceWorker:s,...r}=e||{},t=new k,i=new b;i.setTrustedTypesPolicy(t.policy),await i.loadServiceWorker(s).catch(l=>{console.warn("Exception while loading service worker:",l)});let a=new y;return a.setTrustedTypesPolicy(t.policy),this.didCreateEngineInitializer=a.didCreateEngineInitializer.bind(a),a.loadEntrypoint(r)}async load({serviceWorkerSettings:e,onEntrypointLoaded:s,nonce:r,config:t}={}){t??={};let i=_flutter.buildConfig;if(!i)throw"FlutterLoader.load requires _flutter.buildConfig to be set";let a=g.supportsDart2Wasm,l=t.wasmAllowList?.[g.browserEngine]??_[g.browserEngine],d=m=>{switch(m){case"skwasm":return a?g.webGLVersion>0?null:"Skwasm requires WebGL support; this browser does not provide it.":"Skwasm requires WebAssembly features (WasmGC, SIMD, js-string builtins, try_table) that this browser does not support.";default:return null}},u=m=>{if(m.compileTarget==="dart2wasm"){if(!a)return"dart2wasm requires WebAssembly features (WasmGC, SIMD, js-string builtins, try_table) that this browser does not support.";if(!l)return t.wasmAllowList?.[g.browserEngine]===!1?`WebAssembly is disabled by your wasmAllowList configuration for browser engine "${g.browserEngine}".`:`WebAssembly is disabled by default for browser engine "${g.browserEngine}".`}return t.renderer&&t.renderer!=m.renderer?`The application is configured to use the "${t.renderer}" renderer; this build targets "${m.renderer}".`:d(m.renderer)},c,p=[];for(let m of i.builds){let h=u(m);if(h===null){c=m;break}p.push({candidate:m,reason:h})}if(t.verboseBuildSelection)for(let m of p)console.warn(`Flutter Web: build ${m.candidate.compileTarget}/${m.candidate.renderer} was skipped: ${m.reason}`);if(!c)throw console.warn("Flutter Web: no compatible build found for this browser."+(t.verboseBuildSelection?"":" Set `verboseBuildSelection: true` in your Flutter configuration to see why each candidate was rejected.")),new Error("FlutterLoader could not find a build compatible with configuration and environment.");let o={};o.flutterTT=new k,e&&(o.serviceWorkerLoader=new b,o.serviceWorkerLoader.setTrustedTypesPolicy(o.flutterTT.policy),await o.serviceWorkerLoader.loadServiceWorker(e).catch(m=>{console.warn("Exception while loading service worker:",m)}));let f=U(t,i);c.renderer==="canvaskit"?o.canvasKit=A(o,t,g,f):c.renderer==="skwasm"&&(o.skwasm=x(o,t,g,f));let v=new y;return v.setTrustedTypesPolicy(o.flutterTT.policy),this.didCreateEngineInitializer=v.didCreateEngineInitializer.bind(v),v.load(c,o,t,r,s)}};window._flutter||(window._flutter={});window._flutter.loader||(window._flutter.loader=new W);})();
//# sourceMappingURL=flutter.js.map

if (!window._flutter) {
  window._flutter = {};
}
_flutter.buildConfig = {"engineRevision":"371f77202a73e8dff57a8b3bff75bca55c090aee","wasmHashes":{"chromium/canvaskit.wasm":"e269e717aad848981ed07db8573b4f7923ccd557d2e696f2944f541f4ff3df9f","webparagraph/canvaskit.wasm":"01f0337c620a2afe20b92578ab5ec8db8e5bb6eccdef751d30bac9d1d683988e","skwasm.wasm":"8cc8a3a92f5b3b82d3981b068f883cb76fc97b2fe50c0eb12b43515200460841","skwasm_heavy.wasm":"0827476759917a5c67cb54fdb7c625bba341fccfe7508258dfdce78f18ea905e","wimp.wasm":"f2850c8522fd07ea4406f698f85488aa6b0541cbf9a25e853a241e78ab8c8d1e","canvaskit.wasm":"f3c2ff164f324217ebe1d84900110e425c0195fc63f34e8b58de842a047e0c1c"},"builds":[{"compileTarget":"dart2js","renderer":"canvaskit","mainJsPath":"main.dart.js"},{}],"useLocalCanvasKit":true};

(function () {
  const swVersion = "1128224864" /* Flutter's service worker is deprecated and will be removed in a future Flutter release. */;
  const isDev = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  // ── 大文件分流到 jsDelivr（GitHub Pages 国内直连被限速到几十 KB/s）──────────
  // 入口页（index.html / flutter_bootstrap.js，合计约 20KB）仍留在本站，
  // main.dart.js、canvaskit.wasm、assets/ 等大文件改写到自己公开 Pages 仓库的
  // jsDelivr 镜像（jsDelivr 自动回源 GitHub，无需额外上传）。
  // 每次加载并发探测几个 jsDelivr 节点，取最先响应的；全部不可达（被墙/断网）
  // 或本地开发时自动退回本站地址，不会白屏。镜像列表与 sw.js 的 CDN_REPO_PATH
  // 对应，改仓库名/分支时两边要同步。
  const CDN_BASES = [
    'https://testingcf.jsdelivr.net/gh/r-xj927/DecryptAndroidDemo@master/',
    'https://gcore.jsdelivr.net/gh/r-xj927/DecryptAndroidDemo@master/',
    'https://fastly.jsdelivr.net/gh/r-xj927/DecryptAndroidDemo@master/',
    'https://originfastly.jsdelivr.net/gh/r-xj927/DecryptAndroidDemo@master/'
  ];
  // 本站 main.dart.js 的真实字节数，由 deploy-web.yml 在构建后注入。
  // 未注入（本地开发）时为 null，跳过同代校验。
  const EXPECTED_MAIN_JS_SIZE = 3303793; // __EXPECTED_MAIN_JS_SIZE__

  // jsDelivr 的 ETag 形如 W/"326630-118e7b23c7e59220"，前一段是文件字节数的十六进制；
  // 用它判断 CDN 上的 main.dart.js 是否与本站当次构建同代（jsDelivr 的
  // purge 经常只同步部分子域，version.json 返回 200 并不代表主包已更新）。
  const etagSize = (etag) => {
    if (!etag) return null;
    const m = /"([0-9a-f]+)-[0-9a-f]+"/i.exec(etag);
    return m ? parseInt(m[1], 16) : null;
  };

  let pickedCdnBase = null;
  const probeCdn = () => new Promise((resolve) => {
    let settled = false;
    const finish = (base) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(base);
    };
    // 5 秒内没有任何「同代」节点通过校验就退回本站，不让探测拖慢启动
    const timer = setTimeout(() => finish(null), 5000);
    for (const base of CDN_BASES) {
      const stamp = Date.now();
      const mainUrl = new URL('main.dart.js?probe=' + stamp, base).toString();
      const partUrl = new URL('main.dart.js_1.part.js?probe=' + stamp, base).toString();
      const head = (url) => fetch(url, {
        method: 'HEAD',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
      });
      // 主包同代 + 延迟分包可读，两者都通过才选这个节点：
      // 实测 originfastly 主包已同步，但分包却返回 403 / TLS 失败。
      Promise.all([head(mainUrl), head(partUrl)])
        .then(([mainRes, partRes]) => {
          if (!mainRes.ok || !partRes.ok) return null;
          if (EXPECTED_MAIN_JS_SIZE == null) return base;
          return etagSize(mainRes.headers.get('etag')) === EXPECTED_MAIN_JS_SIZE ? base : null;
        })
        .then((ok) => { if (ok) finish(ok); })
        .catch(() => {});
    }
  });
  // CanvasKit 启动时会强制下载一份 Roboto 作为兜底字形，URL 由引擎的
  // fontFallbackBaseUrl（默认 https://fonts.gstatic.com/s/）+ 固定路径拼成。
  // 这里改指向随包落地的本地镜像 web/fonts/fallback/，彻底不出网；
  // 目录结构按引擎拼接的 `roboto/v32/xxx.woff2` 原样摆放。
  const localConfig = {
    fontFallbackBaseUrl: new URL('fonts/fallback/', document.baseURI).toString()
  };
  const cdnConfig = (base) => ({
    entrypointBaseUrl: base,
    canvasKitBaseUrl: new URL('canvaskit/', base).toString(),
    // 引擎取资源时按 assetBase + 'assets/' + 资源key 拼接，所以这里给仓库根
    assetBase: base,
    fontFallbackBaseUrl: new URL('fonts/fallback/', base).toString()
  });

  // 记住上次选中的节点：离线或探测全超时（弱网）时沿用，配合 SW 里按虚拟键
  // 缓存的资源，断网也能从缓存启动，而不是退回迟迟拿不到的本站地址。
  const CDN_STORE_KEY = 'decrypt_cdn_base_v1';
  const loadStoredCdn = () => {
    try {
      const saved = window.localStorage.getItem(CDN_STORE_KEY);
      return CDN_BASES.indexOf(saved) !== -1 ? saved : null;
    } catch (e) {
      return null;
    }
  };
  const saveCdn = (base) => {
    try {
      window.localStorage.setItem(CDN_STORE_KEY, base);
    } catch (e) {
      // 隐私模式写不了就算了
    }
  };

  (async () => {
    let config = localConfig;
    if (!isDev) {
      if (navigator.onLine === false) {
        // 真离线：沿用上次选中的节点，配合 SW 归一化缓存启动
        pickedCdnBase = loadStoredCdn();
      } else {
        pickedCdnBase = await probeCdn();
        if (pickedCdnBase) {
          saveCdn(pickedCdnBase);
        }
        // 探测不到同代节点时不要用 loadStoredCdn() 兜底：上次记下的节点
        // 可能仍缓存着旧版 main.dart.js，会和新版分包错位导致加载失败；
        // 直接回本站（权威源，配合 SW 缓存仍可离线使用）。
      }
      if (pickedCdnBase) config = cdnConfig(pickedCdnBase);
    }
    _flutter.loader.load({ config });
  })();

  if (isDev || !('serviceWorker' in navigator)) return;

  // 页面本来就在 SW 接管下吗？首次访问（没 controller）不触发重载，
  // 否则新装好的 SW claim 页面时会白闪一次。
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  // 通知 SW 在后台预热离线缓存，并告知本次选中的 CDN 节点（没有则为 null，SW 按本站地址预热）
  const warmMessage = () => ({ type: 'DECRYPT_WARM_CACHE', cdnBase: pickedCdnBase });

  // 新版 SW 接管时，如果它和「当前页面构建」不是同一代，说明用户看到的是
  // 缓存里的旧页面，自动重载一次让新版立即生效（页面本来就是新的则不重载，
  // 避免每次发布都多刷一遍）。
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const newController = navigator.serviceWorker.controller;
    // 新版 SW 接管后让它后台预热缓存（activate 已迁移旧缓存，这里补齐差异项）
    if (newController) {
      try {
        newController.postMessage(warmMessage());
      } catch (e) {
        // 忽略
      }
    }
    if (!hadController || reloading) return;
    const controller = newController;
    if (!controller) return;
    let activeVersion = null;
    try {
      activeVersion = new URL(controller.scriptURL).searchParams.get('v');
    } catch (e) {
      activeVersion = null;
    }
    if (!activeVersion || activeVersion === String(swVersion)) return;

    reloading = true;
    try {
      // 防呆：同一会话最多自动重载 2 次，避免极端情况下反复刷新
      const key = 'decrypt_sw_reloads';
      const count = Number(window.sessionStorage.getItem(key) || '0');
      if (count >= 2) return;
      window.sessionStorage.setItem(key, String(count + 1));
    } catch (e) {
      // 隐私模式下 sessionStorage 可能不可用，直接重载
    }
    window.location.reload();
  });

  // 用绝对 URL 注册，避免 <base href> 子路径下解析错位置；
  // ?v= 让 sw.js 拿到构建版本号，activate 时清掉旧缓存。
  // updateViaCache: 'none' 让浏览器检查更新时绕过 HTTP 缓存
  // （GitHub Pages 给所有文件 max-age=600，不绕过就得等 10 分钟）。
  const register = () => {
    const swUrl = new URL('sw.js?v=' + encodeURIComponent(swVersion), document.baseURI).toString();
    navigator.serviceWorker.register(swUrl, { updateViaCache: 'none' }).then((registration) => {
      const checkUpdate = () => {
        try {
          // registration.update() 在断网时返回 rejected Promise（iOS Safari 会报
          // Unhandled Promise Rejection），这里接住，静默等下次联网再查
          const pending = registration.update();
          if (pending && typeof pending.catch === 'function') pending.catch(() => {});
        } catch (e) {
          // 断网或浏览器不支持时静默失败，下次再说
        }
      };
      checkUpdate();
      // SW 激活后通知它在后台预热离线缓存（复用浏览器 HTTP 缓存，不抢首屏带宽）
      navigator.serviceWorker.ready.then(() => {
        try {
          const worker = registration.active || navigator.serviceWorker.controller;
          if (worker) worker.postMessage(warmMessage());
        } catch (e) {
          // 忽略
        }
      }).catch(() => {});
      // iOS Safari 不会主动查更新；切后台再回来是最常见的场景，
      // 这里每次回到前台补一次检查。
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkUpdate();
      });
    }).catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  };
  // 等 Flutter 首帧出来、浏览器空闲后再注册 SW：
  // 首次安装 SW 会把 main.dart.js / CanvasKit wasm / 字库等 ~5MB(gzip) 全部
  // 预缓存一遍；如果和首屏同时下载，移动网络（尤其 iOS Safari）会把首屏拖到
  // 几十秒甚至看起来一直打不开。等首帧出来用户能操作后，再后台空闲缓存不迟。
  const startWhenIdle = (fn) => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(fn, { timeout: 4000 });
    } else {
      window.setTimeout(fn, 1500);
    }
  };
  const scheduleRegister = () => {
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      startWhenIdle(() => {
        try {
          register();
        } catch (e) {
          console.warn('Service worker registration failed:', e);
        }
      });
    };
    if (window.__decryptFlutterFirstFrame) {
      start();
    } else {
      window.addEventListener('flutter-first-frame', () => {
        window.__decryptFlutterFirstFrame = true;
        start();
      }, { once: true });
    }
  };
  scheduleRegister();
})();
