// web/decrypt_worker.js
// 按 ZIP 中央目录定位条目，分块流式解压 + 逐行 AES 解密（Rust WASM 优先，CryptoJS 回退）。
//
// 两种调度共用同一套条目解密逻辑，保证 iOS 与桌面输出逐字节一致：
//   1. plan：解析中央目录 + 提取 info 条目前两行（RSA 密文）交 Dart 解出 AES 密钥；
//   2. run ：按分派的条目列表串行处理（iOS 单 Worker 处理全部，桌面多 Worker 各处理一部分）。
//
// 内存策略：每次只 slice 1MB 压缩块喂给 fflate.UnzipInflate，绝不整条读入内存。
// 旧的整文件流式实现保留在 decrypt_worker_legacy.js，仅作中央目录解析失败时的兜底。
importScripts('fflate.min.js', 'crypto-js.min.js', 'decrypt_wasm.js');

var CHUNK_SIZE = 1024 * 1024;
var TAIL_SIZE = 1024 * 1024;
// 与 log_viewer.dart 的 _maxLines 对齐：查看器最多索引 20 万行。
var PREVIEW_LINES = 200000;
var FLUSH_THRESHOLD = 256 * 1024;
var PROGRESS_INTERVAL_MS = 150;

var gFile = null;
var gKey = null;
var gIv = null;
var gMode = null;
var gPadding = CryptoJS.pad.Pkcs7;
var gHaveKey = false;
var gLastProgressAt = 0;
var gDoneFiles = 0;
var gTotalEntries = 0;
var gWorkerId = 0;
var gMyCompressed = 0;
var gMyBytesRead = 0;

function errText(e) {
  return e && e.message ? e.message : String(e);
}

function postError(prefix, e) {
  self.postMessage({ type: 'error', message: prefix + errText(e) });
}

function postProgress(stage, done, total, name, files, fileTotal) {
  self.postMessage({
    type: 'progress',
    stage: stage,
    done: done,
    total: total,
    name: name,
    files: files,
    fileTotal: fileTotal,
    workerId: gWorkerId
  });
}

// 从 ZIP 尾部读取 EOCD + 中央目录，得到每个条目的原始压缩偏移与大小。
function readZipEntries(file) {
  return new Promise(function (resolve, reject) {
    var tailSize = Math.min(file.size || 0, TAIL_SIZE);
    if (tailSize < 22) {
      reject(new Error('文件太小，不是有效的 ZIP 包'));
      return;
    }
    file.slice(file.size - tailSize, file.size).arrayBuffer().then(async function (buf) {
      try {
        var view = new DataView(buf);
        var base = file.size - tailSize;
        var eocd = -1;
        // 优先按 commentLen 精确匹配，避免 ZIP 注释里的假签名。
        for (var i = view.byteLength - 22; i >= 0; i--) {
          if (view.getUint32(i, true) === 0x06054b50 &&
              i + 22 + view.getUint16(i + 20, true) === view.byteLength) {
            eocd = i;
            break;
          }
        }
        if (eocd < 0) {
          for (var j = view.byteLength - 22; j >= 0; j--) {
            if (view.getUint32(j, true) === 0x06054b50) {
              eocd = j;
              break;
            }
          }
        }
        if (eocd < 0) throw new Error('找不到 ZIP 目录尾记录');

        var count = view.getUint16(eocd + 10, true);
        var cdSize = view.getUint32(eocd + 12, true);
        var cdOffset = view.getUint32(eocd + 16, true);
        if (count === 0 || cdSize === 0 || cdOffset < base) {
          throw new Error('ZIP 目录超出尾部读取范围');
        }
        var cdStart = cdOffset - base;
        var cdEnd = cdStart + cdSize;
        if (cdEnd > view.byteLength) throw new Error('ZIP 目录不完整');

        var bytes = new Uint8Array(buf);
        var dec = new TextDecoder('utf-8');
        var entries = [];
        var pos = cdStart;
        for (var n = 0; n < count; n++) {
          if (pos + 46 > cdEnd || view.getUint32(pos, true) !== 0x02014b50) {
            throw new Error('ZIP 中央目录损坏');
          }
          var method = view.getUint16(pos + 10, true);
          var compSize = view.getUint32(pos + 20, true);
          var uncompSize = view.getUint32(pos + 24, true);
          var nameLen = view.getUint16(pos + 28, true);
          var extraLen = view.getUint16(pos + 30, true);
          var commentLen = view.getUint16(pos + 32, true);
          var localOff = view.getUint32(pos + 42, true);
          var name = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
          pos += 46 + nameLen + extraLen + commentLen;

          if (!name || name.slice(-1) === '/') continue;
          if (method !== 0 && method !== 8) {
            throw new Error('不支持的 ZIP 压缩方式：' + method);
          }
          // 本地头长度与中央目录的 extra 长度可能不同，必须读本地头。
          var lhBuf = await file.slice(localOff, localOff + 30).arrayBuffer();
          var lh = new DataView(lhBuf);
          if (lh.getUint32(0, true) !== 0x04034b50) {
            throw new Error('ZIP 条目本地头损坏：' + name);
          }
          var dataStart = localOff + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
          if (dataStart + compSize > file.size) {
            throw new Error('ZIP 条目数据越界：' + name);
          }
          entries.push({
            name: name,
            method: method,
            compSize: compSize,
            uncompSize: uncompSize,
            dataStart: dataStart
          });
        }
        var totalCompressed = 0;
        for (var k = 0; k < entries.length; k++) totalCompressed += entries[k].compSize;
        resolve({ entries: entries, totalCompressed: totalCompressed });
      } catch (e) {
        reject(e);
      }
    }).catch(reject);
  });
}

