# 小厨房点菜 · 服务器版

两台手机共用一份菜单、订单、冰箱、评分和照片，自动同步。只需要 Python 3.6 以上，不用装别的东西。

菜单和订单存在服务器上，照片只存在手机里。

## 安装（Linux 服务器）

把整个文件夹传到服务器（`docs` 和 `server` 要放在一起），进入文件夹后运行：

```bash
sudo bash server/install.sh          # 默认 8080 端口
sudo bash server/install.sh 9000     # 想换端口就写在后面
```

装完会显示网址和口令。再去云服务器控制台的“安全组/防火墙”放行这个 TCP 端口，手机就能打开。

想先试一下，或者不是 Linux：`python3 server/server.py`，口令在 `server/data/password.txt`。

## 常用操作

| 想做什么 | 命令 |
| --- | --- |
| 看口令 | `sudo cat /var/lib/xiaochufang/password.txt` |
| 换口令 | 改上面那个文件，再重启；所有手机要重新输入 |
| 重启 | `sudo systemctl restart xiaochufang` |
| 看日志 | `sudo journalctl -u xiaochufang -n 50` |
| 升级 | 传上新文件，再运行一次 `install.sh`；开着的手机会自己换成新版 |
| 备份 | 复制整个 `/var/lib/xiaochufang` 文件夹 |
| 卸载 | `sudo systemctl disable --now xiaochufang`，再删 `/opt/xiaochufang` 和 `/etc/systemd/system/xiaochufang.service` |

菜单和订单每天自动留一份在 `/var/lib/xiaochufang/backup`，保留最近 14 份。

## 照片存在哪里

照片存在两个人的手机里，服务器只负责转手：一台手机拍了照片，先放到服务器的 `photos` 文件夹，另一台手机取走后马上删掉。对方一直没打开的话，最多放 30 天。

- 哪台手机缺照片（比如换了新手机），另一台手机打开小厨房时会自动补传给它。
- 服务器的备份里没有照片。要备份照片，在手机上点“我的”里的“备份到文件”。
- 两台手机都清了浏览器数据的话，照片就找不回来了。把小厨房放到手机桌面上用，更不容易丢。

## 抖音链接和截图怎么认

- **抖音链接**：粘贴的文字里能找到菜名就直接用。同时服务器会打开这条链接，读一遍完整的文案，把菜名认得更准，文案里写了配料和步骤也能一起带进来。服务器打不开抖音的话，就只看粘贴的文字，其他功能不受影响。
- **截图**：字在手机上认，截图不会传到服务器，也不用任何 AI 服务。每台手机第一次用时，会从自己的服务器下载认字的工具（大约 6 MB），以后没网也能用。iPhone 需要 iOS 16.4 以上。

用到的开源工具、图片和字体的来源与许可：`docs/ocr/LICENSES.txt`、`docs/pic/CREDITS.txt`、`docs/font/OFL.txt`。

## 用域名和 HTTPS（可选）

直接用 IP 访问是不加密的，口令别和其他账号用同一个。有域名的话，可以让 nginx 转发，并把服务里的 `HOST` 设成 `127.0.0.1`：

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 5m;
}
```
