/* Linux in HTML · 发行版配置层
 * 把「引导参数 / 登录方式 / 包管理器 / 换源 / 常见系统配置命令」按发行版收敛到一处，
 * 桌面、设置、软件包管理器都只认这里给出的命令，不再各自硬编码 apt。
 * Alpine / Arch 需要用户提供 v86 能跑的 i386(x86) 镜像，仓库只内置 Debian 12。
 */
(function (global) {
  'use strict';

  var LS_ID = 'lih:distro';
  var LS_IMG = 'lih:distro:img:';
  var LS_PW = 'lih:rootpw';

  function readJSON(key, def) {
    try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? def : v; } catch (e) { return def; }
  }
  function writeJSON(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {}
  }
  function shq(s) { return "'" + String(s == null ? '' : s).replace(/'/g, "'\\''") + "'"; }
  function b64(text) {
    /* 脚本走 base64 注入，避免串口里被引号 / 换行 / 中文折腾 */
    return btoa(unescape(encodeURIComponent(text)));
  }

  /* ------------------------------ 发行版家族 ------------------------------ */

  var FAMILIES = {
    debian: {
      label: 'Debian / Ubuntu',
      manager: 'apt',
      update: 'apt-get update',
      install: 'DEBIAN_FRONTEND=noninteractive apt-get install -y',
      search: 'apt-cache search',
      upgrade: 'DEBIAN_FRONTEND=noninteractive apt-get upgrade -y',
      clean: 'apt-get clean && apt-get autoremove -y',
      list: 'dpkg -l | awk \'/^ii/{print $2" "$3}\'',
      mirrors: [
        ['aliyun', '阿里云', 'http://mirrors.aliyun.com/debian'],
        ['tuna', '清华 TUNA', 'https://mirrors.tuna.tsinghua.edu.cn/debian'],
        ['ustc', '中科大', 'https://mirrors.ustc.edu.cn/debian'],
        ['huawei', '华为云', 'https://repo.huaweicloud.com/debian'],
        ['official', 'Debian 官方', 'http://deb.debian.org/debian'],
      ],
    },
    alpine: {
      label: 'Alpine / apk',
      manager: 'apk',
      update: 'apk update',
      install: 'apk add --no-cache',
      search: 'apk search -v',
      upgrade: 'apk upgrade',
      clean: 'rm -rf /var/cache/apk/*',
      list: 'apk info -v',
      mirrors: [
        ['aliyun', '阿里云', 'https://mirrors.aliyun.com/alpine'],
        ['tuna', '清华 TUNA', 'https://mirrors.tuna.tsinghua.edu.cn/alpine'],
        ['ustc', '中科大', 'https://mirrors.ustc.edu.cn/alpine'],
        ['official', 'Alpine 官方', 'https://dl-cdn.alpinelinux.org/alpine'],
      ],
    },
    arch: {
      label: 'Arch Linux 32 / pacman',
      manager: 'pacman',
      update: 'pacman -Sy --noconfirm',
      install: 'pacman -S --noconfirm',
      search: 'pacman -Ss',
      upgrade: 'pacman -Syu --noconfirm',
      clean: 'pacman -Sc --noconfirm',
      list: 'pacman -Q',
      mirrors: [
        ['tuna', '清华 TUNA', 'https://mirrors.tuna.tsinghua.edu.cn/archlinux32'],
        ['ustc', '中科大', 'https://mirrors.ustc.edu.cn/archlinux32'],
        ['aliyun', '阿里云', 'https://mirrors.aliyun.com/archlinux'],
        ['official', 'Arch 官方', 'https://geo.mirror.pkgbuild.com'],
      ],
    },
  };

  /* ------------------------------ 发行版清单 ------------------------------ */

  var DISTROS = [
    {
      id: 'debian', name: 'Debian 12', sub: 'bookworm · i386 · 内置镜像',
      family: 'debian', builtin: true, badge: '内置',
      login: { user: 'root', password: 'root', asksPassword: true },
      prompt: /#\s*$/,
      boot: {
        mode: 'kernel',
        kernel: 'images/vmlinuz',
        initrd: 'images/initrd.img',
        disk: 'images/disk.img.zst',
        sizeMB: 384,
        parts: true,
        chunkMB: 2,
        cmdline: 'console=tty0 console=ttyS0,115200 root=/dev/sda rw',
      },
      note: '仓库自带完整镜像，开箱即用。',
    },
    {
      id: 'custom', name: '自定义镜像', sub: '本地文件 / 直链 · 自备 i386 内核与磁盘',
      family: 'debian', builtin: false, badge: '导入',
      login: { user: 'root', password: 'root', asksPassword: true },
      prompt: /#\s*$/,
      boot: { mode: 'kernel', sizeMB: 1024, parts: false, cmdline: 'console=tty0 console=ttyS0,115200 root=/dev/sda rw' },
      note: '把本机的 bzImage / initrd / 磁盘镜像选进来，或填可跨域的直链。文件只存在这个浏览器里，不会上传。',
    },
    {
      id: 'alpine', name: 'Alpine Linux', sub: 'x86 (i386) · apk · 需自备镜像',
      family: 'alpine', builtin: false, badge: '需镜像',
      login: { user: 'root', password: '', asksPassword: false },
      prompt: /#\s*$/,
      boot: { mode: 'kernel', sizeMB: 1024, parts: false, cmdline: 'console=ttyS0,115200 root=/dev/sda rw' },
      note: '轻量，apk 包管理。v86 只模拟 32 位 x86，必须用 i386/x86 镜像（不能 x86_64）。',
    },
    {
      id: 'arch', name: 'Arch Linux 32', sub: 'i686 · pacman · 需自备镜像',
      family: 'arch', builtin: false, badge: '需镜像',
      login: { user: 'root', password: 'root', asksPassword: true },
      prompt: /#\s*$/,
      boot: { mode: 'kernel', sizeMB: 2048, parts: false, cmdline: 'console=ttyS0,115200 root=/dev/sda rw' },
      note: '滚动更新，pacman 包管理。请使用 archlinux32 的 i686 镜像；v86 不支持 x86_64。',
    },
  ];

  function byId(id) {
    for (var i = 0; i < DISTROS.length; i++) if (DISTROS[i].id === id) return DISTROS[i];
    return DISTROS[0];
  }

  function currentId() {
    var v = '';
    try { v = localStorage.getItem(LS_ID) || ''; } catch (e) {}
    return byId(v || 'debian').id;
  }
  function setCurrent(id) {
    try { localStorage.setItem(LS_ID, byId(id).id); } catch (e) {}
    /* 引导缓存按发行版隔离：换系统必须重新按新镜像引导 */
  }
  function current() { return byId(currentId()); }
  function family() { return FAMILIES[current().family] || FAMILIES.debian; }

  function image(id) { return readJSON(LS_IMG + id, null); }
  function setImage(id, cfg) {
    if (!cfg) { try { localStorage.removeItem(LS_IMG + id); } catch (e) {} return; }
    writeJSON(LS_IMG + id, cfg);
  }
  function hasImage(id) {
    var d = byId(id);
    if (d.builtin) return true;
    var im = image(id);
    if (!im) return false;
    var L = im.local || {};
    var has = function (role, url) { return !!(L[role] || url); };
    var mode = im.mode || d.boot.mode;
    if (mode === 'iso') return has('iso', im.url);
    if (mode === 'disk') return has('disk', im.url);
    /* 内核模式：bzImage + 磁盘必需，initrd 可选（initramfs 编进内核或根文件系统直挂都能跑） */
    return has('kernel', im.kernel) && has('disk', im.disk || im.url);
  }

  /* ------------------------------ 引导参数 ------------------------------ */

  /* 返回 v86 需要的配置片段；A() 由 boot.js 传入，负责 assets 镜像前缀 */
  function bootConfig(A) {
    var d = current();
    var im = image(d.id);
    var b = d.boot;
    var mode = (im && im.mode) || b.mode;
    var cmdline = (im && im.cmdline) || b.cmdline;
    var cfg = { mode: mode, cmdline: cmdline, memoryMB: (im && im.memoryMB) || 256 };
    var src = function (u) { return u && !/^(https?:|wss?:|\/)/.test(u) ? A(u) : u; };

    if (d.builtin) {
      cfg.bzimage = src(b.kernel);
      cfg.initrd = src(b.initrd);
      cfg.hda = { url: src(b.disk), size: b.sizeMB * 1048576, async: true, use_parts: true, fixed_chunk_size: b.chunkMB * 1048576 };
      return cfg;
    }
    if (!im) return null;
    /* 本地文件用 local://<distro>:<role> 占位，boot.js 在启动前换成 blob: URL */
    var L = im.local || {};
    var u = function (role, url) {
      if (L[role]) return 'local://' + d.id + ':' + role;
      return url ? src(url) : null;
    };
    var MB = 1048576;
    /* 本地选进来的磁盘用真实字节数，避免用户填的 MB 和文件对不上把最后一块读越界 */
    var sizeOf = function (role) {
      var b = (im.localBytes && im.localBytes[role]) || 0;
      return b || (im.sizeMB || 512) * MB;
    };

    if (mode === 'iso') {
      var iso = u('iso', im.url);
      if (!iso) return null;
      cfg.cdrom = { url: iso };
      if (im.diskUrl) cfg.hda = { url: src(im.diskUrl), size: (im.sizeMB || 512) * MB, async: true };
      return cfg;
    }
    if (mode === 'disk') {
      var disk = u('disk', im.url);
      if (!disk) return null;
      cfg.hda = { url: disk, size: sizeOf('disk'), async: true, use_parts: !!im.parts };
      return cfg;
    }
    var kern = u('kernel', im.kernel);
    var hdd = u('disk', im.disk || im.url);
    if (!kern || !hdd) return null;
    cfg.bzimage = kern;
    var ini = u('initrd', im.initrd);
    if (ini) cfg.initrd = ini;
    cfg.hda = { url: hdd, size: sizeOf('disk'), async: true, use_parts: !!im.parts };
    return cfg;
  }

  function login() {
    var d = current();
    var im = image(d.id);
    return {
      user: (im && im.user) || d.login.user,
      password: (im && 'password' in im ? im.password : d.login.password),
      asksPassword: (im && 'asksPassword' in im ? im.asksPassword : d.login.asksPassword),
    };
  }

  function rootPassword() {
    try { return localStorage.getItem(LS_PW) || login().password || 'root'; } catch (e) { return login().password || 'root'; }
  }
  function setRootPassword(pw) {
    try { localStorage.setItem(LS_PW, pw || ''); } catch (e) {}
  }

  /* ------------------------------ 命令拼装 ------------------------------ */

  function mirrorUrl(id) {
    var fam = family();
    for (var i = 0; i < fam.mirrors.length; i++) if (fam.mirrors[i][0] === id) return fam.mirrors[i];
    return fam.mirrors[0];
  }

  /* 换源：按发行版真实的源文件写法 */
  function mirrorScript(mirrorId) {
    var m = mirrorUrl(mirrorId);
    var fam = current().family;
    if (fam === 'debian') {
      return [
        'M=' + shq(m[2]),
        'if [ -f /etc/apt/sources.list.d/debian.sources ]; then',
        '  sed -i "s|^URIs:.*|URIs: $M|" /etc/apt/sources.list.d/debian.sources',
        '  grep -q "^URIs:" /etc/apt/sources.list.d/debian.sources || printf "URIs: %s\\n" "$M" >> /etc/apt/sources.list.d/debian.sources',
        '  [ -f /etc/apt/sources.list ] && sed -i "s|^deb |# deb |" /etc/apt/sources.list',
        'else',
        '  printf "deb %s bookworm main contrib non-free non-free-firmware\\ndeb %s bookworm-updates main contrib non-free non-free-firmware\\ndeb %s bookworm-security main contrib non-free non-free-firmware\\n" "$M" "$M" "$M" > /etc/apt/sources.list',
        'fi',
        'echo "已切换到 ' + m[1] + '：$M"',
        'apt-get update',
      ].join('\n');
    }
    if (fam === 'alpine') {
      return [
        'M=' + shq(m[2]),
        'BR=$(cut -d. -f1,2 /etc/alpine-release 2>/dev/null || echo 3.20)',
        'V=v$BR',
        'printf "%s/%s/main\\n%s/%s/community\\n" "$M" "$V" "$M" "$V" > /etc/apk/repositories',
        'echo "已切换到 ' + m[1] + '：$M/$V"',
        'apk update',
      ].join('\n');
    }
    return [
      'M=' + shq(m[2]),
      'mkdir -p /etc/pacman.d',
      "printf 'Server = %s/$repo/os/$arch\\n' \"$M\" > /etc/pacman.d/mirrorlist",
      'echo "已切换到 ' + m[1] + '：$M"',
      'pacman -Sy --noconfirm',
    ].join('\n');
  }

  function addUserScript(name, password) {
    var fam = current().family;
    name = String(name || '').trim();
    if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(name)) return null;
    if (fam === 'debian') {
      return [
        'id ' + shq(name) + ' >/dev/null 2>&1 && { echo "用户 ' + name + ' 已存在"; exit 1; }',
        'adduser --disabled-password --gecos "" ' + shq(name),
        'printf "%s:%s\\n" ' + shq(name) + ' ' + shq(password) + ' | chpasswd',
        'command -v sudo >/dev/null 2>&1 || apt-get install -y sudo',
        'adduser ' + shq(name) + ' sudo 2>/dev/null || adduser ' + shq(name) + ' wheel 2>/dev/null || true',
        'echo "已创建用户 ' + name + '（可用 sudo）"',
      ].join('\n');
    }
    if (fam === 'alpine') {
      return [
        'id ' + shq(name) + ' >/dev/null 2>&1 && { echo "用户 ' + name + ' 已存在"; exit 1; }',
        'adduser -D -s /bin/sh ' + shq(name),
        'printf "%s:%s\\n" ' + shq(name) + ' ' + shq(password) + ' | chpasswd',
        'adduser ' + shq(name) + ' wheel 2>/dev/null || true',
        'echo "已创建用户 ' + name + '（wheel 组）"',
      ].join('\n');
    }
    return [
      'id ' + shq(name) + ' >/dev/null 2>&1 && { echo "用户 ' + name + ' 已存在"; exit 1; }',
      'useradd -m -s /bin/bash ' + shq(name),
      'printf "%s:%s\\n" ' + shq(name) + ' ' + shq(password) + ' | chpasswd',
      'usermod -aG wheel ' + shq(name) + ' 2>/dev/null || true',
      'echo "已创建用户 ' + name + '（wheel 组）"',
    ].join('\n');
  }

  function hostScript(host) {
    host = String(host || '').trim();
    if (!/^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/.test(host)) return null;
    return [
      'printf "%s\\n" ' + shq(host) + ' > /etc/hostname',
      'hostname ' + shq(host),
      'grep -q ' + shq(host) + ' /etc/hosts 2>/dev/null || printf "127.0.1.1 %s\\n" ' + shq(host) + ' >> /etc/hosts',
      'echo "主机名：$(hostname)"',
    ].join('\n');
  }

  function tzScript(tz) {
    tz = String(tz || '').trim();
    if (!/^[A-Za-z0-9_+/-]{1,40}$/.test(tz) || /\.\./.test(tz)) return null;
    var pre = current().family === 'alpine' ? 'command -v apk >/dev/null && apk add --no-cache tzdata >/dev/null 2>&1\n' : '';
    return pre + [
      'printf "%s\\n" ' + shq(tz) + ' > /etc/timezone',
      'if [ -e /usr/share/zoneinfo/' + tz + ' ]; then ln -sf /usr/share/zoneinfo/' + tz + ' /etc/localtime; else echo "缺少时区数据：' + tz + '"; fi',
      'date',
    ].join('\n');
  }

  function dnsScript(ip) {
    ip = String(ip || '').trim();
    if (!/^[0-9]{1,3}(\.[0-9]{1,3}){3}$/.test(ip)) return null;
    return [
      'printf "nameserver %s\\noptions timeout:2 attempts:2\\n" ' + shq(ip) + ' > /etc/resolv.conf',
      'echo "DNS：$(cat /etc/resolv.conf)"',
    ].join('\n');
  }

  function sshScript() {
    var fam = current().family;
    var enable = {
      debian: 'command -v apt-get >/dev/null && apt-get install -y openssh-server >/dev/null 2>&1\nservice ssh restart 2>/dev/null || /etc/init.d/ssh restart 2>/dev/null || true',
      alpine: 'apk add --no-cache openssh >/dev/null 2>&1\nssh-keygen -A >/dev/null 2>&1\nrc-service sshd restart 2>/dev/null || /usr/sbin/sshd 2>/dev/null || true',
      arch: 'pacman -S --noconfirm openssh >/dev/null 2>&1\nsystemctl enable --now sshd 2>/dev/null || /usr/bin/sshd 2>/dev/null || true',
    }[fam];
    return [
      'mkdir -p /etc/ssh',
      'touch /etc/ssh/sshd_config',
      'sed -i "s/^#\\?PermitRootLogin.*/PermitRootLogin yes/" /etc/ssh/sshd_config',
      'grep -q "^PermitRootLogin" /etc/ssh/sshd_config || echo "PermitRootLogin yes" >> /etc/ssh/sshd_config',
      enable,
      'echo "SSH 已配置（端口 22，允许 root 登录）"',
    ].join('\n');
  }

  function caScript() {
    var fam = current().family;
    if (fam === 'alpine') return 'apk add --no-cache ca-certificates && update-ca-certificates 2>/dev/null; echo "CA 证书已更新"';
    if (fam === 'arch') return 'pacman -S --noconfirm ca-certificates && trust extract-compat 2>/dev/null; echo "CA 证书已更新"';
    return 'DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates && update-ca-certificates; echo "CA 证书已更新"';
  }

  function keyboardScript(layout) {
    layout = String(layout || '').trim().toLowerCase();
    if (!/^[a-z]{2}(-[a-z0-9]+)?$/.test(layout)) return null;
    var fam = current().family;
    if (fam === 'arch') {
      return 'command -v localectl >/dev/null && localectl set-keymap ' + layout + '\necho "键盘布局：' + layout + '"';
    }
    if (fam === 'alpine') {
      return 'printf "KEYMAP=%s\\n" ' + shq(layout) + ' > /etc/conf.d/keymaps\nrc-service keymaps restart 2>/dev/null || true\necho "键盘布局：' + layout + '"';
    }
    return 'printf "XKBMODEL=\\"pc105\\"\\nXKBLAYOUT=\\"%s\\"\\n" ' + shq(layout) + ' | tee /etc/default/keyboard >/dev/null\necho "键盘布局：' + layout + '"';
  }

  function diskScript() {
    return 'df -h; echo; du -sh /usr /var /root /home /tmp 2>/dev/null | sort -h';
  }

  /* 内置镜像里 dpkg 可能留着半配置状态 / 缺包（ca-certificates、less 等），
     不先修好，后面任何 apt install 都会报 Unmet dependencies。 */
  function repairScript() {
    var fam = current().family;
    if (fam === 'debian') {
      return [
        'echo "== 修复 dpkg / apt 状态 =="',
        '[ -f /etc/apt/sources.list ] && sed -i "s|^deb |# deb |" /etc/apt/sources.list',
        'apt-get update 2>&1 | tail -3',
        'apt-get install -y --allow-change-held-packages perl perl-base perl-modules-5.36 libperl5.36 2>&1 | tail -3 || true',
        'dpkg --configure -a 2>&1 | tail -3 || true',
        'apt-get -f install -y 2>&1 | tail -3 || true',
        'apt-get install -y --reinstall less 2>&1 | tail -2 || true',
        'apt-get install -y ca-certificates iproute2 2>&1 | tail -2 || true',
        'apt-get -f install -y 2>&1 | tail -2 || true',
        'echo "== 修复结束，状态如下 =="',
        'dpkg --audit 2>&1 | head -8',
        'apt-get check 2>&1 | tail -2',
      ].join('\n');
    }
    if (fam === 'alpine') return 'apk fix 2>/dev/null || true; echo "apk 状态已修复"';
    return 'pacman -Dk 2>/dev/null || true; echo "pacman 数据库检查完成"';
  }

  function pkgListScript() { return family().list; }
  function cleanScript() { return family().clean; }
  function upgradeScript() { return family().update + ' && ' + repairScript() + ' && ' + family().upgrade; }

  /* ------------------------------ 脚本包装 ------------------------------ */

  /* 串口 shell 默认就是 root；万一不是 root，脚本自己用 sudo -S 提权一次（密码只写进 600 的临时文件） */
  function wrapScript(body, password) {
    return [
      '#!/bin/sh',
      'chmod 600 "$0" 2>/dev/null',
      'if [ "$(id -u)" != 0 ]; then',
      '  if ! command -v sudo >/dev/null 2>&1; then echo "[lih] 当前不是 root，且系统没有 sudo"; exit 77; fi',
      '  printf "%s\\n" ' + shq(password == null ? rootPassword() : password) + ' > /tmp/.lih-pw',
      '  chmod 600 /tmp/.lih-pw',
      '  sudo -S -p "" sh "$0" < /tmp/.lih-pw; rc=$?',
      '  rm -f /tmp/.lih-pw',
      '  exit $rc',
      'fi',
      'rm -f /tmp/.lih-pw 2>/dev/null',
      'export DEBIAN_FRONTEND=noninteractive',
      body,
      '',
    ].join('\n');
  }

  /* ------------------------------ guest 任务执行器 ------------------------------ */

  var RUN_SEQ = 0;

  function pushText(vm, path, text) {
    var data = b64(text);
    /* 串口命令行有长度限制，分块追加写，最稳 */
    var chunks = data.match(/[\s\S]{1,600}/g) || [''];
    var seq = vm.exec('rm -f ' + path + ' && : > ' + path + ' && echo READY', 10000);
    chunks.forEach(function (c) {
      seq = seq.then(function () {
        return vm.exec('printf %s ' + shq(c) + ' | base64 -d >> ' + path + ' && echo CHUNK', 12000);
      });
    });
    return seq.then(function () { return vm.exec('wc -c < ' + path, 8000); });
  }

  /* 后台长任务：写脚本 → nohup 跑 → 轮询日志文件（apt 输出不会把串口缓冲区撑爆） */
  function job(opts) {
    var vm = opts.vm || global.VM;
    var onLine = opts.onLine || function () {};
    var onDone = opts.onDone || function () {};
    var timeout = opts.timeout || 15 * 60 * 1000;
    var id = 'j' + (++RUN_SEQ) + '-' + Math.random().toString(36).slice(2, 6);
    var base = '/tmp/.lih-' + id;
    var script = base + '.sh', log = base + '.log', rc = base + '.rc', pid = base + '.pid';
    var cancelled = false, stopped = false, offset = 0, timer = 0, started = 0;

    function finish(code, extra) {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      onDone({ code: code, cancelled: cancelled, extra: extra || '' });
    }

    function poll() {
      if (stopped) return;
      if (Date.now() - started > timeout) {
        vm.exec('kill -TERM $(cat ' + pid + ') 2>/dev/null; echo TIMEOUT', 8000);
        finish('timeout');
        return;
      }
      /* 日志按「字节偏移」续读：vm.exec 返回的是清理过 ANSI 的文本，
         用字符长度累加会错位（apt 输出里常带 \r 与颜色），这里让 shell 报文件大小 */
      var CHUNK = 16000;
      vm.exec('SZ=$(wc -c < ' + log + ' 2>/dev/null || echo 0); tail -c +' + (offset + 1) + ' ' + log + ' 2>/dev/null | head -c ' + CHUNK + '; printf "\\n@@LIHSZ=%s\\n" "$SZ"', 10000)
        .then(function (r) {
          var out = r.out || '';
          var at = out.indexOf('@@LIHSZ=');
          var body = at >= 0 ? out.slice(0, at) : out;
          var m = at >= 0 ? out.slice(at).match(/@@LIHSZ=([0-9]+)/) : null;
          if (body) { onLine(body.replace(/\r/g, '')); }
          var total = m ? Number(m[1]) : 0;
          offset = Math.min(total, offset + Math.min(CHUNK, Math.max(0, total - offset)));
          if (m && total <= offset) {
            /* 文件读完，再看退出码 */
            vm.exec('cat ' + rc + ' 2>/dev/null', 6000).then(function (rr) {
              var code = (rr.out || '').trim();
              if (/^[0-9]+$/.test(code)) finish(Number(code));
              else timer = setTimeout(poll, 1200);
            }).catch(function () { timer = setTimeout(poll, 1200); });
          } else {
            timer = setTimeout(poll, 1200);
          }
        })
        .catch(function () { timer = setTimeout(poll, 2200); });
    }

    pushText(vm, script, wrapScript(opts.body, opts.password)).then(function () {
      return vm.exec('rm -f ' + log + ' ' + rc + ' ' + pid + '; ( sh ' + script + ' > ' + log + ' 2>&1; echo $? > ' + rc + ' ) & echo $! > ' + pid + '; echo STARTED', 12000);
    }).then(function (r) {
      if (!/STARTED/.test(r.out || '')) { finish('start-failed', r.out); return; }
      started = Date.now();
      onLine('[lih] 任务已启动：' + (opts.title || '脚本'));
      timer = setTimeout(poll, 900);
    }).catch(function (e) { finish('error', e && e.message || String(e)); });

    return {
      cancel: function () {
        if (stopped) return;
        cancelled = true;
        vm.exec('kill -TERM $(cat ' + pid + ') 2>/dev/null; echo CANCEL', 8000);
        finish('cancelled');
      },
      stop: function () { stopped = true; clearTimeout(timer); },
    };
  }

  /* 短命令：写脚本同步跑，直接拿回显 */
  function quick(body, opts) {
    var vm = (opts && opts.vm) || global.VM;
    var timeout = (opts && opts.timeout) || 30000;
    var id = 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    var path = '/tmp/.lih-' + id + '.sh';
    return pushText(vm, path, wrapScript(body, opts && opts.password)).then(function () {
      return vm.exec('sh ' + path + '; echo "[lih-rc=$?]"', timeout);
    }).then(function (r) {
      return { ok: /\[lih-rc=0\]/.test(r.out || ''), out: (r.out || '').replace(/\s*\[lih-rc=[0-9]+\]\s*$/, '').trim() };
    });
  }

  global.LihDistro = {
    list: DISTROS, families: FAMILIES,
    byId: byId, current: current, currentId: currentId, setCurrent: setCurrent,
    family: family, manager: function () { return family().manager; },
    mirrors: function () { return family().mirrors; },
    image: image, setImage: setImage, hasImage: hasImage,
    bootConfig: bootConfig, login: login,
    rootPassword: rootPassword, setRootPassword: setRootPassword,
    wrapScript: wrapScript,
    script: {
      mirror: mirrorScript, addUser: addUserScript, host: hostScript, tz: tzScript,
      dns: dnsScript, ssh: sshScript, ca: caScript, keyboard: keyboardScript,
      disk: diskScript, pkgList: pkgListScript, clean: cleanScript, upgrade: upgradeScript, repair: repairScript,
    },
  };

  global.LihRun = { job: job, quick: quick, pushText: pushText };
})(window);
