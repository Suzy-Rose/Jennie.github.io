#!/usr/bin/env bash
# 装上或升级凌绝顶：挑一个没被占用的端口，启动，再告诉你网址和口令。可以反复运行，记录不会丢。
set -u
cd "$(dirname "$0")" || exit 1
say() { printf '%s\n' "$*"; }

command -v docker >/dev/null || { say '这台服务器上还没有 Docker，先装好再来。'; exit 1; }
D=docker
docker info >/dev/null 2>&1 || D='sudo docker'
$D info >/dev/null 2>&1 || { say '连不上 Docker。确认它在运行，并且你的账号能用 sudo。'; exit 1; }
if $D compose version >/dev/null 2>&1; then C="$D compose"
elif command -v docker-compose >/dev/null; then C="${D%docker}docker-compose"
else say '缺少 docker compose 插件，先装上它再来。'; exit 1; fi

mkdir -p my && touch .env && chmod 600 .env
conf() { sed -n "s/^$1=//p" .env | tail -n 1; }
put() { ( umask 077; { grep -v "^$1=" .env; printf '%s=%s\n' "$1" "$2"; } > .env.new ); mv .env.new .env; }
build() { $C build "$1" >build.log 2>&1; }
# 等一个容器回话：wait_for 容器名 端口
wait_for() {
  for _ in $(seq 30); do
    $D exec "$1" python -c "import urllib.request as u;u.build_opener(u.ProxyHandler({})).open('http://127.0.0.1:$2/health',timeout=3)" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

mine=$($D port lingjueding 1533/tcp 2>/dev/null | sed -n 's/.*://p' | head -n 1)   # 自己正在用的端口
taken=" $( { ss -ltnH 2>/dev/null || netstat -ltn 2>/dev/null; } | awk '{print $4}' | sed 's/.*[:.]//' | tr '\n' ' ')$(
  $D ps --format '{{.Ports}}' 2>/dev/null | grep -oE ':[0-9]+(-[0-9]+)?->' | tr -d ':>' | tr '\n' ' ' | sed 's/- / /g') "
used() {
  [ "$1" = "$mine" ] && return 1
  case "$taken" in *" $1 "*) return 0 ;; esac
  (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

say '正在准备，第一次大约要两三分钟。'
if ! build app; then
  say '官方镜像下载不顺，换一个地址再试。'
  put PYTHON_IMAGE public.ecr.aws/docker/library/python:3.13-alpine
  build app || { tail -n 15 build.log; say '还是没下载成功。把上面这几行发过来看看。'; exit 1; }
fi

# Anki 的同步服务单独装，装不上也不耽误打卡。.env 里写 ANKI=off 就不装
anki=''
if [ "$(conf ANKI)" = off ]; then
  $C stop anki >/dev/null 2>&1
else
  [ -n "$(conf ANKI_PASSWORD)" ] || put ANKI_PASSWORD "$(LC_ALL=C tr -dc 0-9 </dev/urandom | head -c 12 | sed 's/..../&-/g;s/-$//')"
  if ! build anki; then
    say 'Anki 那部分下载不顺，也换一个地址再试。'
    put ANKI_IMAGE public.ecr.aws/docker/library/python:3.13-slim
    put PIP_INDEX_URL https://pypi.tuna.tsinghua.edu.cn/simple   # 每个包都核对指纹，换地址也不会拿到别的东西
    build anki
  fi && $C up -d anki >>build.log 2>&1 && wait_for lingjueding-anki 27702 && anki=1
  [ -n "$anki" ] || { mv -f build.log anki.log; $C logs --tail 20 anki >>anki.log 2>&1; $C stop anki >/dev/null 2>&1; }
  put ANKI "${anki:+anki}"
fi

port=''
for p in $(conf PORT) 1533 8190 8290 8390 9533 15330 25330; do
  used "$p" && { say "$p 端口已经有别的程序在用，换一个。"; continue; }
  put PORT "$p"
  if $C up -d app >>build.log 2>&1; then port=$p; break; fi
  grep -qiE 'already allocated|already in use|failed to bind' build.log || break
  say "$p 端口占不上，换一个。"
done
[ -n "$port" ] || { tail -n 15 build.log; say '没启动起来。把上面这几行发过来看看。'; exit 1; }
wait_for lingjueding 1533 || { $C logs --tail 20 app; say '启动后没有回应。把上面这几行发过来看看。'; exit 1; }
rm -f build.log

news=''
if grep -q '"sources"' my/plan.json 2>/dev/null; then
  say '启动好了，正在查第一遍资讯，最多等一分钟。'
  for _ in $(seq 30); do
    news=$($D exec lingjueding python -c "
import json, os
f = '/data/news.json'
d = json.load(open(f)) if os.path.exists(f) and os.path.getmtime(f) > os.stat('/proc/1').st_mtime else {'busy': 1}
if not d['busy']:
    print('，'.join(s['n'] + (' 打不开' if not s['ok'] else ' 部分能打开' if s['miss'] else ' 能打开') for s in d['src']))" 2>/dev/null)
    [ -n "$news" ] && break
    sleep 2
  done
  news=${news:-还没查完，过一会儿在资讯页看}
fi

say ''
say '装好了。'
say "网址：http://你的服务器IP:$port"
if [ -n "$(conf PASSWORD)" ]; then say '口令：你自己在 .env 里设的那个'
else say "口令：$($D exec lingjueding cat /data/password.txt)"; fi
[ -z "$news" ] || say "资讯来源：$news"
if [ -n "$anki" ]; then say 'Anki：打开网址登录，点首页的「连上 Anki」，照着填一次就行'
elif [ "$(conf ANKI)" != off ]; then say 'Anki：这部分这次没装上，别的都能用。过会儿再运行一次 bash install.sh；还不行就把 anki.log 发过来看看'; fi
say "手机打不开的话，去云服务器的安全组（防火墙）里放行 TCP $port。"
