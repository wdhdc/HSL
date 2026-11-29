/* Linux in HTML · 设置扩展
 * 1) 启动前的发行版选择（Debian 内置 / Alpine / Arch 需自备 i386 镜像）
 * 2) 设置 → 系统配置：换源、账号、密码、主机名、时区、DNS、SSH、CA、键盘、磁盘、
 *    已装包、清缓存、升级（全部按当前发行版拼真实命令，经串口执行并回显）
 * 3) 设置 → 桌面设置：多种桌面方案 + assets/desktop/*.sh 预写脚本，实时日志
 * 4) 设置 → 存储：磁盘改动导出 / 导入（浏览器清数据后可恢复）
 * 5) 软件包管理器应用（安装 / 搜索 / 升级）
 */
(function (global) {
  'use strict';

  var D = global.LihDistro;
  var R = global.LihRun;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text !== undefined) d.textContent = text;
    return d;
  }
  function btn(text, cls, fn) {
    var b = el('button', 'tbtn' + (cls ? ' ' + cls : ''), text);
    b.addEventListener('click', fn);
    return b;
  }
  function vmReady() {
    return !!(global.LihVM && global.LihVM.shellReady && global.LihVM.shellReady());
  }
  function toast(m) { if (global.WM) WM.toast(m); }
  function fmt(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }

  /* ============================ 启动：选择发行版 ============================ */

  function savedSkip() {
    try { return localStorage.getItem('lih:distro:skip') === '1'; } catch (e) { return false; }
  }

  function gate() {
    if (!D) return Promise.resolve();
    var id = D.currentId();
    if (savedSkip() && D.hasImage(id)) return Promise.resolve();
    LihSetup.chooserOpen = true;
    return new Promise(function (resolve) {
      renderChooser(id, function () {
        LihSetup.chooserOpen = false;
        if (global.LihExtras && LihExtras.renderWizard) setTimeout(function () { LihExtras.renderWizard(); }, 40);
        resolve();
      });
    });
  }

  function renderChooser(initialId, done) {
    var old = $('os-chooser');
    if (old) old.remove();
    var chosen = initialId || D.currentId();
    var root = el('div');
    root.id = 'os-chooser';
    root.innerHTML =
      '<div class="osc-panel">' +
      '<div class="osc-head"><div><div class="osc-title">选择要启动的系统</div>' +
      '<div class="osc-sub">浏览器里的 v86 只模拟 32 位 x86：Debian 内置镜像可直接开；Alpine / Arch 需要你提供 i386(x86) 镜像。</div></div>' +
      '<span class="osc-badge">首次启动配置</span></div>' +
      '<div class="osc-cards"></div>' +
      '<div class="osc-detail" id="osc-detail"></div>' +
      '<div class="osc-foot">' +
      '<label class="osc-remember"><input type="checkbox" id="osc-remember"> 记住选择，下次直接启动</label>' +
      '<span class="osc-gap"></span>' +
      '<span class="osc-err" id="osc-err"></span>' +
      '<button class="tbtn" id="osc-cancel">仅本次用 Debian</button>' +
      '<button class="tbtn primary" id="osc-start">启动所选系统</button>' +
      '</div></div>';
    document.body.appendChild(root);

    var cards = root.querySelector('.osc-cards');
    var detail = root.querySelector('#osc-detail');
    var err = root.querySelector('#osc-err');

    function select(id) {
      chosen = id;
      D.setCurrent(id);
      err.textContent = '';
      root.querySelectorAll('.osc-card').forEach(function (c) { c.classList.toggle('on', c.dataset.id === id); });
      renderDetail();
    }

    D.list.forEach(function (d) {
      var card = el('button', 'osc-card');
      card.dataset.id = d.id;
      card.innerHTML = '<div class="osc-ico">' + d.name.slice(0, 1) + '</div>' +
        '<div class="osc-name">' + d.name + '<span class="osc-tag">' + d.badge + '</span></div>' +
        '<div class="osc-meta">' + d.sub + '</div>';
      card.addEventListener('click', function () { select(d.id); });
      cards.appendChild(card);
    });

    function field(label, value, ph) {
      var row = el('label', 'osc-field');
      row.appendChild(el('span', '', label));
      var inp = document.createElement('input');
      inp.className = 'wiz-in';
      inp.value = value || '';
      inp.placeholder = ph || '';
      inp.spellcheck = false;
      row.appendChild(inp);
      return { row: row, input: inp };
    }

    function renderDetail() {
      detail.textContent = '';
      var d = D.byId(chosen);
      detail.appendChild(el('div', 'osc-note', d.note));
      var img = D.image(d.id) || {};

      if (d.builtin) {
        detail.appendChild(el('div', 'osc-builtin', '内置镜像：Debian 12 bookworm i386（384 MB，按需分块读取，改动存 IndexedDB）'));
        return;
      }

      var modeRow = el('div', 'osc-field');
      modeRow.appendChild(el('span', '', '镜像类型'));
      var sel = document.createElement('select');
      sel.className = 'wiz-in';
      [['kernel', '内核 + initrd + 磁盘（推荐）'], ['disk', '可引导磁盘镜像'], ['iso', 'ISO 光盘镜像']].forEach(function (o) {
        var op = document.createElement('option');
        op.value = o[0]; op.textContent = o[1];
        if ((img.mode || 'kernel') === o[0]) op.selected = true;
        sel.appendChild(op);
      });
      modeRow.appendChild(sel);
      detail.appendChild(modeRow);

      /* 本地文件：直接选本机镜像，Blob 存 IndexedDB，不上传 */
      var local = Object.assign({}, img.local || {});
      var localBytes = Object.assign({}, img.localBytes || {});
      var ROLES = {
        kernel: [['kernel', '内核 bzImage', ''], ['initrd', 'initrd（可选）', ''], ['disk', '磁盘镜像', '']],
        disk: [['disk', '可引导磁盘镜像', '']],
        iso: [['iso', 'ISO 光盘镜像', '']],
      };
      var localBox = el('div', 'osc-local');
      localBox.appendChild(el('div', 'osc-hint', '本地文件：直接从这台机器选，存进浏览器 IndexedDB（不上传）。同一项既填 URL 又选了文件时，本地文件优先。'));
      var localRows = el('div', 'osc-urls');
      localBox.appendChild(localRows);
      detail.appendChild(localBox);

      var urls = el('div', 'osc-urls');
      detail.appendChild(urls);

      var inputs = {};
      function addField(key, label, value, ph) {
        var f = field(label, value, ph);
        inputs[key] = f.input;
        urls.appendChild(f.row);
        f.input.addEventListener('input', save);
        return f;
      }

      function rebuild() {
        urls.textContent = '';
        inputs = {};
        var mode = sel.value;
        if (mode === 'kernel') {
          addField('kernel', 'bzImage / vmlinuz URL', img.kernel, 'https://…/vmlinuz');
          addField('initrd', 'initrd URL', img.initrd, 'https://…/initrd.img');
          addField('disk', '磁盘镜像 URL', img.disk || img.url, 'https://…/disk.img');
          addField('sizeMB', '磁盘大小（MB）', img.sizeMB || d.boot.sizeMB, '1024');
        } else if (mode === 'disk') {
          addField('url', '可引导磁盘镜像 URL', img.url, 'https://…/disk.img');
          addField('sizeMB', '磁盘大小（MB）', img.sizeMB || d.boot.sizeMB, '1024');
        } else {
          addField('url', 'ISO URL', img.url, 'https://…/alpine-virt.iso');
        }
        addField('cmdline', '内核命令行（可留空用默认）', img.cmdline || d.boot.cmdline, d.boot.cmdline);
        addField('user', 'console 登录用户', img.user || d.login.user, 'root');
        addField('password', '登录密码（Alpine root 常为空）', 'password' in img ? img.password : d.login.password, '');
        renderLocal();
      }
      sel.addEventListener('change', function () { rebuild(); save(); });
      rebuild();

      function renderLocal() {
        localRows.textContent = '';
        (ROLES[sel.value] || []).forEach(function (role) {
          var row = el('div', 'osc-field');
          row.appendChild(el('span', '', role[1]));
          var box = el('div', 'osc-file');
          var name = el('span', 'osc-fname', local[role[0]] ? '读取中…' : '未选择');
          var pick = el('button', 'tbtn', '选择文件…');
          var clr = el('button', 'tbtn', '清除');
          pick.type = 'button'; clr.type = 'button';
          clr.disabled = !local[role[0]];
          box.appendChild(name); box.appendChild(pick); box.appendChild(clr);
          row.appendChild(box);
          localRows.appendChild(row);

          if (local[role[0]] && global.LihLocal) {
            LihLocal.meta(d.id, role[0]).then(function (m) {
              if (m) { name.textContent = m.name + ' · ' + LihLocal.fmt(m.size); return; }
              /* 记录还在但文件没了（清过站点数据）：自动取消勾选，避免启动时才报错 */
              name.textContent = '文件丢失，请重选';
              delete local[role[0]]; delete localBytes[role[0]];
              clr.disabled = true;
              save();
            });
          }

          pick.addEventListener('click', function () {
            if (!global.LihLocal) { err.textContent = '当前浏览器不支持本地镜像（IndexedDB 不可用）'; return; }
            LihLocal.pick('').then(function (f) {
              if (!f) return;
              if (role[0] === 'disk' || role[0] === 'iso') {
                var bad = LihLocal.validate(f);
                if (bad) { err.textContent = role[1] + '：' + bad; return; }
              }
              LihLocal.put(d.id, role[0], f).then(function (m) {
                local[role[0]] = true;
                localBytes[role[0]] = f.size || 0;
                name.textContent = m.name + ' · ' + LihLocal.fmt(m.size);
                clr.disabled = false;
                err.textContent = '';
                save();
              }).catch(function (e) { err.textContent = '保存失败：' + ((e && e.message) || e); });
            });
          });

          clr.addEventListener('click', function () {
            if (!global.LihLocal) return;
            LihLocal.del(d.id, role[0]).then(function () {
              delete local[role[0]];
              delete localBytes[role[0]];
              name.textContent = '未选择';
              clr.disabled = true;
              save();
            });
          });
        });
      }

      var hint = el('div', 'osc-hint',
        '镜像放在任意可跨域访问的地址（GitHub Release / 对象存储 / 自建 HTTP）。' +
        '内核启动模式下三个 URL 都要填；镜像必须能在 256 MB 内存里跑起来。');
      detail.appendChild(hint);

      function save() {
        var cfg = {
          mode: sel.value,
          cmdline: (inputs.cmdline && inputs.cmdline.value.trim()) || '',
          user: (inputs.user && inputs.user.value.trim()) || 'root',
          password: (inputs.password ? inputs.password.value : ''),
          asksPassword: true,
        };
        var loc = {};
        Object.keys(local).forEach(function (k) { if (local[k]) loc[k] = true; });
        if (Object.keys(loc).length) {
          cfg.local = loc;
          cfg.localBytes = {};
          Object.keys(localBytes).forEach(function (k) { if (local[k]) cfg.localBytes[k] = localBytes[k]; });
        }
        if (sel.value === 'kernel') {
          cfg.kernel = inputs.kernel && inputs.kernel.value.trim();
          cfg.initrd = inputs.initrd && inputs.initrd.value.trim();
          cfg.disk = inputs.disk && inputs.disk.value.trim();
          cfg.url = cfg.disk;
          cfg.sizeMB = parseInt(inputs.sizeMB && inputs.sizeMB.value, 10) || d.boot.sizeMB;
          if (!cfg.asksPassword && !cfg.password) cfg.asksPassword = true;
        } else if (sel.value === 'disk') {
          cfg.url = inputs.url && inputs.url.value.trim();
          cfg.sizeMB = parseInt(inputs.sizeMB && inputs.sizeMB.value, 10) || d.boot.sizeMB;
        } else {
          cfg.url = inputs.url && inputs.url.value.trim();
        }
        D.setImage(d.id, cfg);
      }
      detail.dataset.dirtySave = '1';
      detail._save = save;
    }

    root.querySelector('#osc-cancel').addEventListener('click', function () {
      D.setCurrent('debian');
      commit('debian');
    });
    root.querySelector('#osc-start').addEventListener('click', function () {
      var d = D.byId(chosen);
      if (detail._save) detail._save();
      if (!D.hasImage(chosen)) {
        err.textContent = d.name + ' 还缺镜像：请填一个可跨域访问的地址，或直接用本地文件（' + (d.name === 'Arch Linux 32' ? 'archlinux32 i686' : 'i386/x86') + '）';
        return;
      }
      commit(chosen);
    });

    function commit(id) {
      D.setCurrent(id);
      try {
        localStorage.setItem('lih:distro:skip', root.querySelector('#osc-remember').checked ? '1' : '0');
      } catch (e) {}
      var pw = D.image(id) && D.image(id).password;
      if (pw) D.setRootPassword(pw);
      root.remove();
      done();
    }

    select(chosen);
  }

  /* ============================ 设置：系统配置 ============================ */

  var MIRROR_OPTS = [];
  function mirrorOptions() {
    return D.mirrors().map(function (m) { return [m[0], m[1] + ' · ' + m[2]]; });
  }

  function cmdCard(host, def) {
    var card = el('div', 'cmd-card');
    var head = el('div', 'cmd-head');
    head.appendChild(el('b', '', def.title));
    head.appendChild(el('span', 'tiny', def.desc || ''));
    card.appendChild(head);

    var form = el('div', 'cmd-form');
    var inputs = {};
    (def.fields || []).forEach(function (f) {
      var wrap = el('label', 'cmd-field');
      wrap.appendChild(el('span', '', f.label));
      var inp;
      if (f.type === 'select') {
        inp = document.createElement('select');
        (f.options || []).forEach(function (o) {
          var op = document.createElement('option');
          op.value = o[0]; op.textContent = o[1];
          inp.appendChild(op);
        });
      } else {
        inp = document.createElement('input');
        inp.className = 'field';
        inp.spellcheck = false;
        if (f.value) inp.value = f.value;
        if (f.placeholder) inp.placeholder = f.placeholder;
        if (f.password) inp.type = 'password';
      }
      wrap.appendChild(inp);
      form.appendChild(wrap);
      inputs[f.key] = inp;
    });
    card.appendChild(form);

    var foot = el('div', 'cmd-foot');
    var run = btn('执行', 'primary', function () { go(); });
    var st = el('span', 'tiny cmd-state', '');
    foot.appendChild(run);
    foot.appendChild(st);
    card.appendChild(foot);

    var out = el('pre', 'cmd-out');
    out.hidden = true;
    card.appendChild(out);
    card._inputs = inputs;

    function val() {
      var v = {};
      Object.keys(inputs).forEach(function (k) {
        v[k] = String(inputs[k].value || '').trim();
      });
      return v;
    }

    function go() {
      if (!vmReady()) { toast('虚拟机还没有启动完成'); return; }
      var body;
      try { body = def.build(val()); } catch (e) { body = null; }
      if (!body) { st.textContent = '参数不合法'; return; }
      run.disabled = true;
      st.textContent = '执行中…';
      out.hidden = false;
      out.textContent = '';
      var pw = val().password || D.rootPassword();
      R.quick(body, { password: pw, timeout: def.timeout || 120000 }).then(function (r) {
        out.textContent = (r.out || '(无输出)');
        st.textContent = r.ok ? '完成' : '有错误，见回显';
        if (def.after) def.after(val(), r);
      }).catch(function (e) {
        out.textContent = '执行失败：' + (e && e.message || e);
        st.textContent = '失败';
      }).then(function () { run.disabled = false; });
    }

    return card;
  }

  function renderSystem(pane) {
    pane.textContent = '';
    var head = el('div', 'sys-head');
    head.appendChild(el('h3', '', '系统配置 · ' + D.current().name));
    head.appendChild(el('p', 'tiny',
      '这些按钮会通过串口在 guest 里执行真实命令（' + D.manager() + '），不是只改网页设置。' +
      '串口控制台默认已是 root；如果不是 root，脚本会自己用 sudo -S 提权。'));
    pane.appendChild(head);

    var grid = el('div', 'cmd-grid');
    pane.appendChild(grid);

    var cmds = [
      {
        title: '换源',
        desc: '把包管理器源切换成国内镜像并立即 update',
        fields: [{ key: 'mirror', label: '镜像', type: 'select', options: mirrorOptions() }],
        build: function (v) { return D.script.mirror(v.mirror); },
        timeout: 180000,
      },
      {
        title: '添加用户账号',
        desc: '创建普通用户并加入 sudo / wheel 组',
        fields: [
          { key: 'name', label: '用户名', placeholder: 'alice' },
          { key: 'password', label: '密码', password: true, placeholder: '至少 6 位' },
        ],
        build: function (v) {
          if (String(v.password).length < 6) return null;
          return D.script.addUser(v.name, v.password);
        },
        after: function (v, r) { if (r.ok) toast('已创建用户 ' + v.name); },
      },
      {
        title: '修改 root 密码',
        desc: '改 guest 的 root 密码，同时更新本页记住的口令',
        fields: [{ key: 'password', label: '新密码', password: true }],
        build: function (v) {
          if (String(v.password).length < 6) return null;
          return "echo 'root:" + String(v.password).replace(/'/g, "'\\''") + "' | chpasswd\necho 'root 密码已更新'";
        },
        after: function (v, r) { if (r.ok) D.setRootPassword(v.password); },
      },
      {
        title: '设置主机名',
        desc: '写入 /etc/hostname、hostname 与 /etc/hosts',
        fields: [{ key: 'host', label: '主机名', value: 'hsl-vm' }],
        build: function (v) { return D.script.host(v.host); },
      },
      {
        title: '设置时区',
        desc: '写入 /etc/timezone 与 /etc/localtime',
        fields: [{
          key: 'tz', label: '时区', type: 'select',
          options: [['Asia/Shanghai', 'Asia/Shanghai（中国）'], ['UTC', 'UTC'], ['Asia/Tokyo', 'Asia/Tokyo'], ['Europe/London', 'Europe/London'], ['America/New_York', 'America/New_York'], ['Asia/Kolkata', 'Asia/Kolkata']],
        }],
        build: function (v) { return D.script.tz(v.tz); },
      },
      {
        title: '设置 DNS',
        desc: '重写 /etc/resolv.conf',
        fields: [{ key: 'ip', label: 'DNS 地址', value: '223.5.5.5' }],
        build: function (v) { return D.script.dns(v.ip); },
      },
      {
        title: '开启 SSH',
        desc: '安装 openssh 并允许 root 登录',
        build: function () { return D.script.ssh(); },
        timeout: 240000,
      },
      {
        title: '安装 CA 证书',
        desc: '让 https / curl / wget 可用',
        build: function () { return D.script.ca(); },
        timeout: 240000,
      },
      {
        title: '设置键盘布局',
        desc: '写入系统键盘布局配置',
        fields: [{
          key: 'layout', label: '布局', type: 'select',
          options: [['us', 'us（美式）'], ['gb', 'gb'], ['de', 'de'], ['fr', 'fr'], ['jp', 'jp']],
        }],
        build: function (v) { return D.script.keyboard(v.layout); },
      },
      {
        title: '修复包管理器',
        desc: 'dpkg --configure -a / apt -f install：内置镜像有时留着半配置状态',
        build: function () { return D.script.repair(); },
        timeout: 180000,
      },
      {
        title: '查看磁盘占用',
        desc: 'df -h 与各目录体积',
        build: function () { return D.script.disk(); },
        timeout: 60000,
      },
      {
        title: '查看已安装软件包',
        desc: '按当前包管理器列出',
        build: function () { return D.script.pkgList(); },
        timeout: 60000,
      },
      {
        title: '清理包缓存',
        desc: '释放 apt / apk / pacman 缓存',
        build: function () { return D.script.clean(); },
        timeout: 120000,
      },
      {
        title: '升级系统',
        desc: 'update + upgrade（可能较久，输出在软件包窗口更清楚）',
        build: function () { return D.script.upgrade(); },
        timeout: 600000,
      },
    ];

    cmds.forEach(function (c) { grid.appendChild(cmdCard(grid, c)); });
  }

  /* ============================ 设置：桌面设置 ============================ */

  var DESKTOPS = [
    { id: 'console', name: '控制台（默认）', desc: '不装图形环境，保留 VGA 文本控制台与串口', script: 'console.sh', size: 0 },
    { id: 'tui', name: 'TUI 工具箱', desc: 'tmux / htop / mc / nano，在终端里分屏办公', script: 'tui.sh', size: 30 },
    { id: 'twm', name: 'X11 + TWM 极简', desc: 'Xorg + TWM + xterm，磁盘占用小，画面能进图形', script: 'twm.sh', size: 220 },
    { id: 'lxde', name: 'LXDE 轻量桌面', desc: '完整桌面（面板 / 文件管理器），需要 ≥1.5 GB 磁盘', script: 'lxde.sh', size: 1500 },
  ];

  function currentDesktop() {
    try { return localStorage.getItem('lih:desktop') || 'console'; } catch (e) { return 'console'; }
  }

  function renderDesktop(pane) {
    pane.textContent = '';
    var head = el('div', 'sys-head');
    head.appendChild(el('h3', '', '桌面设置'));
    head.appendChild(el('p', 'tiny',
      '选择一种桌面方案，点「开始配置」会把对应的 assets/desktop/*.sh 脚本注入 guest 执行。' +
      '脚本会按发行版自动选 apt / apk / pacman，输出实时显示在下面，也可以中途停止。'));
    pane.appendChild(head);

    var list = el('div', 'desk-list');
    pane.appendChild(list);
    var currentDesktopId = currentDesktop();
    function applyChoice(id) {
      var d = DESKTOPS.filter(function (x) { return x.id === id; })[0] || DESKTOPS[0];
      currentDesktopId = d.id;
      try { localStorage.setItem('lih:desktop', d.id); } catch (e) {}
      list.querySelectorAll('.desk-item').forEach(function (x) {
        var on = x.dataset.id === d.id;
        x.classList.toggle('on', on);
        var b = x.querySelector('button');
        if (b) { b.textContent = on ? '当前方案' : '选择'; b.disabled = on; }
      });
      note.textContent = '已选择：' + d.name + '。点「开始配置」把脚本跑进 guest。';
    }
    DESKTOPS.forEach(function (d) {
      var row = el('div', 'desk-item' + (currentDesktopId === d.id ? ' on' : ''));
      row.dataset.id = d.id;
      var info = el('div', 'desk-info');
      info.appendChild(el('b', '', d.name));
      info.appendChild(el('span', 'tiny', d.desc));
      var meta = el('span', 'desk-meta', d.size ? ('≈ ' + d.size + ' MB 磁盘') : '不占额外空间');
      row.appendChild(info);
      row.appendChild(meta);
      var pick = btn(currentDesktopId === d.id ? '当前方案' : '选择', 'tbtn', function () { applyChoice(d.id); });
      pick.disabled = currentDesktopId === d.id;
      row.appendChild(pick);
      row.addEventListener('click', function (e) {
        if (e.target.closest('button')) return;
        applyChoice(d.id);
      });
      list.appendChild(row);
    });

    var bar = el('div', 'desk-bar');
    var startBtn = btn('开始配置', 'primary', function () { runDesktop(currentDesktopId); });
    var stopBtn = btn('停止', '', function () { if (job) job.cancel(); stopBtn.disabled = true; });
    stopBtn.disabled = true;
    var guiBtn = btn('启动图形桌面', '', function () { startGui(); });
    var consoleBtn = btn('回到控制台', '', function () { toConsole(); });
    bar.appendChild(startBtn); bar.appendChild(stopBtn); bar.appendChild(guiBtn); bar.appendChild(consoleBtn);
    pane.appendChild(bar);

    var note = el('p', 'tiny', '当前：' + (DESKTOPS.filter(function (d) { return d.id === currentDesktopId; })[0] || DESKTOPS[0]).name);
    pane.appendChild(note);

    var log = el('pre', 'desk-log');
    log.textContent = '准备就绪。配置过程会在这里实时输出。';
    pane.appendChild(log);

    var job = null;
    function append(text) {
      log.textContent += text;
      log.scrollTop = log.scrollHeight;
    }

    function runDesktop(id) {
      if (!vmReady()) { toast('虚拟机还没有启动完成'); return; }
      var d = DESKTOPS.filter(function (x) { return x.id === id; })[0];
      if (!d) return;
      if (job) { toast('已有任务在跑'); return; }
      if (d.id === 'lxde' && !confirm('LXDE 需要 ≥1.5 GB 磁盘，内置 384 MB 镜像会被脚本拒绝。仍要继续？')) return;
      log.textContent = '';
      append('[lih] 读取 ' + d.script + ' …\n');
      fetch('assets/desktop/' + d.script, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (text) {
        append('[lih] 已注入 ' + text.length + ' 字节脚本，开始执行\n');
        startBtn.disabled = true; stopBtn.disabled = false;
        job = R.job({
          body: text, password: D.rootPassword(), title: d.name,
          timeout: 40 * 60 * 1000,
          onLine: function (s) { append(s); },
          onDone: function (r) {
            append('\n[lih] 结束：code=' + r.code + (r.extra ? ' ' + r.extra : '') + '\n');
            startBtn.disabled = false; stopBtn.disabled = true; job = null;
            if (r.code === 0) { try { localStorage.setItem('lih:desktop', d.id); } catch (e) {} toast(d.name + ' 配置完成'); }
            else toast('配置未完成，见日志');
          },
        });
      }).catch(function (e) {
        append('[lih] 读取脚本失败：' + (e && e.message || e) + '\n');
        toast('读取脚本失败，确认用 node server.js 打开页面');
      });
    }

    function startGui() {
      if (!vmReady()) { toast('虚拟机还没有启动完成'); return; }
      R.quick('chvt 7 2>/dev/null || true\nif command -v startx >/dev/null 2>&1; then\n  nohup startx -- vt7 >/var/log/lih-x.log 2>&1 &\n  echo "已在 tty7 启动 startx，日志 /var/log/lih-x.log"\nelse\n  echo "startx 不存在：先选一个图形桌面方案并配置"\nfi', { timeout: 30000 })
        .then(function (r) { log.textContent += '\n' + (r.out || '') + '\n'; toast(r.out ? r.out.split('\n')[0] : '已发送'); });
    }
    function toConsole() {
      if (!vmReady()) { toast('虚拟机还没有启动完成'); return; }
      R.quick('chvt 1 2>/dev/null || true; echo 已切到 tty1', { timeout: 15000 })
        .then(function (r) { log.textContent += '\n' + (r.out || '') + '\n'; });
    }
  }

  /* ============================ 设置：存储 / 磁盘改动 ============================ */

  function renderStorage(pane) {
    pane.textContent = '';
    var head = el('div', 'sys-head');
    head.appendChild(el('h3', '', '磁盘与存储'));
    head.appendChild(el('p', 'tiny',
      '客户机的写入按 256 字节块存在浏览器 IndexedDB 里。浏览器清理站点数据、换设备或开无痕窗口都可能让这些改动消失，' +
      '所以这里可以把改动导出成文件，之后导入恢复。'));
    pane.appendChild(head);

    var stats = el('p', 'tiny', '正在读取磁盘增量…');
    pane.appendChild(stats);
    var info = global.LihVM && global.LihVM.diskInfo ? global.LihVM.diskInfo() : null;
    if (info) stats.textContent = '已记录 ' + info.blocks + ' 块（约 ' + fmt(info.blocks * 256) + '），待写入 ' + info.pending + ' 块。';

    var row1 = el('div', 'set-row');
    row1.appendChild(el('span', '', '导出磁盘改动'));
    var exp = btn('导出 .lihdisk', 'primary', function () { exportDisk(); });
    row1.appendChild(exp);
    pane.appendChild(row1);
    pane.appendChild(el('p', 'tiny', '导出的是 IndexedDB 增量（不是整块 384 MB 镜像），体积取决于改过多少块，适合备份装好的软件与配置。'));

    var row2 = el('div', 'set-row');
    row2.appendChild(el('span', '', '导入磁盘改动'));
    var impLabel = el('label', 'tbtn', '选择 .lihdisk 文件');
    var file = document.createElement('input');
    file.type = 'file';
    file.accept = '.lihdisk,application/json,.json';
    file.style.display = 'none';
    impLabel.appendChild(file);
    row2.appendChild(impLabel);
    pane.appendChild(row2);
    var impState = el('p', 'tiny', '');
    pane.appendChild(impState);
    file.addEventListener('change', function () { if (file.files[0]) importDisk(file.files[0], impState); });

    var row3 = el('div', 'set-row');
    row3.appendChild(el('span', '', '重置虚拟机'));
    row3.appendChild(btn('清空全部本地数据', '', function () {
      if (!confirm('重置虚拟机？会删除本站全部本地数据：localStorage、Cookie、IndexedDB 磁盘与上传缓存、CacheStorage、Service Worker，然后重新加载。')) return;
      if (global.LihVM && global.LihVM.clearDisk) global.LihVM.clearDisk();
    }));
    pane.appendChild(row3);

    var row4 = el('div', 'set-row');
    row4.appendChild(el('span', '', '重启虚拟机'));
    row4.appendChild(btn('重启', '', function () { if (global.LihVM) global.LihVM.restart(); }));
    pane.appendChild(row4);
  }

  function exportDisk() {
    var vm = global.LihVM;
    if (!vm || !vm.diskExport) { toast('磁盘导出不可用'); return; }
    try {
      var data = vm.diskExport();
      if (!data.blocks.length) { toast('还没有磁盘改动可以导出'); return; }
      var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      var a = document.createElement('a');
      var stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = URL.createObjectURL(blob);
      a.download = 'hsl-' + data.distro + '-' + stamp + '.lihdisk';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
      toast('已导出 ' + data.blocks.length + ' 块（' + fmt(blob.size) + '）');
    } catch (e) { toast('导出失败：' + (e && e.message || e)); }
  }

  function importDisk(file, stateEl) {
    var vm = global.LihVM;
    if (!vm || !vm.diskImport) { toast('磁盘导入不可用'); if (stateEl) stateEl.textContent = '导入功能不可用'; return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || '{}'));
        if (!data || !Array.isArray(data.blocks) || !data.blocks.length) throw new Error('文件里没有磁盘块');
        if (data.distro && data.distro !== D.currentId()) {
          if (!confirm('这份备份来自「' + data.distro + '」，当前是「' + D.currentId() + '」。继续导入可能损坏文件系统，仍要继续？')) return;
        }
        if (!confirm('导入会替换当前浏览器里 ' + D.current().name + ' 的磁盘改动，继续？')) return;
        vm.diskImport(data).then(function (ok) {
          if (stateEl) stateEl.textContent = '已导入 ' + data.blocks.length + ' 块，正在重载…';
          toast('导入完成');
        }).catch(function (e) { if (stateEl) stateEl.textContent = '导入失败：' + e.message; });
      } catch (e) {
        if (stateEl) stateEl.textContent = '文件解析失败：' + (e && e.message || e);
      }
    };
    reader.readAsText(file);
  }

  /* ============================ 软件包管理器 ============================ */

  function pkgApp() {
    var NOT = '';

    function logHeading(box, text) {
      var line = el('div', 'pkg-log-line', text);
      box.appendChild(line);
      box.scrollTop = box.scrollHeight;
    }

    return {
      id: 'pkg', title: '软件包', icon: 'pkg', width: 760, height: 540,
      mount: function (body, api) {
        body.innerHTML = '';
        var wrap = el('div', 'pkg');
        var tabs = el('div', 'pkg-tabs');
        var pane = el('div', 'pkg-pane');
        wrap.appendChild(tabs);
        wrap.appendChild(pane);
        body.appendChild(wrap);

        var views = {
          install: function (p) { viewInstall(p); },
          search: function (p) { viewSearch(p); },
          upgrade: function (p) { viewUpgrade(p); },
        };
        [['install', '安装'], ['search', '搜索'], ['upgrade', '升级']].forEach(function (t) {
          var b = btn(t[1], '', function () {
            tabs.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); });
            b.classList.add('on');
            pane.textContent = '';
            views[t[0]] && views[t[0]](pane);
          });
          b.dataset.tab = t[0];
          tabs.appendChild(b);
        });
        setTimeout(function () { var f = tabs.querySelector('button'); if (f) f.click(); }, 0);

        function head(title, desc) {
          var h = el('div', 'sys-head');
          h.appendChild(el('h3', '', title));
          h.appendChild(el('p', 'tiny', desc));
          return h;
        }
        function logBox() {
          var box = el('pre', 'pkg-log');
          box.textContent = '就绪。';
          return box;
        }
        function append(box, s) { box.textContent += s; box.scrollTop = box.scrollHeight; }
        function reset(box) { box.textContent = ''; }

        function needVm(box) {
          if (!vmReady()) { append(box, '\n[lih] 虚拟机还没有启动完成，稍后再试。'); return true; }
          return false;
        }

        function viewInstall(p) {
          var job = null;
          p.appendChild(head('安装软件包',
            '输入包名与 root 密码：会自动先 ' + D.manager() + ' update，再安装。命令仍由 guest 执行，需要网络与可用源。'));
          var form = el('div', 'pkg-form');
          var name = el('input', 'field'); name.placeholder = '例如 curl / htop / nano';
          name.spellcheck = false;
          var pw = el('input', 'field'); pw.type = 'password'; pw.placeholder = 'root 密码（默认 root）';
          pw.value = D.rootPassword();
          form.appendChild(name); form.appendChild(pw);
          var go = btn('安装', 'primary', function () { run(); });
          var cancel = btn('停止', '', function () { if (job) { job.cancel(); job = null; go.disabled = false; cancel.disabled = true; } });
          cancel.disabled = true;
          form.appendChild(go);
          form.appendChild(cancel);
          p.appendChild(form);
          var hint = el('p', 'tiny', '安装 ' + D.current().name + ' 的包：' + D.family().update + ' && ' + D.family().install + ' <包名>');
          p.appendChild(hint);
          var box = logBox();
          p.appendChild(box);

          function run() {
            var names = String(name.value || '').trim().replace(/\s+/g, ' ');
            if (!/^[a-z0-9][a-z0-9+._-]{0,64}(\s+[a-z0-9][a-z0-9+._-]{0,64})*$/i.test(names)) { toast('包名不合法'); return; }
            if (needVm(box)) return;
            reset(box);
            append(box, '$ ' + D.family().update + '\n$ ' + D.family().install + ' ' + names + '\n\n');
            go.disabled = true; cancel.disabled = false;
            var body = D.family().update + ' && ' + D.script.repair() + ' && ' + D.family().install + ' ' + names;
            job = R.job({
              body: body, password: String(pw.value || ''), title: '安装 ' + names, timeout: 25 * 60 * 1000,
              onLine: function (s) { append(box, s); },
              onDone: function (r) {
                append(box, '\n[lih] 结束：code=' + r.code + '\n');
                go.disabled = false; cancel.disabled = true; job = null;
                if (r.code === 0) toast('安装完成：' + names);
              },
            });
          }
        }

        function viewSearch(p) {
          p.appendChild(head('搜索软件包',
            '按关键字搜索 ' + D.family().search + '，点结果可以直接带回安装页。'));
          var form = el('div', 'pkg-form');
          var kw = el('input', 'field'); kw.placeholder = '关键字，例如 python / editor';
          kw.spellcheck = false;
          form.appendChild(kw);
          var go = btn('搜索', 'primary', function () { run(); });
          form.appendChild(go);
          p.appendChild(form);
          var box = logBox();
          p.appendChild(box);

          function run() {
            var q = String(kw.value || '').trim();
            if (!/^[a-z0-9+._-]{1,40}$/i.test(q)) { toast('关键字太短或含非法字符'); return; }
            if (needVm(box)) return;
            reset(box); append(box, '搜索 ' + q + ' …\n');
            R.quick(D.family().search + ' ' + q + ' | head -60', { timeout: 90000, password: D.rootPassword() }).then(function (r) {
              reset(box);
              var lines = (r.out || '').split('\n').filter(Boolean);
              if (!lines.length) { append(box, '没有结果。'); return; }
              lines.forEach(function (line, i) {
                var row = el('button', 'pkg-hit', line);
                row.title = '点一下把首段包名带回安装页';
                row.addEventListener('click', function () {
                  var pkg = line.split(/[\s\-–—:]/)[0];
                  nameForInstall(pkg);
                });
                box.appendChild(row);
                if (i % 1 === 0) box.appendChild(document.createTextNode('\n'));
              });
            }).catch(function (e) { reset(box); append(box, '搜索失败：' + (e && e.message || e)); });
          }
        }

        function nameForInstall(pkg) {
          tabs.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === 'install'); });
          pane.textContent = '';
          viewInstall(pane);
          var inp = pane.querySelector('input.field');
          if (inp) { inp.value = pkg; inp.focus(); }
          toast('已带入包名：' + pkg);
        }

        function viewUpgrade(p) {
          p.appendChild(head('升级系统',
            '执行 ' + D.script.upgrade() + '。首次升级可能很久，输出会持续刷新。'));
          var bar = el('div', 'pkg-form');
          var pw = el('input', 'field'); pw.type = 'password'; pw.value = D.rootPassword(); pw.placeholder = 'root 密码';
          var go = btn('开始升级', 'primary', function () { run(); });
          var cancel = btn('停止', '', function () { if (job) { job.cancel(); job = null; go.disabled = false; } });
          cancel.disabled = true;
          bar.appendChild(pw); bar.appendChild(go); bar.appendChild(cancel);
          p.appendChild(bar);
          var box = logBox();
          p.appendChild(box);
          var job = null;

          function run() {
            if (needVm(box)) return;
            reset(box);
            append(box, '$ ' + D.script.upgrade() + '\n\n');
            go.disabled = true; cancel.disabled = false;
            job = R.job({
              body: D.script.upgrade(), password: String(pw.value || ''), title: '系统升级', timeout: 40 * 60 * 1000,
              onLine: function (s) { append(box, s); },
              onDone: function (r) {
                append(box, '\n[lih] 结束：code=' + r.code + '\n');
                go.disabled = false; cancel.disabled = true; job = null;
                if (r.code === 0) toast('系统升级完成');
              },
            });
          }
        }
      },
    };
  }

  /* ============================ 页面级快捷键 ============================ */

  function bindPageShortcuts() {
    document.addEventListener('keydown', function (e) {
      var t = e.target;
      var editable = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (editable) return;
      var key = String(e.key || '').toLowerCase();
      /* 页面级复制：终端里选了字也走这里；没选字时终端自己的 Ctrl+C 会发 ^C */
      if (e.ctrlKey && !e.altKey && !e.metaKey && key === 'c') {
        var sel = String(window.getSelection ? window.getSelection() : '');
        if (sel) {
          e.preventDefault();
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(sel).catch(function () {});
          else { try { document.execCommand('copy'); } catch (err) {} }
          toast('已复制选中内容');
        }
      }
      if (e.ctrlKey && !e.altKey && key === 'v' && !e.shiftKey) {
        var inTerm = t && t.closest && t.closest('.app-term, .term-wrap');
        if (inTerm && navigator.clipboard && navigator.clipboard.readText) {
          e.preventDefault();
          navigator.clipboard.readText().then(function (txt) {
            if (txt && global.VM) global.VM.send(txt.replace(/\r\n/g, '\r'));
          }).catch(function () {});
        }
      }
    }, true);
  }

  /* ============================ 初始化 ============================ */

  function init() {
    if (!global.LihApps) return;
    if (!global.LihApps.pkg) {
      var app = pkgApp();
      var at = global.LihApps.list.length;
      for (var i = 0; i < global.LihApps.list.length; i++) {
        if (global.LihApps.list[i].id === 'about') { at = i; break; }
      }
      global.LihApps.list.splice(at, 0, app);
      global.LihApps.pkg = app;
    }
    bindPageShortcuts();
  }

  global.LihSetup = {
    init: init,
    gate: gate,
    renderSystem: renderSystem,
    renderDesktop: renderDesktop,
    renderStorage: renderStorage,
    exportDisk: exportDisk,
    importDisk: importDisk,
    openChooser: function () { renderChooser(D.currentId(), function () { location.reload(); }); },
    desktops: DESKTOPS,
  };

  document.addEventListener('DOMContentLoaded', init);
})(window);
