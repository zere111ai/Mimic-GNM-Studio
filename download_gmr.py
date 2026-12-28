"""Download verified Google models for local inference, never into dist/."""
from hashlib import sha256
from pathlib import Path
import urllib.request

MODELS = {
    "gmr.tflite": ("gmr-v4/resolve/main/v4_0/tflite/gmr_head/model.tflite", "6ad55f8ce0404940b7ac1da758ec7a663f7b433de20f6d3146c41506ddf7e877"),
    "gnm_head.npz": ("gnm-v4/resolve/main/v4_0/gnm_head.npz", "89bfb586614cf9baf7afbbe552877d6e96ea9d1877117fb8d01ebca0b0a2fc44")
}

if __name__ == "__main__":
    root = Path(__file__).resolve().parent / "weights"
    root.mkdir(exist_ok=True)
    for name, (url, checksum) in MODELS.items():
        dest = root / name
        part = dest if dest.exists() else dest.with_suffix(".partial")
        if not dest.exists():
            print("Downloading", name, flush=True)
            urllib.request.urlretrieve("https://huggingface.co/google/" + url, part)
        h = sha256()
        with part.open("rb") as f:
            for chunk in iter(lambda: f.read(2**20), b""):
                h.update(chunk)
        if h.hexdigest() != checksum:
            raise ValueError("Checksum mismatch: " + name)
        part.replace(dest)
