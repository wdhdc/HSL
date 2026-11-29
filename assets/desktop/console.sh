#!/bin/sh
# HSL · 桌面方案：纯控制台（不安装图形环境）
# 作用：把默认启动目标收回控制台，保留串口与 VGA 文本终端。
set -u
echo "== HSL 桌面方案：控制台 =="
if command -v systemctl >/dev/null 2>&1; then
  systemctl set-default multi-user.target 2>/dev/null || true
fi
printf 'profile=console\n' > /etc/lih-desktop-profile 2>/dev/null || true
echo "保持控制台模式：tty1 为 VGA 文本终端，ttyS0 为串口。"
echo "完成。"
