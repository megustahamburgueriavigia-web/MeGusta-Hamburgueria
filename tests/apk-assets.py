"""Run both mocked Chromium suites against assets and policy from a verified APK."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os,zipfile,sys,re,subprocess
root=Path(__file__).resolve().parents[1]
apk=Path(sys.argv[1]).resolve()
verified=subprocess.check_output(["apksigner","verify","--print-certs",str(apk)],text=True)
if "Signer #1 certificate SHA-256 digest: 58d2bf95ca193aeac76ff33d7861e6befe2fd113401de44d9e920257f7cb2ad9" not in verified:
    raise SystemExit("Certificado inesperado")
with TemporaryDirectory() as tmp, zipfile.ZipFile(apk) as z:
    policy=re.search(r'"(script-src [^"]+)"',(root/'android/Painel.java').read_text()).group(1)
    assert policy.encode() in z.read('classes.dex')
    for item in z.namelist():
        if item.startswith('assets/') and not item.endswith('/'):
            out=(Path(tmp)/'dist'/item[7:]).resolve()
            assert Path(tmp)/'dist' in out.parents
            out.parent.mkdir(parents=True,exist_ok=True)
            out.write_bytes(z.read(item))
    for name in ['android-ui.py','admin-drinks.py']:
        subprocess.run([sys.executable,str(root/'tests'/name)],cwd=tmp,check=True,
                       env={**os.environ,'APK_CSP':policy})