// 为某个条目创建流式解压器：method 8 用 UnzipInflate 分块喂入，method 0 直接透传。
function makeInflater(method, onChunk, onError) {
  if (method === 0) {
    return {
      push: function (bytes, final) { onChunk(bytes); }
    };
  }
  var inf = new fflate.UnzipInflate();
  inf.ondata = function (err, chunk) {
    if (err) onError(err);
    else if (chunk && chunk.length) onChunk(chunk);
  };
  return {
    push: function (bytes, final) {
      try {
        inf.push(bytes, final);
      } catch (e) {
        onError(e);
      }
    }
  };
}

// 流式读取单个条目的压缩数据并解压，逐块回调明文 Uint8Array。
function streamEntry(file, entry, onChunk, reportBytes) {
  return new Promise(function (resolve, reject) {
    var halted = false;
    var inflate = makeInflater(entry.method, onChunk, function (e) {
      halted = true;
      reject(e);
    });
    var endAll = entry.dataStart + entry.compSize;
    var offset = entry.dataStart;

    function next() {
      if (halted) return;
      if (offset >= endAll) {
        resolve();
        return;
      }
      var end = Math.min(offset + CHUNK_SIZE, endAll);
      file.slice(offset, end).arrayBuffer().then(function (buf) {
        if (halted) return;
        gMyBytesRead += end - offset;
        offset = end;
        var final = offset >= endAll;
        inflate.push(new Uint8Array(buf), final);
        if (final) {
          resolve();
        } else {
          if (reportBytes) postProgress('bytes', gMyBytesRead, gMyCompressed);
          next();
        }
      }).catch(function (e) {
        halted = true;
        reject(e);
      });
    }
    next();
  });
}

// 读取 info 条目的前两行（RSA 加密的 AES 密钥与模式，原文不解密）。
function readInfoHeader(file, entries) {
  var entry = null;
  for (var i = 0; i < entries.length; i++) {
    if (entries[i].name === 'info') {
      entry = entries[i];
      break;
    }
  }
  if (!entry) return Promise.resolve(null);

  return new Promise(function (resolve, reject) {
    var decoder = new TextDecoder('utf-8');
    var carry = '';
    var lines = [];
    var halted = false;

    function take(text) {
      if (halted || lines.length >= 2) return;
      carry += text;
      var nl;
      while (lines.length < 2 && (nl = carry.indexOf('\n')) >= 0) {
        lines.push(carry.slice(0, nl));
        carry = carry.slice(nl + 1);
      }
      if (lines.length >= 2) {
        halted = true;
        resolve(lines.join('\n'));
      }
    }

    streamEntry(file, entry, function (chunk) {
      if (!halted) take(decoder.decode(chunk, { stream: true }));
    }, false).then(function () {
      if (!halted) {
        take(decoder.decode());
        resolve(lines.length >= 2 ? lines.join('\n') : null);
      }
    }).catch(reject);
  });
}

