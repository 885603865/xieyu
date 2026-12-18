# 协屿部署指南

每个实例运行一个 Node.js 进程。准备一个独立域名或子域名，使用根路径访问。应用进程和私有数据都应放在静态网站目录之外。

## 宝塔 Linux 和 Apache

### 准备站点

1. 在宝塔「网站 → Node项目 → Node版本管理器」安装 Node.js 24.x。安装器通过 systemd 管理协屿，无需再添加 Node 项目。
2. 把域名解析到服务器。在「网站 → PHP项目 → 添加站点」选择纯静态，单独绑定这个域名，沿用默认目录 `/www/wwwroot/你的域名`，无需创建数据库。
3. 在新站点的 SSL 设置中部署与网站域名匹配的证书，开启强制 HTTPS。确认通过浏览器能正常访问这个新站点。不要选择已有业务的域名。
4. 服务器需要 systemd 235 或更新版本、Python 3.7 或更新版本、curl 和 Apache 2.4。启用 Apache 的 proxy、proxy_http、headers、ssl 模块。安装器不会更改防火墙、DNS、证书或全局模块设置。

### 制作和执行安装器

若已拿到编译好的安装脚本，直接从上传开始。要从源代码生成它，先在开发机的仓库根目录执行以下命令。

```sh
npm ci --include=dev
npm run verify
python3 ops/package-apache.py
bash release/xieyu-apache.sh --verify
```

将生成的 `release/xieyu-apache.sh` 上传至服务器 `/root/`。用宝塔 root 终端执行。第一条命令仅作环境检查，第二条命令启动安装。

```sh
bash /root/xieyu-apache.sh --check
bash /root/xieyu-apache.sh
```

输入协屿的网站域名，例如 `team.example.org`。不要填写面板入口。脚本会显示将要修改的站点，确认后输入 `y`。如果暂时没有网站域名，直接回车只安装本机服务。以后重跑脚本，即可给现有实例绑定域名。

安装器仅修改匹配站点的 443 虚拟主机，并在变更前保存站点配置。已有其他代理、包含非默认文件、多个域名或自定义目录的站点可能无法自动识别。请保留保护检查，按需参考下方手动部署。只有 HTTPS 反向代理和本机服务均通过健康检查后，才会显示站点验证成功。DNS 与公网连通性还需在自己的浏览器确认。

| 内容 | 路径或操作 |
| --- | --- |
| 程序 | `/opt/xieyu/app/` |
| 私有数据 | `/var/lib/xieyu/`，systemd 管理的持久化目录 |
| 首次安装码 | `/var/lib/xieyu/setup-code.txt`，初始化成功后自动移除 |
| 站点配置备份 | `/opt/xieyu/backups/`，不含业务数据 |
| 检查服务 | `bash /root/xieyu-apache.sh --status` |
| 查看日志 | `journalctl -u xieyu -n 50 --no-pager` |
| 重启 | `systemctl restart xieyu` |
| 撤回反向代理 | `bash /root/xieyu-apache.sh --detach`，保留本机服务和数据 |

安装器采用 systemd 的 DynamicUser 与 StateDirectory。它不更新现有代码，不接管手动部署的旧实例。不要把 `/opt/xieyu` 设为站点根目录。若服务器已运行旧版，请先备份原数据目录，核实原进程和端口，再另行安排升级。

### 手动配置 Apache

把 [Apache 示例](../ops/apache-https.conf.example) 合并到**专用站点的 HTTPS 虚拟主机**内。不要重复配置根路径代理。保留证书验证路径，执行 Apache 配置检查，通过后平滑重载。在宝塔中若站点配置被重新生成，请检查反代规则是否保留。

## 普通服务器

按首页步骤完成构建。用普通服务用户运行 `node server.cjs`，确保只有该服务用户能写数据目录。由进程管理器配置守护和开机自启。反向代理保留原始 Host，覆盖外部传入的 X-Real-IP，禁用私有内容的缓存，预留至少 30 MiB 的请求体限制。也可以参考 [Nginx 示例](../ops/nginx.location.example)。

| 配置 | 默认和用途 |
| --- | --- |
| `DATA_DIR` | 启动环境变量，默认是项目内的 `var/`。迁移已有数据时要指向原目录，建议使用绝对路径 |
| `PORT` | 默认 3210，更改后反代也需同步 |
| `PUBLIC_ORIGIN` | 生产环境建议填 `https://team.example.org`，不要带子路径 |
| `OSS_BUCKET`、`OSS_REGION` | 私有桶名称和地域 ID |
| `OSS_ACCESS_KEY_ID`、`OSS_ACCESS_KEY_SECRET` | 仅服务端使用的访问凭证 |
| `OSS_SECURITY_TOKEN` | 仅使用临时凭证时填写，过期前需要更新 |

除 `DATA_DIR` 外，配置项可以写入数据目录内的 `config.env`，参考 [配置模板](../config.env.example)。启动环境变量优先。更改后重启应用。宝塔自动安装的端口和域名由 systemd 管理。

## 存储与备份

SQLite 保存账号、项目、任务、评论和在线文档的版本。附件默认保存在数据目录下的 `uploads/`，单文件上限 25 MiB。启用 OSS 时，建议使用私有桶并限制访问范围为 `xieyu/files/` 前缀内对象的读取、写入和删除。填好配置后重启，在空间设置确认存储状态，再实测一个小文件的上传、下载和删除。

切换只影响新附件。历史文件仍从原存储读取，不会自动搬迁。请保留相应访问权限。备份时先停止应用，复制整个私有数据目录的实际内容，包括数据库附属文件、私密配置和本地附件。使用 systemd 安装的实例要确认备份包含实际数据，避免只复制符号链接。备份完成后启动应用。OSS 对象需单独备份。定期用独立目录验证恢复。

### 管理员找回

普通部署请以服务运行用户、原有环境变量和原数据目录执行 `node server.cjs recover`。它会生成数据目录中的 `admin-recovery.txt`，将文件中的路径接在自己的 HTTPS 站点域名后访问，通过原邮箱设置新密码。有效期为 30 分钟。使用后旧会话失效。

通过安装器部署时，先确认服务正常运行，使用独立的临时 systemd 单元，以正在运行的同名动态用户执行找回。下面的命令会读取安装记录中的 Node 路径。

```sh
systemctl is-active xieyu
NODE_BIN=$(python3 -c 'import json; print(json.load(open("/opt/xieyu/install.json"))["node"])')
systemd-run --wait --collect -p DynamicUser=yes -p User=xieyu -p StateDirectory=xieyu -p StateDirectoryMode=0700 --setenv=DATA_DIR=/var/lib/xieyu "$NODE_BIN" /opt/xieyu/app/server.cjs recover
```

### 验收

从自己的浏览器检查 `/healthz` 返回 `{"ok":true}`。登录后新建项目，邀请测试成员，分配任务并修改文档。重启服务后确认原有记录和附件仍可访问。若出现 502，先检查本机服务、反代端口和日志。出现 413 时检查所有上游网关的上传上限。
