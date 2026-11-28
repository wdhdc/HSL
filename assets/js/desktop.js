/* Linux in HTML · 虚拟机屏幕控制
 * - 窗口内工具栏：Ctrl+Alt+Del、切控制台 / 切图形桌面、Alt+Tab
 * - 「全网页」：在当前标签页里铺满整个页面（不离开文档，状态不丢）
 * - 「全屏」：浏览器 requestFullscreen
 * 画面本体仍是 v86 的 #screen_container，这里只负责搬家和发按键。
 */
(function (global) {
  'use strict';

  var K = {
    ctrl: 0x1d, alt: 0x38, del: 0x53, tab: 0x0f, esc: 0x01,
    f1: 0x3b, f2: 0x3c, f7: 0x41,
  };

  function tap(codes) {
    var emu = global.VM && global.VM.raw && global.VM.raw();
    if (!emu || typeof emu.keyboard_send_scancodes !== 'function') {
      if (global.WM) WM.toast('虚拟机还没启动');
      return false;
    }
    try { emu.keyboard_send_scancodes(codes); return true; } catch (e) { return false; }
  }

  function combo(keyCode) {
    tap([K.ctrl, K.alt, keyCode, 0x80 | keyCode, K.alt | 0x80, K.ctrl | 0x80]);
  }

  var Actions = {
    cad: function () { combo(K.del); },
    ttyConsole: function () { combo(K.f1); },
    tty2: function () { combo(K.f2); },
    ttyGraphic: function () { combo(K.f7); },
    altTab: function () { tap([K.alt, K.tab, 0x80 | K.tab, K.alt | 0x80]); },
    esc: function () { tap([K.esc, 0x81]); },
  };

  var overlay = null;

  function container() { return document.getElementById('screen_container'); }

  function buildBar(scope) {
    var bar = document.createElement('div');
    bar.className = 'screen-bar' + (scope === 'overlay' ? ' overlay' : '');
    function btn(label, title, fn, cls) {
      var b = document.createElement('button');
      b.className = 'tbtn' + (cls ? ' ' + cls : '');
      b.textContent = label;
      if (title) b.title = title;
      b.addEventListener('click', function (e) { e.preventDefault(); fn(b); });
      return b;
    }
    bar.appendChild(btn('Ctrl+Alt+Del', '向 guest 发送 Ctrl+Alt+Del', function () { Actions.cad(); }));
    bar.appendChild(btn('控制台', 'Ctrl+Alt+F1：切到 VGA 控制台', function () { Actions.ttyConsole(); }));
    bar.appendChild(btn('图形桌面', 'Ctrl+Alt+F7：切到图形桌面', function () { Actions.ttyGraphic(); }));
    bar.appendChild(btn('Alt+Tab', '在 guest 内切换窗口', function () { Actions.altTab(); }));

    var gap = document.createElement('span');
    gap.className = 'screen-gap';
    bar.appendChild(gap);

    bar.appendChild(btn('全网页', '在整页里显示虚拟机画面', function () { toggleFullPage(); }));
    if (scope !== 'overlay') {
      bar.appendChild(btn('全屏', '浏览器全屏', function () { requestFullscreen(); }));
      var max = btn('最大化', '窗口最大化', function () {
        var api = global.LihScreen && LihScreen.api;
        if (api && api.win) { api.win.max = !api.win.max; api.win.el.classList.toggle('max', api.win.max); }
      });
      bar.appendChild(max);
    } else {
      bar.appendChild(btn('退出全网页', '返回窗口', function () { closeFullPage(); }, 'primary'));
      bar.appendChild(btn('全屏', '浏览器全屏', function () { requestFullscreen(); }));
    }
    return bar;
  }

  function requestFullscreen() {
    var target = overlay || document.querySelector('.screen-wrap-app') || document.documentElement;
    if (document.fullscreenElement) { document.exitFullscreen && document.exitFullscreen(); return; }
    if (target.requestFullscreen) target.requestFullscreen().catch(function () {});
  }

  function toggleFullPage() { overlay ? closeFullPage() : openFullPage(); }

  function openFullPage() {
    if (overlay) return;
    var c = container();
    if (!c) return;
    overlay = document.createElement('div');
    overlay.id = 'screen-fullpage';
    var head = document.createElement('div');
    head.className = 'sf-head';
    var title = document.createElement('div');
    title.className = 'sf-title';
    title.textContent = '虚拟机屏幕 · 全网页';
    head.appendChild(title);
    head.appendChild(buildBar('overlay'));
    var stage = document.createElement('div');
    stage.className = 'sf-stage';
    overlay.appendChild(head);
    overlay.appendChild(stage);
    document.body.appendChild(overlay);
    stage.appendChild(c);
    c.hidden = false;
    document.body.classList.add('screen-full');
  }

  function closeFullPage() {
    if (!overlay) return;
    var c = container();
    var holder = document.getElementById('holder-target');
    var target = (global.LihScreen && LihScreen.body) || null;
    if (c && target) target.insertBefore(c, target.firstChild);
    else if (c) {
      var h = document.getElementById('screen-holder');
      if (h) h.appendChild(c);
    }
    overlay.remove();
    overlay = null;
    document.body.classList.remove('screen-full');
  }

  global.LihScreen = {
    api: null,
    body: null,
    actions: Actions,
    combo: combo,
    tap: tap,
    mount: function (body, api) {
      this.api = api;
      this.body = body;
      body.textContent = '';
      var wrap = document.createElement('div');
      wrap.className = 'screen-wrap-app';
      var c = container();
      if (c) { c.hidden = false; wrap.appendChild(c); }
      var bar = buildBar('window');
      body.appendChild(wrap);
      body.appendChild(bar);
      var note = document.createElement('div');
      note.className = 'screen-note';
      note.textContent = 'guest 的 VGA 画面：tty1 是文本控制台，装好桌面后 Ctrl+Alt+F7 / 「图形桌面」切到 X。';
      body.appendChild(note);
    },
    restore: function () {
      closeFullPage();
      var c = container();
      var holder = document.getElementById('screen-holder');
      if (c && holder) holder.appendChild(c);
    },
    closeFullPage: closeFullPage,
    openFullPage: openFullPage,
  };
  global.LihDesktop = global.LihScreen;
})(window);
