# Where's My Money? · 腾讯云部署

[游戏首页](https://whereismymoney.games/) · [城市大厅](https://whereismymoney.games/?cities=1) · [南湾市](https://whereismymoney.games/?career=A17C0001) · [北港市](https://whereismymoney.games/?career=E28B0002)

线上游戏运行在腾讯云香港。Nginx 提供 HTTPS 和静态资源，Node.js 在本机处理联机请求，SQLite 保存房间和城市。账号、会话、单人存档和联机席位绑定保存在同一个 SQLite 库。游客数据仍按网址保存在浏览器。自行部署会创建独立的游戏世界。

## 账号与跨设备续玩

账号服务随 Node 服务启动，首次运行会自动创建独立账号表。升级时同时部署网页和服务端，并在 Nginx 的游戏接口使用仓库示例中的请求体上限和真实来源地址设置。单个存档请求上限为 2 MiB。请仅通过 HTTPS 对外提供服务，保持 Node 监听本机回环地址。数据库备份包含用户数据，请限制读取权限。旧版 Worker 独立运行时只能使用游客模式。

玩家可通过用户名和密码登录。会话有效期为 30 天。请单独保存首次注册时显示的找回码，重设密码会撤销所有旧会话并更换找回码。导入联机席位需要原浏览器中的有效凭证。单人存档按模式及故事年代独立保存，遇到并发修改时由玩家选择保留哪份进度。

## 本机构建和验证

使用 Node.js 24 和 pnpm，从仓库根目录运行。构建脚本沿用游戏的 React 页面和联机逻辑，将存储接口适配到 Node 内置的 SQLite 模块。

```sh
pnpm install --frozen-lockfile
pnpm build:tencent
mkdir -p deploy/tencent/data
export GAME_DB="$PWD/deploy/tencent/data/local.sqlite"
# 仅在需要新建空库时执行一次
node dist/tencent/init.mjs
node dist/tencent/server.mjs
```

在另一个终端检查服务。下列联机测试会在本机写入虚拟公司，请只对测试库运行。

```sh
export GAME_TEST_ORIGIN=http://127.0.0.1:3218
curl -fsS "$GAME_TEST_ORIGIN/health"
node tests/integration/accounts.mjs
node tests/integration/lobby.mjs
node tests/integration/public-worlds.mjs
node tests/integration/career.mjs
node tests/integration/city-lobby.mjs
node tests/integration/handover.mjs
node tests/integration/external-play.mjs
```

外部客户端测试使用本机模拟模型，不需要真实密钥。自行部署时，请将 [客户端](../../public/external-player.mjs) 的游戏默认地址、允许的主机和模型地址检查同步改为自己的可信域名，并调整[接入指南](../../public/external-play.txt)中的下载链接。

这个进程只提供 API。要查看完整界面，可使用[开发服务器](../../README.md#run-locally)，或按下文用 Nginx 同时提供前端和 API。开发服务器的本地 D1 数据与上述 SQLite 库相互独立。

## 部署到自己的服务器

1. 准备 Linux、systemd、Nginx、Python 3 和 Node.js 24。模板使用 `/usr/local/bin/node`。创建名为 `wmm` 的无登录服务用户和同名组。将构建输出 `dist/tencent/` 放进一个新的只读版本目录，让 `/opt/wmm/current` 指向该版本。只将 `www/` 作为网站根目录。
2. 为 `wmm` 创建权限为 0700 的 `/var/lib/wmm`，另为 root 创建权限为 0700 的 `/var/backups/wmm`。仅在全新实例上执行下面的初始化命令。已有存档时先备份，保留原来的数据库。

   ```sh
   sudo -u wmm env GAME_DB=/var/lib/wmm/game.sqlite /usr/local/bin/node /opt/wmm/current/init.mjs
   ```

3. 把 `nginx.conf` 和 `wmm.service` 中的示例域名 `whereismymoney.games` 替换为自己的域名。`GAME_ORIGIN` 应与浏览器使用的 HTTPS 来源完全一致，末尾不带斜线。仅在需要支持自有旧前端时，在服务器的 `/etc/wmm.local` 设置 `GAME_LEGACY_ORIGIN`，限定为单一可信 HTTPS 来源。新部署默认只允许同源浏览器请求。
4. HTTPS 配置引用名为 `wmm-domain` 的证书。先启用端口 80 上的 ACME 验证目录 `/var/www/wmm-acme`，为自己控制的地址取得证书，再启用完整的 HTTPS 配置。按实际证书路径和 Certbot 安装位置调整 `nginx.conf` 和 `wmm-cert.service`。证书、密钥和环境文件都保留在服务器上。
5. 将调整过的服务文件和定时器安装到 `/etc/systemd/system/`，把站点配置放到 Nginx 已启用的配置目录。Node 只监听 `127.0.0.1:3218`。外部玩家通过 HTTPS 访问，无需开放数据库或 Node 端口。

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now wmm.service wmm-backup.timer wmm-cert.timer
sudo nginx -t && sudo systemctl reload nginx
curl -fsS http://127.0.0.1:3218/health
sudo systemctl start wmm-backup.service
sudo systemctl list-timers wmm-backup.timer wmm-cert.timer
```

## 备份、恢复和升级

备份定时器按服务器当地时间每天 04:30 运行。脚本使用 SQLite 在线备份接口，验证完整性后保留最近 14 份独立文件。文件名使用 UTC。建议另存一份加密的异地备份。续期任务每 6 小时检查一次，成功续签后重载 Nginx。

恢复前在临时目录验证候选文件的 `PRAGMA integrity_check` 和房间记录。停止游戏服务和备份任务，保存当前数据库及关联的 WAL 和 SHM 文件。将选定的单文件备份作为新的 `game.sqlite`，属主设为 `wmm:wmm`，权限设为 0600。旧 WAL 和 SHM 不能与恢复库混用。启动服务和定时器，复查健康接口与城市大厅。恢复会覆盖备份时间之后的进度。

升级代码时先备份，再切换版本目录并重启游戏服务。更新 GitHub 本身不会重启线上服务。不要把真实数据库、迁移快照、登录密钥或私密邀请链接提交到仓库。

## Standalone deployment

Run `pnpm build:tencent` with Node.js 24. Serve only `dist/tencent/www` through Nginx. The bundled Node API uses a separate SQLite file outside the web root. Run `init.mjs` once for a fresh database. Set your own hostname, HTTPS origin and certificate paths in the supplied templates before enabling the units. Keep port 3218 on loopback. The timers check certificate renewal every six hours and keep 14 daily local backups. Production data and migration credentials are excluded from this repository.
