# -*- coding: utf-8 -*-
"""协屿 · 宝塔 Apache 独立部署。仅处理一台主机上的一个新空间。"""
import argparse, base64, fcntl, hashlib, io, ipaddress, json, os, pwd, re
import shutil, socket, stat, subprocess, sys, tempfile, time, zipfile
from pathlib import Path, PurePosixPath

VERSION = '1.0.1'
DIGEST = '__BUILT_PACKAGE_SHA256__'
BASE = Path('/opt/xieyu')
DATA = Path('/var/lib/xieyu')
PRIVATE = Path('/var/lib/private/xieyu')
UNIT = Path('/etc/systemd/system/xieyu.service')
VHOST = Path('/www/server/panel/vhost/apache')
CTL = '/www/server/apache/bin/apachectl'
PORT = 3210
MARK = '    Include "/opt/xieyu/apache-https.conf"'
ENV = {'PATH':'/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
       'LANG':'C','LC_ALL':'C','SYSTEMD_PAGER':'cat','HOME':'/root'}
PROMPT = None

class Stop(Exception):
    pass

def need(condition, message):
    if not condition:
        raise Stop(message)

def ask(prompt):
    if PROMPT is None:
        raise Stop('请在宝塔交互式终端中执行安装命令。')
    print(prompt, end='', flush=True)
    line = PROMPT.readline()
    need(line, '已取消。')
    return line.strip()

def run(args, timeout=35, check=True, preexec_fn=None):
    result = subprocess.run([str(s) for s in args], stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, env=ENV, cwd='/',
                            stdin=subprocess.DEVNULL, timeout=timeout, preexec_fn=preexec_fn)
    if check and result.returncode:
        line = result.stderr.decode('utf8','replace').strip().splitlines()
        raise Stop('执行失败  ' + ' '.join(str(a) for a in args[:3]) +
                   ('\n'+line[-1][:400] if line else ''))
    return result

def payload(path):
    raw = Path(path).read_bytes().replace(b'\r\n', b'\n')
    block = raw.split(b'\n#--XIEYU-ZIP-START--\n', 1)
    need(len(block)==2,'没有找到内置压缩包，请重新下载完整的脚本。')
    data = base64.b64decode(b''.join(block[1].split()), validate=True)
    need(hashlib.sha256(data).hexdigest()==DIGEST,'程序校验不匹配，请重新下载。')
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = z.namelist()
        need(z.testzip() is None and len(names)==len(set(names)), '压缩包校验失败。')
        for name in names:
            p = PurePosixPath(name)
            need(p.parts[0]=='xieyu' and not p.is_absolute() and '..' not in p.parts and '\\' not in name, '压缩包路径无效。')
        for name in ('server.cjs','dist/main.cjs','public/index.html','public/app.js','public/app.css'):
            need('xieyu/app/'+name in names,'压缩包文件缺失。')
    return data

def parse_host(host):
    host = re.sub(r'^https://','',host.strip().lower()).rstrip('/')
    if not host:
        return ''
    try:
        ip = ipaddress.IPv4Address(host)
        need(not ip.is_loopback and not ip.is_unspecified and not ip.is_multicast, '请使用站点的实际 IPv4 地址，或留空安装本机版。')
        return str(ip)
    except ValueError:
        pass
    labels = host.split('.')
    need(2<=len(labels) and len(host)<=253 and re.fullmatch('[a-z][a-z0-9-]*', labels[-1]) and
         all(re.fullmatch('[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?',s) for s in labels),
         '请只输入网站域名，例如 team.example.com。不要输入面板入口、端口或路径。')
    return host

