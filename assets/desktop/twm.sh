#!/bin/sh
# HSL · 桌面方案：X11 + TWM 极简图形桌面
# 只装 X 服务、TWM 窗口管理器与 xterm，适合 384 MB 磁盘 / 小内存的虚拟机。
set -u
echo "== HSL 桌面方案：X11 + TWM =="

if command -v apt-get >/dev/null 2>&1; then PM=apt
elif command -v apk >/dev/null 2>&1; then PM=apk
elif command -v pacman >/dev/null 2>&1; then PM=pacman
else echo "找不到包管理器（apt/apk/pacman）"; exit 1; fi

FREE_KB=$(df -k / 2>/dev/null | awk 'NR==2{print $4}')
NEED_KB=$((90 * 1024))
echo "根分区可用：$((FREE_KB / 1024)) MB，X11+TWM 精简安装至少需要约 $((NEED_KB / 1024)) MB"
if [ "${FREE_KB:-0}" -lt "$NEED_KB" ]; then
  echo "空间不足：先清理包缓存（设置 → 系统配置 → 清理包缓存），或换更大的磁盘镜像。"
  exit 75
fi

inst() {
  case "$PM" in
    apt) apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y "$@" ;;
    apk) apk update && apk add --no-cache "$@" ;;
    pacman) pacman -Sy --noconfirm "$@" ;;
  esac
}

case "$PM" in
  apt) [ -f /etc/apt/sources.list ] && sed -i "s|^deb |# deb |" /etc/apt/sources.list
       apt-get update
       apt-get install -y --allow-change-held-packages perl perl-base perl-modules-5.36 libperl5.36 || true
       dpkg --configure -a || true
       apt-get -f install -y || true
       apt-get install -y --reinstall less >/dev/null 2>&1 || true
       DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        xserver-xorg-core xserver-xorg-video-vesa xserver-xorg-video-fbdev xserver-xorg-input-libinput \
        xinit xterm twm x11-xserver-utils xfonts-base ;;
  apk) inst xorg-server xinit xterm twm xf86-video-vesa xf86-input-libinput xdpyinfo xrandr ;;
  pacman) inst xorg-server xorg-xinit xterm twm xf86-video-vesa xorg-xrandr ;;
esac || { echo "安装失败：多为磁盘不足或源不可用，先清理包缓存再试（df -h 看余量）"; exit 1; }
# 安装包缓存很占空间：装完立刻清掉，给 rootfs 留余量
apt-get clean 2>/dev/null || true
rm -rf /var/cache/apk/* 2>/dev/null || true

cat > /root/.xinitrc <<'EOF'
#!/bin/sh
xrdb -merge /root/.Xresources 2>/dev/null || true
twm &
xterm -geometry 100x32+30+30 -fa "Monospace" -fs 11 &
wait
EOF
chmod +x /root/.xinitrc
cat > /root/.Xresources <<'EOF'
XTerm*faceName: Monospace
XTerm*faceSize: 11
XTerm*background: #12100f
XTerm*foreground: #e8e6e3
EOF

if ! grep -q 'HSL X11' /root/.profile 2>/dev/null; then
  printf '\n# HSL X11：登录串口后可用 startx 进入图形桌面\n[ -z "$DISPLAY" ] && [ "$(tty)" = "/dev/tty1" ] && startx -- vt1\n' >> /root/.profile
fi

printf 'profile=twm\n' > /etc/lih-desktop-profile 2>/dev/null || true

echo "启动方式："
echo "  1) 终端里执行  startx -- vt7"
echo "  2) 或在「虚拟机屏幕」窗口点「切到图形桌面」（执行 chvt 7）"
echo "完成。"
