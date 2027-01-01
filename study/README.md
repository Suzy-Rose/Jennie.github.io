# 凌绝顶

每天打卡的学习计划小程序：今天的诗、一段学习、自己加的安排，点一下就打卡。画面是站在山顶看到的群山和云海，跟着早晚变光，学得越久云退得越低。

## 用 Docker 装

```bash
bash install.sh
```

它会自己挑一个没被占用的端口（先试 1533，泰山的高度），启动以后把网址和口令打印出来。云服务器要在安全组里放行这个端口。升级也是这一句，记录都在。

| 想做什么 | 命令 |
| --- | --- |
| 自己定口令或端口 | 在 `.env` 里写 `PASSWORD=新口令`、`PORT=端口`，再 `bash install.sh` |
| 看口令 | `docker exec lingjueding cat /data/password.txt` |
| 看日志 | `docker logs --tail 50 lingjueding` |
| 备份 | `docker cp lingjueding:/data ./beifen` |
| 卸载 | `docker compose down`（加 `-v` 会连记录一起删） |

每天第一次改动前会自动留一份备份在 `/data/backup`，保留 14 份。不想用 Docker，直接 `python3 server.py` 也行（Python 3.10 以上，不用装别的库）。

## 放进自己的内容

`my/plan.json` 不会进 Git。没有它也能用，只是没有课程清单和资讯。

```json
{
  "name": "英语",
  "stages": [{"id": "a", "a": "2027-01-01", "b": "2027-01-20", "t": "语法", "d": "先学最常用的", "steps": ["第 1 课", "第 2 课"]}],
  "items": {"x1": {"t": "报名", "d": "2027-01-15", "h": "", "rep": ""}},
  "goals": {"y-2027": {"t": "今年的目标"}},
  "news": {
    "title": "考试资讯",
    "every": 20,
    "sources": [{"n": "官网", "u": "https://example.com/gonggao/", "off": 1}],
    "want": "考试|报名",
    "skip": "每日一练",
    "hot": ["报名.*通知$"],
    "kinds": {"考试": "考试"},
    "dates": {"报名": "报名时间", "笔试": "笔试.{0,10}时间"},
    "links": [["官网", "https://example.com/gonggao/"]]
  }
}
```

`items` 和 `goals` 只在第一次启动时放进去，之后在页面上改。

## 资讯是怎么来的

`news` 里写上公告栏的列表页，服务器每隔 `every` 分钟去看一次（北京时间夜里两小时一次），只留标题对得上 `want` 的。标题对上 `hot` 的算重点：会出现在首页，还会从正文里摘出报名、笔试这些时间，原句附在旁边，方便核对。哪个来源打不开，页面上会直说。

想让手机也响一声，就在资讯页底部填 Bark 的链接。推送里只写「有新公告了」，不写是什么。

## 用 HTTPS

直接用 IP 访问是不加密的，口令别和其他账号用同一个。有域名的话让 nginx 转发到 `127.0.0.1:端口`，并加上 `proxy_set_header Host $host;` 和 `proxy_set_header X-Forwarded-Proto $scheme;`。