def find_node(explicit):
    paths = []
    if explicit:
        paths = [Path(explicit)]
    else:
        for top in ('/www/server/nodejs','/www/server/nvm/versions/node','/www/server/nodejs/versions/node','/usr/local/lib/nodejs'):
            paths += sorted(Path(top).glob('*24*/bin/node'),key=lambda p: [int(n) for n in re.findall(r'\d+',str(p))],reverse=True)
        paths += [Path('/usr/local/bin/node'),Path('/usr/bin/node'),Path('/www/server/nodejs/bin/node')]
    low = pwd.getpwnam('nobody')
    def drop():
        os.setgroups([])
        os.setgid(low.pw_gid)
        os.setuid(low.pw_uid)
    for p in paths:
        if not p.is_absolute() or not p.is_file(): continue
        node = str(p.resolve())
        if not re.fullmatch(r'/[a-zA-Z0-9/._+-]+',node) or node.startswith(('/root/','/tmp/','/home/','/var/tmp/')): continue
        try:
            v = run([node,'-p',"require('node:sqlite').DatabaseSync ? process.versions.node : ''"],
                    check=False,timeout=8,preexec_fn=drop)
            version = v.stdout.decode().strip()
            if not v.returncode and re.fullmatch(r'24\.\d+\.\d+',version):
                print('检测到 Node.js '+version+'  '+node)
                return node
        except (OSError,subprocess.SubprocessError,ValueError):
            continue
    raise Stop('未找到可用的 Node.js 24.x 及内置 SQLite。请在宝塔「网站 → Node项目 → Node版本管理器」安装 24.x。\n如已安装，可在命令后加 --node /绝对路径/bin/node 。不需要创建 Node 项目。')

def svc(node):
    return ("""[Unit]
Description=Xieyu team workspace
After=network.target

[Service]
Type=simple
DynamicUser=yes
User=xieyu
StateDirectory=xieyu
StateDirectoryMode=0700
WorkingDirectory=/opt/xieyu/app
Environment=NODE_ENV=production DATA_DIR=/var/lib/xieyu PORT=3210 XIEYU_IN_CONTAINER=no
EnvironmentFile=/opt/xieyu/origin.env
ExecStart=""" + node + """ /opt/xieyu/app/server.cjs
Restart=on-failure
RestartSec=4s
TimeoutStopSec=45s
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
CapabilityBoundingSet=

[Install]
WantedBy=multi-user.target
""").encode()

PROXY = b"""# Only include in the dedicated Apache TLS virtual host.
ProxyRequests Off
ProxyPreserveHost On
ProxyAddHeaders Off
RequestHeader set X-Real-IP "expr=%{REMOTE_ADDR}"
RequestHeader set X-Forwarded-Proto "https"
ProxyPass "/.well-known/" "!"
ProxyPass "/" "http://127.0.0.1:3210/" connectiontimeout=5 timeout=135 retry=0
ProxyPassReverse "/" "http://127.0.0.1:3210/"
<Location "/api/space">
    LimitRequestBody 31457280
</Location>
<IfModule mod_cache.c>
    CacheDisable /
</IfModule>
"""

