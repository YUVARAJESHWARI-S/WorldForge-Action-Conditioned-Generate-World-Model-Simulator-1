"""Train on recordings:  python train.py --data ../data/sessions --out checkpoints/world.pt

Stage 1 fits the VAE, stage 2 the transformer. Useful results need a GPU and many hours of
recordings; --tiny only proves that the pipeline runs."""
import argparse
from dataclasses import asdict
from pathlib import Path
import torch
from worldforge_ai.config import TINY, WorldModelConfig
from worldforge_ai.data import Sessions
from worldforge_ai.world_model import WorldModel

p = argparse.ArgumentParser()
p.add_argument("--data", required=True); p.add_argument("--out", default="checkpoints/world.pt")
p.add_argument("--vae-steps", type=int, default=20000); p.add_argument("--dit-steps", type=int, default=100000)
p.add_argument("--batch", type=int, default=4); p.add_argument("--lr", type=float, default=2e-4); p.add_argument("--tiny", action="store_true")
a = p.parse_args()
dev = "cuda" if torch.cuda.is_available() else "cpu"
cfg = TINY if a.tiny else WorldModelConfig()
data = Sessions(a.data, cfg)
if not len(data):
    raise SystemExit(f"No clips of 17 frames in {a.data}. Record some in the simulator first (Esc, Record frames and actions).")
loader = torch.utils.data.DataLoader(data, a.batch, shuffle=True, drop_last=len(data) >= a.batch)
model = WorldModel(cfg).to(dev)


def batches():
    while True:
        yield from loader


def fit(name, params, loss_fn, steps):
    opt = torch.optim.AdamW(params, a.lr)
    for i, (v, act) in zip(range(steps), batches()):
        loss = loss_fn(v.to(dev), act.to(dev))
        opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(params, 1); opt.step()
        if i % 50 == 0 or i == steps - 1:
            print(f"{name} {i} loss {loss.item():.4f}", flush=True)


fit("vae", list(model.vae.parameters()), lambda v, _: model.vae.loss(v)[0], a.vae_steps)
fit("dit", list(model.dit.parameters()), model.loss, a.dit_steps)
Path(a.out).parent.mkdir(parents=True, exist_ok=True)
torch.save({"config": asdict(cfg), "model": model.state_dict(), "steps": [a.vae_steps, a.dit_steps]}, a.out)
print("saved", a.out)
