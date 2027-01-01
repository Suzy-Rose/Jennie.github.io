# 凌绝顶

每天打卡的学习计划小程序：今天的诗、一段学习、自己加的安排，点一下盖章。学一天上一级台阶，远处多露出一座山。

## 用 Docker 跑

```bash
docker compose up -d --build
docker compose exec app cat /data/password.txt   # 看口令
```

打开 `http://服务器IP:8090`。要在云服务器的安全组里放行 8090 端口。

| 想做什么 | 命令 |
| --- | --- |
| 自己定口令或换端口 | 在 `.env` 里写 `PASSWORD=新口令`、`PORT=8091`，再 `docker compose up -d` |
| 看日志 | `docker compose logs --tail 50` |
| 升级 | 换上新文件，再运行一次 `docker compose up -d --build`，记录都在 |
| 备份 | `docker compose cp app:/data ./beifen` |
| 卸载 | `docker compose down`（加 `-v` 会连记录一起删） |

每天第一次改动前会自动留一份备份在 `/data/backup`，保留 14 份。

拉不动 Docker 官方镜像时，在 `.env` 里写 `PYTHON_IMAGE=你能用的镜像地址`。不想用 Docker，直接 `python3 server.py` 也行（Python 3.7 以上）。

## 放进自己的学习内容

`my/plan.json` 不会进 Git。没有它也能用，只是没有课程清单。

```json
{
  "name": "英语",
  "stages": [{"id": "a", "a": "2027-01-01", "b": "2027-01-20", "t": "语法", "d": "先学最常用的", "steps": ["第 1 课", "第 2 课"]}],
  "items": {"x1": {"t": "报名", "d": "2027-01-15", "h": "", "rep": ""}},
  "goals": {"y-2027": {"t": "今年的目标"}}
}
```

`items` 和 `goals` 只在第一次启动时放进去，之后在页面上改。

## 用 HTTPS

直接用 IP 访问是不加密的，口令别和其他账号用同一个。有域名的话让 nginx 转发到 `127.0.0.1:8090`，并加上 `proxy_set_header X-Forwarded-Proto $scheme;`。