// 处理一个条目：解压 → 按 '\n' 切行 → 逐行 AES → Blob / 预览。
function processEntry(entry) {
  var name = entry.name;
  var decoder = new TextDecoder('utf-8');
  var isInfo = name === 'info';
  var headerCarry = '';
  var headerDone = !isInfo;
  var carry = '';
  var parts = [];
  var partsLen = 0;
  var blobs = [];
  var preview = '';
  var previewLines = 0;
  var previewTruncated = false;
  var finalized = false;
  var linesDone = 0;

  function pushPiece(s) {
    if (!s) return;
    parts.push(s);
    partsLen += s.length;
    if (previewLines < PREVIEW_LINES) {
      var cut = s.length;
      var count = previewLines;
      var idx = 0;
      while (count < PREVIEW_LINES && (idx = s.indexOf('\n', idx)) >= 0) {
        count++;
        idx++;
        if (count === PREVIEW_LINES) {
          cut = idx;
          break;
        }
      }
      previewLines = count;
      preview += s.slice(0, cut);
      if (cut < s.length) previewTruncated = true;
    } else if (s.length) {
      previewTruncated = true;
    }
    if (partsLen >= FLUSH_THRESHOLD && parts.length > 1) {
      var keep = parts.pop();
      blobs.push(new Blob(parts, { type: 'text/plain;charset=utf-8' }));
      parts = [keep];
      partsLen = keep.length;
    }
  }

  function noteLineDecrypted() {
    linesDone++;
    var now = Date.now();
    if (now - gLastProgressAt >= PROGRESS_INTERVAL_MS) {
      gLastProgressAt = now;
      postProgress('lines', linesDone, 0, name, gDoneFiles, gTotalEntries);
    }
  }

  function decryptLine(line) {
    if (line.length === 0) {
      pushPiece('\n');
      noteLineDecrypted();
      return;
    }
    var out = line;
    var wasmOut = WasmAes.decryptLine(line);
    if (wasmOut !== null) {
      out = wasmOut;
    } else {
      try {
        var ct = CryptoJS.enc.Base64.parse(line.trim());
        var d = CryptoJS.AES.decrypt(
          { ciphertext: ct },
          gKey,
          { mode: gMode, padding: gPadding, iv: gIv }
        );
        out = d.toString(CryptoJS.enc.Utf8);
      } catch (e) {
        // 与既有行为一致：坏行保留原始 base64 文本。
      }
    }
    pushPiece(out);
    pushPiece('\n');
    noteLineDecrypted();
  }

  function feedText(text) {
    carry += text;
    var idx;
    while ((idx = carry.indexOf('\n')) >= 0) {
      var line = carry.slice(0, idx);
      carry = carry.slice(idx + 1);
      decryptLine(line);
    }
  }

  function feedOrSkipInfoHeader(text) {
    if (!text) return;
    if (!headerDone) {
      headerCarry += text;
      var nl;
      while (!headerDone && (nl = headerCarry.indexOf('\n')) >= 0) {
        headerCarry = headerCarry.slice(nl + 1);
        if (++gInfoHeaderLines === 2) headerDone = true;
      }
      if (headerDone) {
        text = headerCarry;
        headerCarry = '';
      } else {
        return;
      }
    }
    feedText(text);
  }

  function finishEntry() {
    if (finalized) return;
    finalized = true;
    var tail = decoder.decode();
    if (tail.length) {
      if (headerDone) feedText(tail);
      else headerCarry += tail;
    }
    if (!headerDone) {
      postError('info 文件格式不正确：', '缺少两行密钥信息');
      return;
    }
    if (carry.length) decryptLine(carry);
    // 复刻旧逻辑：结果末尾不保留换行。
    if (parts.length && parts[parts.length - 1].slice(-1) === '\n') {
      var last = parts[parts.length - 1].slice(0, -1);
      if (last.length) parts[parts.length - 1] = last;
      else parts.pop();
    }

    postProgress('finalizing', gDoneFiles + 1, 0, name, gDoneFiles, gTotalEntries);

    if (parts.length) {
      blobs.push(new Blob(parts, { type: 'text/plain;charset=utf-8' }));
    }
    var blob = new Blob(blobs, { type: 'text/plain;charset=utf-8' });
    // 不在这里 createObjectURL：WebKit 把 blob URL 登记在创建它的执行上下文，
    // Worker 里造的链接主线程解析不到。直接把 Blob 传回主线程（结构化克隆传引用）。
    self.postMessage({
      type: 'fileDone',
      name: name,
      size: blob.size,
      blob: blob,
      preview: preview,
      isPreview: previewTruncated
    });

    gDoneFiles++;
    postProgress('files', gDoneFiles, gTotalEntries);
    blobs = null;
    parts = null;
  }

  return streamEntry(gFile, entry, function (chunk) {
    if (!finalized) feedOrSkipInfoHeader(decoder.decode(chunk, { stream: true }));
  }, true).then(function () {
    if (!finalized) finishEntry();
  });
}

