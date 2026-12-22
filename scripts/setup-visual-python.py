"""Build the desktop drawing runtime next to the local media tools. Windows x64, CPython 3.11."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

repo = Path(__file__).resolve().parents[1]
workspace = repo.parent
target = workspace / '库' / 'visual-python'
temp = workspace / '临时文件' / '绘图运行库'
requirements = repo / 'apps/desktop/resources/visual/requirements-win311.txt'
url = 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip'
digest = '009d6bf7e3b2ddca3d784fa09f90fe54336d5b60f0e0f305c37f400bf83cfd3b'


def check(runtime):
    code = """import PIL, skia, manim, importlib.metadata as md, sys
from pathlib import Path
for spec in Path(sys.argv[1]).read_text().splitlines():
    pkg, version = spec.split('==')
    if md.version(pkg) != version:
        raise RuntimeError('Version mismatch '+spec)
print('Pillow',PIL.__version__,'Skia',skia.__version__,'Manim',manim.__version__)"""
    subprocess.run([runtime/'python.exe', '-I', '-B', '-X', 'utf8', '-c', code, requirements], check=True, cwd=temp)


def setup():
    if sys.platform != 'win32' or sys.version_info[:2] != (3, 11) or sys.maxsize < 2**32:
        raise SystemExit('Use 64-bit CPython 3.11 for Windows')
    temp.mkdir(parents=True, exist_ok=True)
    for key in ('TEMP', 'TMP', 'TMPDIR', 'MPLCONFIGDIR', 'XDG_CACHE_HOME'):
        os.environ[key] = str(temp)
    os.environ.update(PIP_CACHE_DIR=str(temp/'pip'), PYTHONDONTWRITEBYTECODE='1')
    if target.exists():
        check(target)
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=temp) as work:
        archive = temp / 'embed-3.11.9.zip'
        if not archive.exists():
            urllib.request.urlretrieve(url, archive)
        if hashlib.sha256(archive.read_bytes()).hexdigest() != digest:
            raise RuntimeError('Embedded Python archive checksum mismatch')
        stage = Path(work)/'runtime'
        with zipfile.ZipFile(archive) as z:
            z.extractall(stage)
        (stage/'python311._pth').write_text('python311.zip\n.\nsite\nimport site\n', encoding='ascii')
        subprocess.run([sys.executable, '-m', 'pip', 'install', '--ignore-installed', '--no-compile',
                        '--prefer-binary', '--target', stage/'site', '-r', requirements], check=True, cwd=temp)
        check(stage)
        stage.rename(target)


if __name__ == '__main__':
    setup()
