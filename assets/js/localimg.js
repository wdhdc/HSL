/* Linux in HTML · 本地镜像仓库
 * 用户可以把 bzImage / initrd / 磁盘镜像直接从本机选进来（不上传任何服务器），
 * 文件以 Blob 存在 IndexedDB，boot 时转成 object URL 交给 v86（blob: 支持 Range，
 * 所以磁盘仍然走 v86 的按需分块读取 + 磁盘增量）。
 */
(function (global) {
  'use strict';

  var DB = 'lih-images';
  var STORE = 'files';
  var MB = 1024 * 1024;

  var dbPromise = null;
  var urls = Object.create(null);   /* key -> objectURL */
  var metas = Object.create(null);  /* key -> {name, size, type, at} */

  function key(distro, role) { return distro + ':' + role; }

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) { reject(new Error('IndexedDB 不可用')); return; }
      var req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('打开本地镜像库失败')); };
      req.onblocked = function () { reject(new Error('本地镜像库被其它标签页占用')); };
    }).catch(function (err) { dbPromise = null; throw err; });
    return dbPromise;
  }

  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(STORE, mode);
        var store = t.objectStore(STORE);
        var out;
        try { out = fn(store); } catch (e) { reject(e); return; }
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { reject(t.error || new Error('本地镜像读写失败')); };
        t.onabort = function () { reject(t.error || new Error('本地镜像读写被中断')); };
      });
    });
  }

  /* 存一个文件；返回 {name, size} */
  function put(distro, role, file) {
    var k = key(distro, role);
    var meta = { name: file.name || role, size: file.size || 0, type: file.type || '', at: Date.now() };
    return tx('readwrite', function (store) {
      store.put({ blob: file, meta: meta }, k);
      return null;
    }).then(function () {
      metas[k] = meta;
      revoke(k);
      return meta;
    });
  }

  function del(distro, role) {
    var k = key(distro, role);
    return tx('readwrite', function (store) { store.delete(k); return null; })
      .then(function () { delete metas[k]; revoke(k); });
  }

  function get(distro, role) {
    var k = key(distro, role);
    return tx('readonly', function (store) { return store.get(k); }).then(function (rec) {
      return rec ? { blob: rec.blob, meta: rec.meta } : null;
    });
  }

  function meta(distro, role) {
    var k = key(distro, role);
    if (metas[k]) return Promise.resolve(metas[k]);
    return get(distro, role).then(function (rec) {
      if (!rec) return null;
      metas[k] = rec.meta;
      return rec.meta;
    }).catch(function () { return null; });
  }

  function revoke(k) {
    if (urls[k]) { try { URL.revokeObjectURL(urls[k]); } catch (e) {} delete urls[k]; }
  }

  /* 把 'local://distro:role' 换成本次会话的 blob URL（按需创建并缓存） */
  function urlFor(ref) {
    var k = String(ref).replace(/^local:\/\//, '');
    if (urls[k]) return urls[k];
    return null;
  }

  function isLocal(v) { return typeof v === 'string' && v.indexOf('local://') === 0; }

  function refsIn(cfg) {
    var out = [];
    function scan(v) {
      if (!v) return;
      if (isLocal(v)) out.push(v);
      else if (typeof v === 'object') {
        if (isLocal(v.url)) out.push(v.url);
        if (isLocal(v.kernel)) out.push(v.kernel);
      }
    }
    scan(cfg.bzimage); scan(cfg.initrd); scan(cfg.hda); scan(cfg.cdrom);
    return out;
  }

  function needs(cfg) { return refsIn(cfg).length > 0; }

  /* 读 Blob → object URL，然后就地替换 cfg 里的 local:// 引用 */
  function materialize(cfg) {
    var refs = refsIn(cfg);
    if (!refs.length) return Promise.resolve(cfg);
    var jobs = refs.map(function (ref) {
      var k = ref.replace(/^local:\/\//, '');
      if (urls[k]) return Promise.resolve();
      var parts = k.split(':');
      return get(parts[0], parts.slice(1).join(':')).then(function (rec) {
        if (!rec || !rec.blob) throw new Error('本地镜像文件已丢失：' + k + '（请重新选择）');
        metas[k] = rec.meta;
        urls[k] = URL.createObjectURL(rec.blob);
      });
    });
    return Promise.all(jobs).then(function () {
      function fix(v) {
        if (isLocal(v)) return urlFor(v);
        if (v && typeof v === 'object') {
          var o = {};
          for (var p in v) if (Object.prototype.hasOwnProperty.call(v, p)) o[p] = v[p];
          if (isLocal(o.url)) o.url = urlFor(o.url);
          return o;
        }
        return v;
      }
      if (cfg.bzimage) cfg.bzimage = fix(cfg.bzimage);
      if (cfg.initrd) cfg.initrd = fix(cfg.initrd);
      if (cfg.hda) cfg.hda = fix(cfg.hda);
      if (cfg.cdrom) cfg.cdrom = fix(cfg.cdrom);
      return cfg;
    });
  }

  /* 磁盘镜像必须是 512 字节扇区的整数倍，否则 v86 读到最后一块会越界 */
  function validate(file) {
    if (!file || !file.size) return '文件是空的';
    if (file.size % 512 !== 0) return '大小必须是 512 字节的整数倍（当前 ' + fmt(file.size) + '）';
    return '';
  }

  function fmt(n) {
    if (!n) return '0 B';
    if (n >= 1024 * MB) return (n / 1024 / MB).toFixed(2) + ' GB';
    if (n >= MB) return (n / MB).toFixed(1) + ' MB';
    if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
    return n + ' B';
  }

  function pick(accept) {
    return new Promise(function (resolve) {
      var inp = document.createElement('input');
      inp.type = 'file';
      if (accept) inp.accept = accept;
      inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        inp.remove();
        resolve(f || null);
      });
      inp.addEventListener('cancel', function () { inp.remove(); resolve(null); });
      inp.click();
    });
  }

  global.LihLocal = {
    put: put, get: get, del: del, meta: meta, pick: pick,
    needs: needs, materialize: materialize, isLocal: isLocal, fmt: fmt, validate: validate,
  };
})(window);
