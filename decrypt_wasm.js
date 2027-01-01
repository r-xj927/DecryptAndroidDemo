// web/decrypt_wasm.js
// Rust decrypt-core (wasm32-unknown-unknown) 的极简胶水。
// 只承载逐行 AES 解密热循环；ZIP 流式解压与文本切行仍由 decrypt_worker.js/fflate 完成。
// 任何环节失败时 decryptLine 返回 null，由 Worker 回退到 CryptoJS。

var WasmAes = (function () {
  var exp = null;
  var handle = 0;
  var inPtr = 0, inCap = 0;
  var outPtr = 0, outCap = 0;
  var encoder = new TextEncoder();
  var decoder = new TextDecoder('utf-8');
  var ready = false;

  function ensureIn(cap) {
    if (cap <= inCap) return;
    if (inPtr) exp.wasm_dealloc(inPtr, inCap);
    inCap = Math.max(cap, 4096);
    inPtr = exp.wasm_alloc(inCap);
  }

  function ensureOut(cap) {
    if (cap <= outCap) return;
    if (outPtr) exp.wasm_dealloc(outPtr, outCap);
    outCap = Math.max(cap, 4096);
    outPtr = exp.wasm_alloc(outCap);
  }

  function init(url, keyHex, mode) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(function (buf) {
      return WebAssembly.instantiate(buf);
    }).then(function (res) {
      exp = res.instance.exports;
      if (typeof exp.wasm_create_decryptor !== 'function') {
        throw new Error('WASM 模块缺少解密导出');
      }
      var keyBytes = encoder.encode(keyHex);
      var keyPtr = exp.wasm_alloc(keyBytes.length + 1);
      new Uint8Array(exp.memory.buffer, keyPtr, keyBytes.length).set(keyBytes);
      handle = exp.wasm_create_decryptor(
        keyPtr,
        keyBytes.length,
        mode === 'AES/CBC/PKCS7Padding' ? 1 : 0
      );
      exp.wasm_dealloc(keyPtr, keyBytes.length + 1);
      if (!handle) throw new Error('WASM 解密器初始化失败');
      ready = true;
      return true;
    });
  }

  function decryptLine(line) {
    if (!ready) return null;
    if (line.length === 0) return '';
    // UTF-8 最多 3 字节/UTF-16 码元（代理对 4 字节/2 码元）
    var needIn = line.length * 3 + 16;
    ensureIn(needIn);
    var inView = new Uint8Array(exp.memory.buffer, inPtr, inCap);
    var written;
    if (typeof encoder.encodeInto === 'function') {
      written = encoder.encodeInto(line, inView).written;
    } else {
      var raw = encoder.encode(line);
      written = raw.length;
      inView.set(raw);
    }
    // 明文不长于密文；坏行回退原文也不超过输入字节数，留足余量
    ensureOut(written + 256);
    var n = exp.wasm_decrypt_line(handle, inPtr, written, outPtr, outCap);
    if (n === -1) {
      ensureOut(outCap * 2 + 1024);
      n = exp.wasm_decrypt_line(handle, inPtr, written, outPtr, outCap);
    }
    if (n < 0) return null;
    return decoder.decode(new Uint8Array(exp.memory.buffer, outPtr, n));
  }

  return {
    init: init,
    decryptLine: decryptLine,
    get ready() { return ready; }
  };
})();
