#!/bin/sh
# HSL · 启动 / 切换图形桌面
# 用法：start-gui.sh start | start-gui.sh console
set -u
ACTION="${1:-start}"

if [ "$ACTION" = "console" ]; then
  chvt 1 2>/dev/null || true
  echo "已切回 VGA 控制台（tty1）"
  exit 0
fi

if ! command -v startx >/dev/null 2>&1; then
  echo "没有找到 startx：桌面方案还没安装（设置 → 桌面设置）"
  exit 1
fi

if [ ! -f /root/.xinitrc ]; then
  printf '#!/bin/sh\nexec twm\n' > /root/.xinitrc
  chmod +x /root/.xinitrc
fi

chvt 7 2>/dev/null || true
nohup startx -- vt7 > /var/log/lih-x.log 2>&1 &
echo "已在 tty7 启动图形桌面；若画面仍是文本，点「虚拟机屏幕」里的「切到图形桌面」"