GUIDE = """协屿 1.0.1 · 宝塔 Apache 安装记录

程序目录    /opt/xieyu/app
私有数据    /var/lib/xieyu/（由 systemd 管理，其实际路径通常为 /var/lib/private/xieyu/）
初始安装码  /var/lib/xieyu/setup-code.txt
备份位置    /opt/xieyu/backups/（仅站点配置，不含业务数据）
代理片段    /opt/xieyu/apache-https.conf（只能在专用的 443 站点中引用）

首次访问
使用已配置证书的 HTTPS 网站地址。首次打开时，用宝塔文件管理器读取安装码，在网站填写自己的邮箱与至少 12 个字符的密码。安装后文件自动移除，无默认密码。默认创建空白空间。可选虚构的示例项目，便于了解看板、日历和文档功能。
在“团队成员”中添加同事邮箱，生成邀请链接并私下交给本人。链接 24 小时内有效，仅能使用一次。
若只安装本机服务，先完成域名解析，在宝塔新建同名的独立纯静态站点并部署证书、开启强制 HTTPS，然后重跑安装脚本，填写该域名即可接入。单独启动本地版后可在自己的电脑运行 ssh -L 13210:127.0.0.1:3210 用户名@你的服务器地址，保持会话，浏览器打开 http://127.0.0.1:13210/ 。SSH 使用非标准端口时加 -p 和端口号。不要把 3210 端口开放到公网。

日常检查
  systemctl status xieyu --no-pager
  journalctl -u xieyu -n 50 --no-pager
  systemctl restart xieyu
  curl -fsS http://127.0.0.1:3210/healthz
程序由 systemd 管理，无需再建宝塔 Node 项目。网站只由 Apache 的 443 站点转发。改动站点配置或更新证书后，用安装脚本的 --status 验证。若面板重建了配置，重跑脚本接回同一域名。脚本不更新已安装的代码，不清空数据库，不修改其他站点，不自动签发证书。
如需撤回代理，用安装脚本的 --detach 选项。它仅移除该脚本写入的 Include 行。服务仍只在本机监听。需要停止时执行 systemctl disable --now xieyu 。请始终保留原数据库。不要把 /opt/xieyu 或数据目录用作静态根目录。

上传和 OSS
默认每个文件最大 25 MB，文档正文及历史保存于 SQLite，附件保存在私有数据目录 uploads/。若上传报 413，请检查宝塔与上游网关的请求体上限。需要使用 OSS 时，在 /var/lib/xieyu/config.env 填写以下设置，每项一行。该文件位于服务私有目录，若由 root 新建，可在 /var/lib/xieyu 目录内参照数据库的属主和权限设置。先在终端执行 cd /var/lib/xieyu ，随后分别执行 chown --reference=xieyu.sqlite config.env 和 chmod 600 config.env ，重启服务并实际验证。不要用空文件覆盖既有配置。若系统启用了 UID 映射，必须在服务运行时使用同一数据目录下的数据库文件作为参照。
  OSS_BUCKET=你的桶名
  OSS_REGION=cn-hangzhou
  OSS_ACCESS_KEY_ID=在服务器填写
  OSS_ACCESS_KEY_SECRET=在服务器填写
使用私有桶和仅限 xieyu/files/ 前缀的读、写、删除权限。临时凭证还需 OSS_SECURITY_TOKEN。配置只影响新上传附件，旧文件不会自动迁移。真实 OSS 尚需你自行配置和验证。不要粘贴密钥到聊天中。
备份前先执行 systemctl stop xieyu ，备份整个 /var/lib/xieyu/ 目录的实际内容（包含 sqlite 附属文件、uploads 和私密配置），不要只备份符号链接。确认备份后执行 systemctl start xieyu 。OSS 中的对象另行备份。备份存放在非公开目录并限制访问。
"""

def put(path, data, mode=0o644):
    with path.open('xb') as f:
        f.write(data)
        f.flush()
        os.fchmod(f.fileno(),mode)
        os.fsync(f.fileno())

def extract(root, data, node):
    root.mkdir(mode=0o755)
    root.chmod(0o755)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for name in z.namelist():
            if not name.startswith('xieyu/app/') or name.endswith('/'): continue
            dst = root / name[len('xieyu/'):]
            dst.parent.mkdir(mode=0o755, parents=True,exist_ok=True)
            put(dst,z.read(name))
    for p in (root/'app').rglob('*'):
        if p.is_dir(): p.chmod(0o755)
    (root/'app').chmod(0o755)
    put(root/'apache-https.conf',PROXY)
    put(root/'origin.env',b'PUBLIC_ORIGIN=\n',0o600)
    put(root/'README.txt',GUIDE.encode())
    (root/'backups').mkdir(mode=0o700)
    put(root/'install.json',json.dumps({'sha256':DIGEST,'node':node}).encode(),0o600)

