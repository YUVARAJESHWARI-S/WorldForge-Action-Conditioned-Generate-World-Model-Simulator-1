"""Reads recordings made in the simulator (data/sessions/*.json) as (video, action) clips."""
import base64
import io
import json
from pathlib import Path
import numpy as np
import torch
from PIL import Image
from .actions import LAYOUT


def decode_frame(url, size):
    im = Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("RGB").resize(size, Image.BILINEAR)
    return torch.from_numpy(np.asarray(im).copy()).permute(2, 0, 1).float() / 127.5 - 1


def encode_frame(x):
    a = ((x.clamp(-1, 1) + 1) * 127.5).round().byte().permute(1, 2, 0).cpu().numpy()
    b = io.BytesIO(); Image.fromarray(a).save(b, "JPEG", quality=88)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()


class Sessions(torch.utils.data.Dataset):
    def __init__(self, folder, cfg, frames=17):
        assert frames % 4 == 1
        self.cfg, self.n, self.clips = cfg, frames, []
        for f in sorted(Path(folder).glob("*.json")):
            s = json.loads(f.read_text())
            if tuple(s["actionLayout"]) != LAYOUT:
                raise ValueError(f"{f.name} was recorded with a different action layout")
            self.clips += [s["frames"][i:i + frames] for i in range(0, len(s["frames"]) - frames + 1, 4)]

    def __len__(self):
        return len(self.clips)

    def __getitem__(self, i):
        c, size = self.clips[i], (self.cfg.width, self.cfg.height)
        return torch.stack([decode_frame(f["image"], size) for f in c], 1), torch.tensor([f["action"] for f in c], dtype=torch.float32)
