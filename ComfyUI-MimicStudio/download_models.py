"""Optional replacement for the weights ZIP. Does not overwrite mismatched files."""
from pathlib import Path
import os, urllib.request, hashlib
here = Path(__file__).resolve().parent
root = Path(os.environ.get('MIMIC_GNM_DIR') or here.parents[1]/'models'/'gnm')
for entry in (here/'SHA256SUMS.txt').read_text().splitlines():
    digest, rel = entry.split()
    _, repo, name = rel.split('/')
    directory = {'glr-v4':'tflite/glr_head_small/','gmr-v4':'tflite/gmr_head/','gnm-v4':''}[repo]
    url = f'https://huggingface.co/google/{repo}/resolve/main/v4_0/{directory}{name}'
    path = root/repo/name
    path.parent.mkdir(parents=True, exist_ok=True)
    target = path if path.exists() else path.with_suffix('.part')
    if not path.exists():
        print('Downloading',url,flush=True)
        urllib.request.urlretrieve(url,target)
    with target.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=digest:
            raise ValueError(f'Checksum mismatch: {target}. Check model version.')
    if target!=path: target.replace(path)
    print('Verified',path)