def change(path, expected, new):
    """保留原文件权限和属主。若期间有其他编辑，绝不覆盖。"""
    old = path.lstat()
    need(stat.S_ISREG(old.st_mode) and old.st_nlink==1, '配置文件不是普通独立文件，已停止。')
    fd, name = tempfile.mkstemp(dir=str(path.parent), prefix='.xieyu-',suffix='.tmp')
    try:
        with os.fdopen(fd,'wb') as f:
            f.write(new)
            f.flush()
            if os.geteuid()==0: os.fchown(f.fileno(),old.st_uid,old.st_gid)
            os.fchmod(f.fileno(),stat.S_IMODE(old.st_mode))
            os.fsync(f.fileno())
        if hasattr(os,'listxattr'):
            for attr in os.listxattr(str(path)):
                if attr=='security.selinux' or attr=='system.posix_acl_access':
                    os.setxattr(name,attr,os.getxattr(str(path),attr))
        current = path.lstat()
        need((current.st_dev,current.st_ino,current.st_ctime_ns)==(old.st_dev,old.st_ino,old.st_ctime_ns)
             and path.read_bytes()==expected, '配置刚被其他操作修改，请检查后重试。')
        os.replace(name,str(path))
    finally:
        if os.path.exists(name): os.unlink(name)

def patch(original, host, detach=False):
    txt = original.decode('utf8')
    # 只允许标准宝塔结构中的独立 443 虚拟主机，保留其余原始字节。
    lines = txt.splitlines(True)
    start = None
    blocks = []
    for i,line in enumerate(lines):
        s = line.strip()
        if re.match(r'(?i)^<VirtualHost\b',s):
            need(start is None, '站点包含嵌套的虚拟主机，已停止。')
            start=i
        elif re.fullmatch(r'(?i)</VirtualHost\s*>',s):
            need(start is not None,'虚拟主机边界不清晰。')
            blocks.append((start,i))
            start=None
    need(start is None and blocks,'无法识别宝塔 Apache 站点。')
    sections=[]
    for a,b in blocks:
        opening = lines[a].strip()
        if not re.fullmatch(r'(?i)<VirtualHost\s+(?:\*|_default_|[0-9.]+|\[[0-9a-f:]+\]):443\s*>',opening): continue
        body = [s.strip() for s in lines[a+1:b] if s.strip() and not s.lstrip().startswith('#')]
        names=set()
        for row in body:
            if re.match(r'(?i)^Server(?:Name|Alias)\s+',row):
                names.update(re.sub(r':443$','',n.strip('"').lower()) for n in row.split()[1:])
        if host in names: sections.append((a,b,body,names))
    need(len(sections)==1,'未找到唯一匹配的 443 站点。请先在宝塔为此域名部署有效网站证书。')
    a,b,body,names=sections[0]
    inside = [i for i in range(a+1,b) if lines[i].strip()==MARK.strip()]
    need(txt.count(MARK.strip())==len(inside)<=1, '发现重复或位置异常的协屿引用，请检查站点配置。')
    if detach:
        if inside: del lines[inside[0]]
        return ''.join(lines).encode()
    need(names.issubset({host,'ssl.'+host}) and not any('*' in n for n in names),
         '该虚拟主机绑定了多个域名，请为协屿单独创建站点。')
    need(any(re.fullmatch(r'(?i)SSLEngine\s+on',s) for s in body),'此站点尚未开启 SSL。')
    need(not any(re.match(r'(?i)^(?:ProxyPass(?:Reverse|Match)?|ProxyRequests)\s|^<Proxy\b|^SetHandler\s+.*proxy:|^RewriteRule\s+.*\[[^\]]*\bP\b',s) for s in body),
         '该站点已有代理或动态程序，请改用专用的纯静态空站点。')
    roots = [s.split(None,1)[1].strip('"').rstrip('/') for s in body if re.match(r'(?i)^DocumentRoot\s+.',s)]
    need(roots==['/www/wwwroot/'+host], '请使用站点默认的独立根目录 /www/wwwroot/'+host+' 。未修改站点。')
    if not inside:
        end='\r\n' if lines[a].endswith('\r\n') else '\n'
        lines.insert(b,MARK+end)
    return ''.join(lines).encode()

def urlget(host, path):
    # 所有探测均连回本机。使用站点域名验证证书链和主机名。
    cmd=['curl','-q','--noproxy','*','-fsS','--max-time','6','--connect-timeout','3','--max-filesize','65536']
    if host:
        cmd+=['--resolve',host+':443:127.0.0.1','https://'+host+path]
    else:
        cmd+=['http://127.0.0.1:3210'+path]
    return run(cmd,timeout=9,check=False)

