"""Model service on http://127.0.0.1:8900, used by the Express gateway.

    python service.py --checkpoint checkpoints/world.pt

Without a checkpoint it still answers /health with weights: false and refuses /predict. It never
returns output of an untrained network, because that would look like a result and is only noise."""
import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock

p = argparse.ArgumentParser()
p.add_argument("--checkpoint"); p.add_argument("--port", type=int, default=8900)
args = p.parse_args()
model, info, lock = None, {"weights": False}, Lock()
if args.checkpoint:
    import torch
    from worldforge_ai.config import WorldModelConfig
    from worldforge_ai.data import decode_frame, encode_frame
    from worldforge_ai.world_model import WorldModel
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    ck = torch.load(Path(args.checkpoint), map_location=dev, weights_only=True)
    model = WorldModel(WorldModelConfig(**ck["config"])).to(dev).eval(); model.load_state_dict(ck["model"])
    info = {"weights": True, "device": dev, "steps": ck["steps"], "size": [model.cfg.width, model.cfg.height]}


def predict(b):
    """Continue the clip for four frames, holding the last action."""
    n = (len(b["frames"]) - 1) // 4 * 4 + 1
    fr, ac = b["frames"][-n:], torch.tensor(b["actions"][-n:], dtype=torch.float32, device=dev)[None]
    v = torch.stack([decode_frame(f, (model.cfg.width, model.cfg.height)) for f in fr], 1)[None].to(dev)
    with lock:
        out = model.rollout(v, ac, ac[:, -1:].expand(-1, 4, -1), b["steps"])
    return {"generated": True, "frames": [encode_frame(out[0, :, i]) for i in range(4)]}


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, body):
        d = json.dumps(body).encode()
        self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(d))); self.end_headers(); self.wfile.write(d)

    def do_GET(self):
        self.reply(200, info) if self.path == "/health" else self.reply(404, {"error": "Not found"})

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("content-length", 0)))
        if self.path != "/predict":
            return self.reply(404, {"error": "Not found"})
        if model is None:
            return self.reply(503, {"error": "No trained weights are loaded, so no frames can be generated"})
        try:
            self.reply(200, predict(json.loads(body)))
        except (KeyError, ValueError, IndexError, AssertionError) as e:
            self.reply(400, {"error": f"Bad request: {e}"})

    def log_message(self, *_):
        pass


print(f"Model service on http://127.0.0.1:{args.port} (weights: {info['weights']})", flush=True)
ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
