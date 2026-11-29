#!/bin/sh
# HSL · 桌面方案：TUI 工具箱（终端里的「桌面」）
# 装 tmux / htop / mc / nano，给串口终端一个多窗口、文件管理器与监视器。
set -u
echo "== HSL 桌面方案：TUI 工具箱 =="

if command -v apt-get >/dev/null 2>&1; then PM=apt
elif command -v apk >/dev/null 2>&1; then PM=apk
elif command -v pacman >/dev/null 2>&1; then PM=pacman
else echo "找不到包管理器（apt/apk/pacman）"; exit 1; fi
echo "包管理器：$PM"

inst() {
  case "$PM" in
    apt) [ -f /etc/apt/sources.list ] && sed -i "s|^deb |# deb |" /etc/apt/sources.list
         apt-get update
         apt-get install -y --allow-change-held-packages perl perl-base perl-modules-5.36 libperl5.36 || true
         dpkg --configure -a || true
         apt-get -f install -y || true
         apt-get install -y --reinstall less >/dev/null 2>&1 || true
         DEBIAN_FRONTEND=noninteractive apt-get install -y "$@" ;;
    apk) apk update && apk add --no-cache "$@" ;;
    pacman) pacman -Sy --noconfirm "$@" ;;
  esac
}

inst tmux htop mc nano || { echo "安装失败：检查网络与换源"; exit 1; }

# 给 root 一个开箱即用的 tmux 配置：状态栏显示主机名与时间
if [ ! -f /root/.tmux.conf ]; then
  cat > /root/.tmux.conf <<'EOF'
set -g mouse on
set -g history-limit 4000
set -g status-right "#H  %H:%M"
set -g status-style "bg=colour236 fg=colour250"
EOF
fi

printf 'profile=tui\n' > /etc/lih-desktop-profile 2>/dev/null || true
echo "用法：tmux（多窗口）· mc（文件管理）· htop（进程）· nano（编辑）"
echo "完成。"
