#!/bin/sh
# HSL · 桌面方案：LXDE 轻量桌面
# 完整桌面（窗口、面板、文件管理器）。占用较大，先在磁盘检查剩余空间。
set -u
echo "== HSL 桌面方案：LXDE =="

if command -v apt-get >/dev/null 2>&1; then PM=apt
elif command -v apk >/dev/null 2>&1; then PM=apk
elif command -v pacman >/dev/null 2>&1; then PM=pacman
else echo "找不到包管理器（apt/apk/pacman）"; exit 1; fi

FREE_KB=$(df -k / 2>/dev/null | awk 'NR==2{print $4}')
NEED_KB=$((1500 * 1024))
echo "根分区可用：$((FREE_KB / 1024)) MB，LXDE 至少需要约 $((NEED_KB / 1024)) MB"
if [ "${FREE_KB:-0}" -lt "$NEED_KB" ]; then
  echo "空间不足：内置 384 MB 磁盘装不下 LXDE。"
  echo "建议：改用「X11 + TWM」方案，或清除磁盘改动后换更大的镜像"
  echo "（设置 → 存储 → 导出/导入磁盘改动，或换发行版镜像）。"
  exit 75
fi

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

case "$PM" in
  apt) inst lxde-core lxterminal xinit xserver-xorg x11-xserver-utils ;;
  apk) inst lxde-common lxterminal xorg-server xinit ;;
  pacman) inst lxde lxterminal xorg-server xorg-xinit ;;
esac || { echo "安装失败：检查网络、换源或磁盘空间"; exit 1; }

cat > /root/.xinitrc <<'EOF'
#!/bin/sh
exec startlxde
EOF
chmod +x /root/.xinitrc

printf 'profile=lxde\n' > /etc/lih-desktop-profile 2>/dev/null || true
echo "启动方式：startx -- vt7，或在「虚拟机屏幕」点「切到图形桌面」。"
echo "完成。"
