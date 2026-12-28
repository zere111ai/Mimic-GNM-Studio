"""Offline sanity check using the same paths as the worker."""
import hashlib, os
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from worker import gmr, landmarks, here
print('Runtime imports OK')
root = Path(os.environ.get('MIMIC_GNM_DIR') or here.parents[1]/'models'/'gnm')
for entry in (here/'SHA256SUMS.txt').read_text().splitlines():
    digest, rel = entry.split()
    path = root/rel[4:]
    print('Checking', path, flush=True)
    with path.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=digest:
            raise ValueError('Wrong model version or damaged download: '+rel)
print('All five files verified. Restart ComfyUI.')