def healthy(host='',attempts=1):
    for i in range(attempts):
        if i: time.sleep(0.5)
        r = urlget(host,'/healthz')
        if r.returncode or r.stdout.strip()!=b'{"ok":true}': continue
        r = urlget(host,'/api/auth/status')
        if r.returncode==0 and r.stdout.strip() in (b'{"ready":true}',b'{"ready":false}'):
            return True
    return False

def inspect_site(host, detach=False):
    need(Path(CTL).is_file() and os.access(CTL,os.X_OK), '找不到宝塔 Apache 控制程序 '+CTL+' 。可先按回车安装本机服务。')
    path=VHOST/(host+'.conf')
    need(path.is_file() and not path.is_symlink(),'找不到同名的宝塔站点 '+str(path)+' 。请先建纯静态站点并启用 SSL。')
    need(path.stat().st_size<2*1024**2,'站点配置过大，需手动确认。')
    original=path.read_bytes()
    edited=patch(original,host,detach)
    if not detach:
        root=Path('/www/wwwroot')/host
        need(root.is_dir() and not root.is_symlink(),'请使用新建的独立静态站点，根目录不可为链接。')
        need(all(p.name in {'.user.ini','.well-known','.htaccess','404.html','index.html','index.htm','502.html','robots.txt','favicon.ico'} and not p.is_symlink() for p in root.iterdir()),
             '根目录中有其他内容，未改动站点。请使用为协屿新建的纯静态空站点。')
        for key in ('proxy','redirect'):
            need(not list((VHOST/key/host).glob('*.conf')), '站点已有反代或重定向规则，请使用新建的纯静态站点。')
        modules=run([CTL,'-M'])
        loaded=modules.stdout+modules.stderr
        missing = [m for m in ('proxy_module','proxy_http_module','headers_module','ssl_module') if not re.search(rb'\b'+m.encode()+rb'\b',loaded)]
        need(not missing,'Apache 缺少模块  '+', '.join(missing)+' 。请在宝塔检查 Apache 模块。')
        tls=urlget(host,'/')
        need(tls.returncode in (0,22,63),'本机 HTTPS 检查未通过。请检查 443 监听、域名与证书链，未跳过证书验证。\n'+tls.stderr.decode('utf8','replace')[:260])
    run([CTL,'-t'])
    return path,original,edited

def setup_site(host, plan, detach=False):
    path,old,new=plan
    origin=BASE/'origin.env'
    before=origin.read_bytes()
    after=('PUBLIC_ORIGIN='+('' if detach else 'https://'+host)+'\n').encode()
    changed_env=False
    changed_conf=False
    reload_tried=False
    if new!=old:
        backup=BASE/'backups'/(host+'-'+time.strftime('%Y%m%d-%H%M%S')+'-'+os.urandom(3).hex()+'.bak')
        put(backup,old,0o600)
        print('站点配置备份  '+str(backup))
    try:
        if not detach and before!=after:
            change(origin,before,after)
            changed_env=True
            run(['systemctl','restart','xieyu'],timeout=65)
            need(healthy(attempts=16),'绑定域名后本机应用没有正常启动。')
        if new!=old:
            change(path,old,new)
            changed_conf=True
            run([CTL,'-t'])
            reload_tried=True
            run([CTL,'graceful'])
        if not detach:
            need(healthy(host,12),'Apache 的 HTTPS 检查未通过，请检查站点是否另有重写、代理或访问限制。')
        if detach and before!=after:
            change(origin,before,after)
            changed_env=True
            run(['systemctl','restart','xieyu'],timeout=65)
            need(healthy(attempts=16),'取消绑定后服务未正常启动。')
    except BaseException:
        print('接入过程未完成，正在恢复本次变更。',file=sys.stderr)
        if changed_conf:
            change(path,new,old)
            run([CTL,'-t'])
            if reload_tried: run([CTL,'graceful'])
        if changed_env:
            change(origin,after,before)
            run(['systemctl','restart','xieyu'],timeout=65)
        print('本次站点和域名变更已撤回。本机程序和私有数据保留。',file=sys.stderr)
        raise

