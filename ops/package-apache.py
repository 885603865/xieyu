"""Build the offline installer from a verified production build.
Only known runtime paths are bundled. Nothing under var or .git is read.
"""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from io import BytesIO
import base64
import hashlib

ops = Path(__file__).resolve().parent
repo = ops.parent
files = [
    "server.cjs", "dist/main.cjs", "public/index.html", "public/app.css", "public/app.js",
    "public/favicon.svg", "public/sky.svg", "LICENSE", "config.env.example",
    "third-party/lucide-react-LICENSE.txt", "third-party/react-LICENSE.txt",
    "third-party/react-dom-LICENSE.txt", "third-party/scheduler-LICENSE.txt",
    "third-party/zod-LICENSE.txt",
]
buf = BytesIO()
with ZipFile(buf, "w") as z:
    for name in files:
        f = repo / name
        if not f.is_file() or f.resolve() != f:
            raise SystemExit("缺少构建产物或发现链接路径，请先运行 npm run verify  "+name)
        entry = ZipInfo("xieyu/app/"+name)
        entry.external_attr = 0o100644 << 16
        z.writestr(entry, f.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
data = buf.getvalue()
code = (ops/"baota.py").read_text(encoding="utf8")
header = (ops/"bootstrap.sh.in").read_text(encoding="utf8")
if "__XIEYU_INSTALLER_PY__" in code or code.count("__BUILT_PACKAGE_SHA256__") != 1:
    raise SystemExit("安装器模板不一致")
code = code.replace("__BUILT_PACKAGE_SHA256__",hashlib.sha256(data).hexdigest())
output = repo/"release"/"xieyu-apache.sh"
output.parent.mkdir(exist_ok=True)
if output.is_symlink() or output.parent.is_symlink():
    raise SystemExit("请使用普通输出目录")
contents = header + code + "\n__XIEYU_INSTALLER_PY__\nexit 1\n#--XIEYU-ZIP-START--\n"
output.write_bytes(contents.encode("utf8") + base64.encodebytes(data))
print(output.name, "SHA256", hashlib.sha256(output.read_bytes()).hexdigest())
