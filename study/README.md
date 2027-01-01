# 凌绝顶

每天打卡的学习计划小程序。

- **说一句就排好**：上午去医院、下午三点开会、晚上背首诗……一口气说完，自动拆成一件件，排进空着的时间，点头了才存。
- **读 Anki**：在 Anki 里背了诗、做了卡，这里自动打卡；下一首诗、还剩多少张，也从 Anki 里来。
- **山顶**：一个人站在山尖看云海，跟着早晚变光，跟着手机变浅色深色，学得越久云退得越低。也能换成自己的照片。

## 用 Docker 装

```bash
bash install.sh
```

它会自己挑一个没被占用的端口（先试 1533，泰山的高度），启动以后把网址和口令打印出来。云服务器要在安全组里放行这个端口。升级也是这一句，记录都在。一共两个容器，平时加起来占 100 MB 左右的内存。

| 想做什么 | 命令 |
| --- | --- |
| 自己定口令或端口 | 在 `.env` 里写 `PASSWORD=新口令`、`PORT=端口`，再 `bash install.sh` |
| 看口令 | `docker exec lingjueding cat /data/password.txt` |
| 看日志 | `docker logs --tail 50 lingjueding` |
| 备份 | `docker cp lingjueding:/data ./beifen`，Anki 的卡片是 `docker cp lingjueding-anki:/anki ./beifen-anki` |
| 不用 Anki | 在 `.env` 里写 `ANKI=off`，再 `bash install.sh` |
| 卸载 | `docker compose down`（加 `-v` 会连记录一起删） |

每天第一次改动前会自动留一份备份在 `/data/backup`，保留 14 份。不想用 Docker，直接 `python3 server.py` 也行（Python 3.10 以上，不用装别的库）。

## 连上 Anki

`anki` 这个容器跑的是 Anki 官方自带的同步服务，手机和电脑上的 Anki 都能拿它当同步服务器，代替 AnkiWeb。登录小程序，点首页的「连上 Anki」，里面有地址、用户名和口令，照着填进 Anki 的「自定义同步服务器」就行，不用另外放行端口。

- 第一次同步要选「上传」，把手机里的卡片传上来；选「下载」会拿空的盖掉手机里的。
- iPhone 上的 Anki（AnkiMobile）要手动点同步，点完几秒钟这边就更新。服务器在家里的局域网时，还要在 iPhone 的设置里允许 Anki 用「本地网络」。
- 只读，不改卡片：读进度时先复制一份再打开。
- 想换回 AnkiWeb，把那个地址删掉就行。

哪个牌组是什么，写在 `my/plan.json` 里，都是正则：`"anki": {"poem": "古诗", "skip": "复习", "study": "英语"}`。`poem` 里一个小牌组算一首诗，名字对到 `skip` 的不算；`study` 那些牌组当天做满十分钟就算学过。不写也能用，只显示还剩多少张。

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

`items` 和 `goals` 只在第一次启动时放进去，之后在页面上改。还可以加一行 `"words": "单词|听力"`，话里带这些词的，排计划时就算「学习」。

## 资讯是怎么来的

`news` 里写上公告栏的列表页，服务器每隔 `every` 分钟去看一次（北京时间夜里两小时一次），只留标题对得上 `want` 的。标题对上 `hot` 的算重点：会出现在首页，还会从正文里摘出报名、笔试这些时间，原句附在旁边，方便核对。哪个来源打不开，页面上会直说。有的栏目每年换一个网址，年份那里写 `{year}`，今年和去年的都会看。

想让手机也响一声，就在资讯页底部填 Bark 的链接。推送里只写「有新公告了」，不写是什么。

## 用 HTTPS

直接用 IP 访问是不加密的，同一个网络里的人有可能看到口令，所以口令别和其他账号用同一个。有域名的话让 nginx 转发到 `127.0.0.1:端口`，并加上这几行：

```nginx
proxy_set_header Host $host;
proxy_set_header X-Forwarded-Proto $scheme;
client_max_body_size 400m;      # Anki 第一次要传整个牌组
proxy_request_buffering off;
ssl_protocols TLSv1.2 TLSv1.3;  # iPhone 上的 Anki 要用到 TLS 1.2
```

换成 https 以后，Anki 里的地址也要跟着改成新的。
