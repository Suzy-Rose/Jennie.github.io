#!/usr/bin/env bash
# 装成开机自启的服务。用法：sudo bash server/install.sh [端口]    重复运行就是升级，数据不会丢。
set -euo pipefail
APP=/opt/xiaochufang DATA=/var/lib/xiaochufang UNIT=/etc/systemd/system/xiaochufang.service
SRC="$(cd "$(dirname "$0")/.." && pwd)"
OLD="$(sed -n 's/^Environment=PORT=//p' "$UNIT" 2>/dev/null || true)"
PORT="${1:-${OLD:-8080}}"

[ "$(id -u)" = 0 ] || { echo "请用 sudo 运行：sudo bash server/install.sh"; exit 1; }
[[ "$PORT" =~ ^[0-9]+$ ]] && [ "$PORT" -ge 1 ] && [ "$PORT" -le 65535 ] || { echo "端口不对：$PORT"; exit 1; }
command -v systemctl >/dev/null || { echo "这台机器没有 systemd，请直接运行：python3 server/server.py"; exit 1; }
PY="$(command -v python3 || true)"
[ -n "$PY" ] && "$PY" -c 'import sys; sys.exit(sys.version_info < (3, 6))' || { echo "需要 Python 3.6 以上。Ubuntu/Debian：apt install python3    CentOS/阿里云：yum install python3"; exit 1; }

# 端口被别的程序占着就先停下（自己的旧版本占着不算）
if [ "$PORT" != "$OLD" ] && ! "$PY" -c "
import socket
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('0.0.0.0', $PORT))" 2>/dev/null; then
  echo "端口 $PORT 已经被别的程序占用，换一个试试：sudo bash server/install.sh 8090"; exit 1
fi

id xiaochufang >/dev/null 2>&1 || useradd --system --no-create-home --shell "$(command -v nologin || echo /bin/false)" xiaochufang
if [ "$SRC" != "$APP" ]; then
  mkdir -p "$APP/server" "$APP/docs"
  cp -r "$SRC"/docs/. "$APP/docs/"
  cp "$SRC"/server/{server.py,install.sh,README.md} "$APP/server/"
fi
chmod -R a+rX "$APP"
mkdir -p "$DATA"; chown -R xiaochufang: "$DATA"; chmod 700 "$DATA"

cat > "$UNIT" <<UNITEOF
[Unit]
Description=xiaochufang kitchen menu
After=network.target

[Service]
User=xiaochufang
Environment=PORT=$PORT
Environment=DATA_DIR=$DATA
ExecStart=$PY $APP/server/server.py
Restart=always
RestartSec=3
AmbientCapabilities=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNITEOF
systemctl daemon-reload
systemctl enable xiaochufang >/dev/null 2>&1
systemctl restart xiaochufang

for _ in 1 2 3 4 5 6 7 8 9 10; do
  if "$PY" -c "import sys, urllib.request as u; sys.exit(b'kitchen-server' not in u.urlopen('http://127.0.0.1:$PORT/', timeout=2).read())" 2>/dev/null; then
    echo; echo "装好了！"
    echo "  网址：http://你的服务器公网IP:$PORT"
    echo "  口令：$(cat "$DATA/password.txt")"
    if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q '^Status: active'; then
      echo; echo "这台机器开着 ufw 防火墙，还要放行端口：sudo ufw allow $PORT/tcp"
    fi
    echo; echo "手机打不开的话，去云服务器控制台的“安全组/防火墙”放行 TCP $PORT 端口。"
    exit 0
  fi
  sleep 1
done
echo "没有启动成功，最近的日志："; journalctl -u xiaochufang -n 20 --no-pager; exit 1