def installed():
    if not (BASE.exists() or BASE.is_symlink()):
        need(not any(p.exists() or p.is_symlink() for p in (DATA,PRIVATE,UNIT)),'已有同名服务或数据，未覆盖。请核实原安装。')
        need(not any((p/'xieyu.service').exists() or (p/'xieyu.service.d').exists() for p in map(Path,('/usr/lib/systemd/system','/lib/systemd/system','/run/systemd/system','/etc/systemd/system'))),'已有同名服务或自定义配置，请核实。')
        need(not Path('/www/wwwroot/xieyu/var/xieyu.sqlite').exists(),'发现先前手动部署的协屿数据，未创建第二份空间。请先备份并核对原部署。')
        try:
            pwd.getpwnam('xieyu')
        except KeyError:
            return None
        raise Stop('已有同名系统账号 xieyu，未接管。请先核实现有部署。')
    need(BASE.is_dir() and not BASE.is_symlink() and BASE.stat().st_uid==0 and not (BASE.stat().st_mode & 0o022) and (BASE/'install.json').is_file(),
         '/opt/xieyu 已存在且不符合本脚本的安装记录，未覆盖。')
    info=json.loads((BASE/'install.json').read_text())
    need(info['sha256']==DIGEST and (BASE/'apache-https.conf').read_bytes()==PROXY,
         '现有程序或反代版本不一致，未覆盖。')
    need(UNIT.is_file() and not UNIT.is_symlink() and UNIT.read_bytes()==svc(info['node']),'服务配置与安装记录不匹配，已停止。')
    origin=(BASE/'origin.env').read_text().strip()
    need(re.fullmatch(r'PUBLIC_ORIGIN=(?:https://[a-z0-9.-]+)?',origin),'现有域名配置需手动确认。')
    return parse_host(origin.split('=',1)[1])