var gInfoHeaderLines = 0;

function runEntries(entries) {
  (async function () {
    try {
      for (var i = 0; i < entries.length; i++) {
        gInfoHeaderLines = 0;
        await processEntry(entries[i]);
      }
      self.postMessage({ type: 'workerDone', workerId: gWorkerId });
    } catch (e) {
      postError('读取或解压压缩包失败：', e);
    }
  })();
}

self.onmessage = function (ev) {
  var msg = ev.data || {};

  if (msg.type === 'plan') {
    gFile = msg.file;
    if (!gFile) {
      postError('没有收到文件对象，请重新选择文件。', new Error('missing file'));
      return;
    }
    readZipEntries(gFile).then(function (plan) {
      return readInfoHeader(gFile, plan.entries).then(function (infoText) {
        self.postMessage({
          type: 'plan',
          entries: plan.entries,
          totalCompressed: plan.totalCompressed
        });
        if (!infoText) {
          postError('ZIP 中没有找到 info 文件，这可能不是本工具加密的日志包。',
            new Error('missing info'));
        } else {
          self.postMessage({ type: 'info', text: infoText });
        }
      });
    }).catch(function (e) {
      self.postMessage({ type: 'planFailed', message: errText(e) });
    });
    return;
  }

  if (msg.type === 'run') {
    try {
      gFile = msg.file;
      gKey = CryptoJS.enc.Hex.parse(msg.aesKeyHex);
      gIv = CryptoJS.enc.Hex.parse('00000000000000000000000000000000');
      gMode = msg.encodeWay === 'AES/CBC/PKCS7Padding'
        ? CryptoJS.mode.CBC
        : CryptoJS.mode.ECB;
      gWorkerId = msg.workerId || 0;
      gTotalEntries = msg.totalEntries || 0;
      gDoneFiles = 0;
      gMyBytesRead = 0;
      gMyCompressed = 0;
      var entries = msg.entries || [];
      for (var i = 0; i < entries.length; i++) gMyCompressed += entries[i].compSize;

      var start = function () {
        gHaveKey = true;
        runEntries(entries);
      };
      if (typeof WasmAes !== 'undefined') {
        WasmAes.init('wasm/decrypt_core.wasm', msg.aesKeyHex, msg.encodeWay)
          .then(start)
          .catch(function (e) {
            console.warn('WASM AES 不可用，回退 CryptoJS：', e);
            start();
          });
      } else {
        start();
      }
    } catch (e) {
      postError('设置解密密钥失败：', e);
    }
    return;
  }
};