def main(file, args, prompt):
    global PROMPT
    PROMPT=prompt
    cli=argparse.ArgumentParser(prog='bash xieyu-apache.sh',description='协屿 · 宝塔 Linux / Apache 2.4 安装器（内含程序）',
        epilog='准备 Node.js 24.x。网站请用独立的纯静态站点，部署 SSL 并开启强制 HTTPS。留空可只装本机版。')
    mode=cli.add_mutually_exclusive_group()
    mode.add_argument('--verify',action='store_true',help='核验内置程序，不安装')
    mode.add_argument('--check',action='store_true',help='检查环境与目标站点，不安装')
    mode.add_argument('--status',action='store_true',help='验证本机服务和已绑定的 HTTPS 站点')
    mode.add_argument('--detach',action='store_true',help='撤回脚本添加的 Apache 反代，保留应用和数据')
    cli.add_argument('--node',metavar='PATH',help='新安装时指定 Node.js 24 可执行文件绝对路径')
    cli.add_argument('--domain',metavar='HOST',help='专用网站域名（可选），留空字符串只装本机版')
    opt=cli.parse_args(args)
    blob=payload(file)
    print('协屿 '+VERSION+'  ·  内置程序 SHA-256 校验通过')
    if opt.verify:
        print(DIGEST)
        return
    need(os.geteuid()==0,'请在宝塔的 root 终端运行。可用 --verify 单独验证内置程序。')
    need(Path('/run/systemd/system').is_dir(),'需要使用 systemd 的 Linux 服务器。')
    m=re.search(rb'systemd (\d+)',run(['systemctl','--version']).stdout)
    need(m and int(m.group(1))>=235, '需要 systemd 235 或更新版本。暂未修改服务器。')
    need(shutil.which('curl',path=ENV['PATH']),'服务器缺少 curl。')
    lock=os.open('/run/xieyu-install.lock',os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600)
    try: fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError: raise Stop('另一个安装进程正在运行。')
    prior=installed()
    if opt.status:
        need(prior is not None,'尚未通过本安装器部署。')
        need(run(['systemctl','is-active','--quiet','xieyu'],check=False).returncode==0 and healthy(),'本机服务异常，请执行 journalctl -u xieyu -n 40 --no-pager 。')
        print('本机健康检查通过。')
        if prior:
            need(healthy(prior),'HTTPS 未通过，请检查 Apache 配置和站点证书。')
            print('本机经 Apache HTTPS 检查通过  https://'+prior+'/')
        else: print('当前仅开启本机服务。')
        return
    if opt.detach:
        need(prior,'当前没有已绑定的域名。')
        plan=inspect_site(prior,detach=True)
        if ask('确认从 '+prior+' 撤回协屿反代并保留本机服务？输入 y 继续  ').lower()=='y':
            setup_site(prior,plan,detach=True)
            print('已撤回协屿代理。程序与数据已保留。')
        else: print('已取消。')
        return
    if prior is None:
        node=find_node(opt.node)
        with socket.socket() as sock:
            try: sock.bind(('127.0.0.1',PORT))
            except OSError: raise Stop('127.0.0.1:3210 已被占用，未停止或修改原服务。')
    else:
        print('检测到已有安装，将保留程序和全部数据。')
    host=parse_host(opt.domain if opt.domain is not None else (prior or ask('协屿网站域名（直接回车只安装本机服务，不对外发布）  ')))
    need(not prior or host==prior,'已绑定 '+str(prior)+' 。如要换域名，请先用 --detach 撤回原绑定。')
    plan=inspect_site(host) if host else None
    if prior is None: print('计划安装到 /opt/xieyu ，由 systemd 以独立低权限身份运行并开机启动。')
    print('应用仅监听 127.0.0.1:3210 ，数据存放于 /var/lib/xieyu/ 。')
    if host: print('将把 https://'+host+'/ 的根路径交给协屿，仅在变更时备份该站点配置、检查并平滑重载 Apache。')
    if opt.check:
        print('环境检查通过，未安装程序或改动站点。')
        return
    if ask('请确认以上信息，网站须为协屿专用空站点。输入 y 继续  ').lower()!='y':
        print('已取消，未更改应用或站点。')
        return
    if prior is None:
        if not BASE.parent.exists():
            BASE.parent.mkdir(mode=0o755)
            BASE.parent.chmod(0o755)
        with tempfile.TemporaryDirectory(prefix='.xieyu-',dir=str(BASE.parent)) as work:
            stage=Path(work)/'xieyu'
            extract(stage,blob,node)
            need(not BASE.exists() and not BASE.is_symlink(),'目标位置已被占用。')
            stage.rename(BASE)
        put(UNIT,svc(node))
        run(['systemctl','daemon-reload'])
    if run(['systemctl','is-active','--quiet','xieyu'],check=False).returncode:
        run(['systemctl','start','xieyu'],timeout=60)
    need(healthy(attempts=18),'本机启动失败。请执行 journalctl -u xieyu -n 40 --no-pager 。数据保留，未接入 Apache。')
    run(['systemctl','enable','xieyu'])
    print('本机服务和账号接口检查通过。')
    if host:
        setup_site(host,plan)
        print('本机经 Apache HTTPS 检查通过。请从自己的浏览器访问 https://'+host+'/ 验证公网访问。')
    else:
        print('本机服务已就绪。准备好网站证书后重跑本脚本即可接入 Apache，无需重新安装。')
    if (DATA/'setup-code.txt').exists():
        print('首次登录请在宝塔文件中打开 /var/lib/xieyu/setup-code.txt 。只在自己的网站填写安装码，勿发送给他人。')
    print('管理与备份说明  /opt/xieyu/README.txt')

if __name__=='__main__':
    os.umask(0o077)
    try:
        with os.fdopen(3,'r',encoding='utf8') as inp:
            main(sys.argv[1], sys.argv[2:], inp)
    except KeyboardInterrupt:
        sys.exit('已中止，请检查终端提示。')
    except (Stop, OSError, ValueError, KeyError, subprocess.SubprocessError, zipfile.BadZipFile) as e:
        sys.exit('安装器提示  '+str(e))
